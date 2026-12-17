-- Cadastro com papel "ponto" a partir do site
create or replace function privado.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome, email, papel)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)), new.email,
    case new.raw_user_meta_data ->> 'papel' when 'motorista' then 'motorista'::public.papel when 'ponto' then 'ponto'::public.papel else 'cliente'::public.papel end);
  return new;
end $$;

create type public.situacao_ponto as enum ('pendente', 'em_ajuste', 'aprovado', 'bloqueado');

create or replace function public.cnpj_valido(c text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare pesos1 int[] := array[5,4,3,2,9,8,7,6,5,4,3,2]; pesos2 int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2]; s int; d int; i int;
begin
  if c !~ '^\d{14}$' or c ~ '^(\d)\1{13}$' then return false; end if;
  s := 0; for i in 1..12 loop s := s + substr(c, i, 1)::int * pesos1[i]; end loop;
  d := case when s % 11 < 2 then 0 else 11 - s % 11 end;
  if d <> substr(c, 13, 1)::int then return false; end if;
  s := 0; for i in 1..13 loop s := s + substr(c, i, 1)::int * pesos2[i]; end loop;
  d := case when s % 11 < 2 then 0 else 11 - s % 11 end;
  return d = substr(c, 14, 1)::int;
end $$;

create table public.pontos_retirada (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null unique references auth.users(id) on delete cascade,
  nome text not null,                       -- nome do balcão como aparece no mapa
  razao_social text,
  cnpj text not null unique check (cnpj ~ '^\d{14}$'),
  tipo text not null check (tipo in ('papelaria', 'mercado', 'conveniencia', 'farmacia', 'celular', 'loja', 'outro')),
  responsavel text not null,
  telefone text not null check (telefone ~ '^\d{10,11}$'),
  email text,
  cep text not null check (cep ~ '^\d{8}$'),
  logradouro text not null, numero text not null, complemento text, bairro text,
  cidade text not null default 'São Paulo', uf char(2) not null default 'SP',
  geo extensions.geography(Point, 4326),
  geo_status text not null default 'pendente' check (geo_status in ('pendente', 'ok', 'aproximado', 'manual', 'falhou')),
  horario jsonb not null default '{}'::jsonb,  -- {"semana":["09:00","18:00"],"sabado":["09:00","13:00"],"domingo":null}
  capacidade_dia int not null default 20 check (capacidade_dia between 1 and 1000),
  faz_retirada boolean not null default true,  -- cliente final retira pacote
  faz_postagem boolean not null default false, -- lojas deixam pacotes para envio
  situacao public.situacao_ponto not null default 'pendente',
  motivo text,
  termos_versao text, termos_aceitos_em timestamptz,
  analisado_em timestamptz, analisado_por uuid references auth.users(id), aprovado_em timestamptz,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
alter table public.pontos_retirada enable row level security;

create or replace function privado.meu_ponto_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.pontos_retirada where usuario_id = (select auth.uid())
$$;
revoke execute on function privado.meu_ponto_id() from public, anon;
grant execute on function privado.meu_ponto_id() to authenticated;

create policy pontos_ler on public.pontos_retirada for select to authenticated
  using (usuario_id = (select auth.uid()) or privado.e_equipe());
create policy pontos_cadastro on public.pontos_retirada for insert to authenticated
  with check (usuario_id = (select auth.uid()) and privado.meu_papel() = 'ponto');
create policy pontos_altera on public.pontos_retirada for update to authenticated
  using (usuario_id = (select auth.uid()) or privado.e_equipe())
  with check (usuario_id = (select auth.uid()) or privado.e_equipe());

-- O balcão edita enquanto não foi aprovado; editar durante o ajuste reenvia para análise. Situação só muda pela torre.
create or replace function privado.antes_salvar_ponto() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.cnpj is distinct from old.cnpj) and not public.cnpj_valido(new.cnpj) then
    raise exception 'CNPJ inválido' using errcode = 'P0001';
  end if;
  if (tg_op = 'INSERT' or new.cep is distinct from old.cep) and not public.cep_coberto(new.cep) then
    raise exception 'Por enquanto só cadastramos balcões na cidade de São Paulo' using errcode = 'P0001';
  end if;
  new.atualizado_em := now();
  if (tg_op = 'INSERT' or (new.cep, new.logradouro, new.numero, new.bairro) is distinct from (old.cep, old.logradouro, old.numero, old.bairro))
     and new.geo_status <> 'manual' then
    new.geo := null; new.geo_status := 'pendente';
  end if;
  if tg_op = 'UPDATE' and new.geo_status = 'manual' and old.geo_status is distinct from 'manual' then
    delete from privado.geo_fila where tipo = 'ponto' and alvo = new.id;
  end if;
  if current_setting('orkestria.analise', true) = 'sim' or (select auth.uid()) is null then return new; end if;
  if tg_op = 'INSERT' then
    new.situacao := 'pendente'; new.motivo := null; new.analisado_em := null; new.analisado_por := null; new.aprovado_em := null;
    if new.termos_versao is not null then new.termos_aceitos_em := now(); end if;
  else
    if not privado.e_equipe() and old.situacao in ('aprovado', 'bloqueado') then
      raise exception 'Balcão aprovado ou bloqueado: para mudar algum dado, fale com a equipe Orkestria' using errcode = '42501';
    end if;
    new.usuario_id := old.usuario_id; new.analisado_em := old.analisado_em; new.analisado_por := old.analisado_por; new.aprovado_em := old.aprovado_em;
    if privado.e_equipe() then new.situacao := old.situacao; new.motivo := old.motivo;
    else
      new.situacao := 'pendente';  -- corrigiu: volta para a fila de análise
      new.motivo := case when old.situacao = 'em_ajuste' then null else old.motivo end;
    end if;
  end if;
  return new;
end $$;
create trigger antes_salvar_ponto before insert or update on public.pontos_retirada for each row execute function privado.antes_salvar_ponto();

create or replace function privado.geo_ponto() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.geo_status = 'pendente' and (tg_op = 'INSERT' or old.geo_status is distinct from 'pendente' or
     (new.cep, new.logradouro, new.numero, new.bairro) is distinct from (old.cep, old.logradouro, old.numero, old.bairro)) then
    perform privado.enfileirar_geo('ponto', new.id, new.cep, new.logradouro, new.numero, new.cidade, 1, new.bairro);
  end if;
  return new;
end $$;
create trigger geo_ponto after insert or update on public.pontos_retirada for each row execute function privado.geo_ponto();

-- Fila de localização passa a aceitar balcões
alter table privado.geo_fila drop constraint geo_fila_tipo_check;
alter table privado.geo_fila add constraint geo_fila_tipo_check check (tipo in ('pedido', 'cliente', 'motorista', 'ponto'));
do $$
declare d text; a text;
begin
  d := pg_get_functiondef('privado.geocodificar_passo()'::regprocedure);
  a := $x$      else update public.motoristas set base_geo = ponto, base_geo_status = v_sit where id = f.alvo; end if;$x$;
  if position(a in d) = 0 then raise exception 'trecho 1'; end if;
  d := replace(d, a, $x$      elsif f.tipo = 'ponto' then update public.pontos_retirada set geo = ponto, geo_status = v_sit where id = f.alvo and geo_status = 'pendente';
$x$ || a);
  a := $x$      else update public.motoristas set base_geo_status = 'falhou' where id = f.alvo; end if;$x$;
  if position(a in d) = 0 then raise exception 'trecho 2'; end if;
  d := replace(d, a, $x$      elsif f.tipo = 'ponto' then update public.pontos_retirada set geo_status = 'falhou' where id = f.alvo and geo_status = 'pendente';
$x$ || a);
  execute d;
end $$;

-- Análise na torre
create or replace function public.analisar_ponto(p_id uuid, p_decisao text, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  if p_decisao not in ('aprovar', 'ajuste', 'bloquear', 'reativar') then raise exception 'Decisão inválida'; end if;
  if p_decisao in ('ajuste', 'bloquear') and coalesce(trim(p_motivo), '') = '' then raise exception 'Escreva o motivo para o balcão' using errcode = 'P0001'; end if;
  if p_decisao = 'aprovar' and exists (select 1 from public.pontos_retirada where id = p_id and geo is null) then
    raise exception 'Marque a localização do balcão no mapa antes de aprovar' using errcode = 'P0001';
  end if;
  perform set_config('orkestria.analise', 'sim', true);
  update public.pontos_retirada set
    situacao = case p_decisao when 'aprovar' then 'aprovado' when 'ajuste' then 'em_ajuste' when 'bloquear' then 'bloqueado' else 'aprovado' end::public.situacao_ponto,
    motivo = case when p_decisao in ('ajuste', 'bloquear') then trim(p_motivo) else null end,
    aprovado_em = case when p_decisao in ('aprovar', 'reativar') then coalesce(aprovado_em, now()) else aprovado_em end,
    analisado_em = now(), analisado_por = (select auth.uid())
  where id = p_id;
  perform set_config('orkestria.analise', '', true);
  if not found then raise exception 'Balcão não encontrado'; end if;
end $$;

-- Mapa público: só aprovados, só o que o balcão aceitou mostrar
create or replace function public.pontos_publicos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('total', count(*), 'pontos', coalesce(jsonb_agg(jsonb_build_object(
      'nome', nome, 'tipo', tipo, 'endereco', logradouro || ', ' || numero, 'bairro', bairro, 'cep', cep,
      'lat', round(extensions.st_y(geo::extensions.geometry)::numeric, 5), 'lng', round(extensions.st_x(geo::extensions.geometry)::numeric, 5),
      'horario', horario, 'faz_retirada', faz_retirada, 'faz_postagem', faz_postagem) order by nome), '[]'))
  from public.pontos_retirada where situacao = 'aprovado' and geo is not null
$$;

-- Para a torre: coordenadas legíveis
create or replace function public.pontos_torre() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(p) - 'geo' || jsonb_build_object('lat', extensions.st_y(p.geo::extensions.geometry), 'lng', extensions.st_x(p.geo::extensions.geometry)) order by p.criado_em)
    from public.pontos_retirada p), '[]');
end $$;

create or replace function public.corrigir_localizacao(p_tipo text, p_id uuid, p_lat float8, p_lng float8) returns void
language plpgsql security definer set search_path = '' as $$
declare pt extensions.geography;
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  if not (p_lat between -24.05 and -23.30 and p_lng between -46.90 and -46.30) then raise exception 'Ponto fora da cidade de São Paulo' using errcode = 'P0001'; end if;
  pt := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  if p_tipo = 'pedido' then update public.pedidos set geo = pt, geo_status = 'manual' where id = p_id;
  elsif p_tipo = 'cliente' then update public.clientes set coleta_geo = pt, coleta_geo_status = 'manual' where id = p_id;
  elsif p_tipo = 'motorista' then update public.motoristas set base_geo = pt, base_geo_status = 'manual' where id = p_id;
  elsif p_tipo = 'ponto' then
    perform set_config('orkestria.analise', 'sim', true);
    update public.pontos_retirada set geo = pt, geo_status = 'manual' where id = p_id;
    perform set_config('orkestria.analise', '', true);
  else raise exception 'Tipo inválido'; end if;
end $$;

revoke execute on function public.analisar_ponto(uuid, text, text), public.pontos_torre(), privado.antes_salvar_ponto(), privado.geo_ponto() from public, anon;
grant execute on function public.analisar_ponto(uuid, text, text), public.pontos_torre() to authenticated;
grant execute on function public.pontos_publicos() to anon, authenticated;
revoke execute on function privado.antes_salvar_ponto(), privado.geo_ponto() from authenticated;;
