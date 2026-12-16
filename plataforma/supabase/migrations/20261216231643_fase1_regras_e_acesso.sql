-- ===== Funções de apoio (quem é o usuário) =====
create or replace function public.meu_papel() returns public.papel
language sql stable security definer set search_path = '' as $$
  select papel from public.perfis where id = (select auth.uid())
$$;

create or replace function public.meu_cliente_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select cliente_id from public.perfis where id = (select auth.uid())
$$;

create or replace function public.meu_motorista_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.motoristas where usuario_id = (select auth.uid())
$$;

create or replace function public.e_equipe() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select papel in ('operacao', 'admin') from public.perfis where id = (select auth.uid())), false)
$$;

-- ===== Novo usuário: cria o perfil (só cliente ou motorista; equipe é definida pela Orkestria) =====
create or replace function public.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome, papel)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)),
    case when new.raw_user_meta_data ->> 'papel' = 'motorista' then 'motorista'::public.papel else 'cliente'::public.papel end
  );
  return new;
end $$;

create trigger usuario_criado after insert on auth.users
for each row execute function public.ao_criar_usuario();

-- ===== Cobertura do piloto: CEPs da capital de SP =====
create or replace function public.cep_coberto(p_cep text) returns boolean
language sql immutable set search_path = '' as $$
  select p_cep ~ '^\d{8}$'
     and ((p_cep::int between 1000000 and 5999999) or (p_cep::int between 8000000 and 8499999))
$$;

-- ===== Cotação pela tabela de preço =====
create or replace function public.cotar(p_cep text, p_peso_kg numeric, p_servico public.servico default 'dia_seguinte')
returns table (servico public.servico, valor_centavos int, repasse_centavos int, regiao text)
language sql stable set search_path = '' as $$
  select t.servico, t.valor_centavos, t.repasse_centavos, t.regiao
  from public.tabela_precos t
  where public.cep_coberto(p_cep)
    and t.ativo
    and t.servico = p_servico
    and p_cep::int between t.cep_inicio and t.cep_fim
    and p_peso_kg > t.peso_min_kg and p_peso_kg <= t.peso_max_kg
  order by t.valor_centavos
  limit 1
$$;

-- ===== Código de rastreio (sem letras e números que se confundem) =====
create or replace function public.gerar_codigo_rastreio() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alfabeto constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  codigo text;
begin
  loop
    codigo := 'OR';
    for i in 1..8 loop
      codigo := codigo || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1);
    end loop;
    exit when not exists (select 1 from public.pedidos where codigo_rastreio = codigo);
  end loop;
  return codigo;
end $$;

alter table public.pedidos alter column codigo_rastreio set default public.gerar_codigo_rastreio();

-- ===== Pedido: valida cobertura e preço ao criar =====
create or replace function public.antes_inserir_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cot record;
begin
  if not public.cep_coberto(new.cep) then
    raise exception 'CEP % fora da área de cobertura (capital de SP)', new.cep using errcode = 'P0001';
  end if;
  new.criado_por := coalesce(new.criado_por, (select auth.uid()));
  if new.valor_centavos is null and new.peso_total_kg > 0 then
    select * into cot from public.cotar(new.cep, new.peso_total_kg, new.servico);
    new.valor_centavos := cot.valor_centavos;
    new.repasse_centavos := cot.repasse_centavos;
  end if;
  return new;
end $$;

create trigger pedido_antes_inserir before insert on public.pedidos
for each row execute function public.antes_inserir_pedido();

create or replace function public.antes_atualizar_pedido() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  if new.status = 'entregue' and old.status <> 'entregue' then
    new.entregue_em := coalesce(new.entregue_em, now());
  end if;
  return new;
end $$;

create trigger pedido_antes_atualizar before update on public.pedidos
for each row execute function public.antes_atualizar_pedido();

-- ===== Histórico + fila de webhook a cada mudança de status =====
create or replace function public.registrar_evento_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  url text;
  nome_evento text;
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.eventos (pedido_id, status, registrado_por)
    values (new.id, new.status, (select auth.uid()));

    nome_evento := case new.status
      when 'coletado' then 'pedido.coletado'
      when 'em_rota' then 'pedido.em_rota'
      when 'entregue' then 'pedido.entregue'
      when 'ocorrencia' then 'pedido.ocorrencia'
      when 'cancelado' then 'pedido.cancelado'
      else null end;

    select webhook_url into url from public.clientes where id = new.cliente_id;
    if nome_evento is not null and url is not null then
      insert into public.webhook_envios (cliente_id, pedido_id, evento, corpo)
      values (new.cliente_id, new.id, nome_evento, jsonb_build_object(
        'evento', nome_evento,
        'id', new.id,
        'codigo_rastreio', new.codigo_rastreio,
        'referencia', new.referencia_cliente,
        'status', new.status,
        'ocorrido_em', now()
      ));
    end if;
  end if;
  return new;
end $$;

create trigger pedido_evento after insert or update of status on public.pedidos
for each row execute function public.registrar_evento_pedido();

-- ===== Volumes: código de barras e peso total =====
create or replace function public.antes_inserir_volume() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cod text; n int;
begin
  if new.codigo_barras is null or new.codigo_barras = '' then
    select codigo_rastreio into cod from public.pedidos where id = new.pedido_id;
    select count(*) + 1 into n from public.volumes where pedido_id = new.pedido_id;
    new.codigo_barras := cod || '-' || lpad(n::text, 2, '0');
  end if;
  return new;
end $$;

alter table public.volumes alter column codigo_barras drop not null;
create trigger volume_antes_inserir before insert on public.volumes
for each row execute function public.antes_inserir_volume();
alter table public.volumes add constraint volumes_codigo_preenchido check (codigo_barras is not null) not valid;

create or replace function public.recalcular_peso_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid uuid := coalesce(new.pedido_id, old.pedido_id);
begin
  update public.pedidos p
     set peso_total_kg = coalesce((select sum(peso_kg) from public.volumes where pedido_id = pid), 0)
   where p.id = pid;
  return null;
end $$;

create trigger volume_peso after insert or update or delete on public.volumes
for each row execute function public.recalcular_peso_pedido();

-- ===== Rastreio público (sem login): só o que o consumidor precisa ver =====
create or replace function public.rastrear(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'codigo', p.codigo_rastreio,
    'status', p.status,
    'servico', p.servico,
    'loja', coalesce(c.nome_fantasia, c.razao_social),
    'bairro', p.bairro,
    'cidade', p.cidade,
    'entregue_em', p.entregue_em,
    'previsao', (select pa.hora_prevista from public.paradas pa where pa.pedido_id = p.id order by pa.hora_prevista desc nulls last limit 1),
    'recebedor', (select split_part(co.recebedor_nome, ' ', 1) from public.paradas pa join public.comprovantes co on co.parada_id = pa.id where pa.pedido_id = p.id limit 1),
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'em', e.ocorrido_em) order by e.ocorrido_em)
                         from public.eventos e where e.pedido_id = p.id), '[]'::jsonb)
  )
  from public.pedidos p
  join public.clientes c on c.id = p.cliente_id
  where p.codigo_rastreio = upper(trim(p_codigo))
$$;

revoke execute on function public.rastrear(text) from public;
grant execute on function public.rastrear(text) to anon, authenticated;

-- ===== Regras de acesso (RLS) =====
alter table public.clientes enable row level security;
alter table public.motoristas enable row level security;
alter table public.motorista_documentos enable row level security;
alter table public.perfis enable row level security;
alter table public.api_chaves enable row level security;
alter table public.tabela_precos enable row level security;
alter table public.pedidos enable row level security;
alter table public.volumes enable row level security;
alter table public.eventos enable row level security;
alter table public.coletas enable row level security;
alter table public.rotas enable row level security;
alter table public.paradas enable row level security;
alter table public.comprovantes enable row level security;
alter table public.ocorrencias enable row level security;
alter table public.faturas enable row level security;
alter table public.repasses enable row level security;
alter table public.webhook_envios enable row level security;

-- Perfis
create policy perfis_ler on public.perfis for select to authenticated
  using (id = (select auth.uid()) or public.e_equipe());
create policy perfis_equipe_altera on public.perfis for update to authenticated
  using (public.e_equipe()) with check (public.e_equipe());

-- Clientes
create policy clientes_ler on public.clientes for select to authenticated
  using (id = public.meu_cliente_id() or public.e_equipe());
create policy clientes_equipe_escreve on public.clientes for all to authenticated
  using (public.e_equipe()) with check (public.e_equipe());

-- Chaves de API (geradas pelo servidor; cliente só vê as suas)
create policy chaves_ler on public.api_chaves for select to authenticated
  using (cliente_id = public.meu_cliente_id() or public.e_equipe());
create policy chaves_equipe_escreve on public.api_chaves for all to authenticated
  using (public.e_equipe()) with check (public.e_equipe());

-- Tabela de preço
create policy precos_ler on public.tabela_precos for select to authenticated using (true);
create policy precos_equipe_escreve on public.tabela_precos for all to authenticated
  using (public.e_equipe()) with check (public.e_equipe());

-- Pedidos
create policy pedidos_ler on public.pedidos for select to authenticated
  using (
    cliente_id = public.meu_cliente_id()
    or public.e_equipe()
    or exists (select 1 from public.paradas pa join public.rotas r on r.id = pa.rota_id
               where pa.pedido_id = pedidos.id and r.motorista_id = public.meu_motorista_id())
  );
create policy pedidos_cliente_cria on public.pedidos for insert to authenticated
  with check (cliente_id = public.meu_cliente_id() or public.e_equipe());
create policy pedidos_equipe_altera on public.pedidos for update to authenticated
  using (public.e_equipe()) with check (public.e_equipe());

-- Volumes e eventos seguem a visibilidade do pedido
create policy volumes_ler on public.volumes for select to authenticated
  using (exists (select 1 from public.pedidos p where p.id = volumes.pedido_id));
create policy volumes_cria on public.volumes for insert to authenticated
  with check (exists (select 1 from public.pedidos p where p.id = volumes.pedido_id
                      and (p.cliente_id = public.meu_cliente_id() or public.e_equipe())));
create policy volumes_equipe_altera on public.volumes for update to authenticated
  using (public.e_equipe()) with check (public.e_equipe());
create policy eventos_ler on public.eventos for select to authenticated
  using (exists (select 1 from public.pedidos p where p.id = eventos.pedido_id));

-- Coletas
create policy coletas_ler on public.coletas for select to authenticated
  using (cliente_id = public.meu_cliente_id() or motorista_id = public.meu_motorista_id() or public.e_equipe());
create policy coletas_cliente_cria on public.coletas for insert to authenticated
  with check (cliente_id = public.meu_cliente_id() or public.e_equipe());
create policy coletas_equipe_altera on public.coletas for update to authenticated
  using (public.e_equipe()) with check (public.e_equipe());

-- Motoristas
create policy motoristas_ler on public.motoristas for select to authenticated
  using (usuario_id = (select auth.uid()) or public.e_equipe());
create policy motoristas_cadastro on public.motoristas for insert to authenticated
  with check (usuario_id = (select auth.uid()) and situacao = 'pendente' and public.meu_papel() = 'motorista');
create policy motoristas_equipe_altera on public.motoristas for update to authenticated
  using (public.e_equipe()) with check (public.e_equipe());
create policy docs_ler on public.motorista_documentos for select to authenticated
  using (motorista_id = public.meu_motorista_id() or public.e_equipe());
create policy docs_envia on public.motorista_documentos for insert to authenticated
  with check (motorista_id = public.meu_motorista_id());

-- Rotas e paradas
create policy rotas_ler on public.rotas for select to authenticated
  using (motorista_id = public.meu_motorista_id() or public.e_equipe());
create policy rotas_equipe_escreve on public.rotas for all to authenticated
  using (public.e_equipe()) with check (public.e_equipe());
create policy paradas_ler on public.paradas for select to authenticated
  using (public.e_equipe() or exists (select 1 from public.rotas r where r.id = paradas.rota_id and r.motorista_id = public.meu_motorista_id()));
create policy paradas_equipe_escreve on public.paradas for all to authenticated
  using (public.e_equipe()) with check (public.e_equipe());

-- Comprovantes e ocorrências
create policy comprovantes_ler on public.comprovantes for select to authenticated
  using (exists (select 1 from public.paradas pa join public.pedidos p on p.id = pa.pedido_id where pa.id = comprovantes.parada_id));
create policy comprovantes_motorista_registra on public.comprovantes for insert to authenticated
  with check (public.e_equipe() or exists (select 1 from public.paradas pa join public.rotas r on r.id = pa.rota_id
              where pa.id = comprovantes.parada_id and r.motorista_id = public.meu_motorista_id()));
create policy ocorrencias_ler on public.ocorrencias for select to authenticated
  using (exists (select 1 from public.paradas pa join public.pedidos p on p.id = pa.pedido_id where pa.id = ocorrencias.parada_id));
create policy ocorrencias_motorista_registra on public.ocorrencias for insert to authenticated
  with check (public.e_equipe() or exists (select 1 from public.paradas pa join public.rotas r on r.id = pa.rota_id
              where pa.id = ocorrencias.parada_id and r.motorista_id = public.meu_motorista_id()));

-- Financeiro
create policy faturas_ler on public.faturas for select to authenticated
  using (cliente_id = public.meu_cliente_id() or public.e_equipe());
create policy faturas_equipe_escreve on public.faturas for all to authenticated
  using (public.e_equipe()) with check (public.e_equipe());
create policy repasses_ler on public.repasses for select to authenticated
  using (motorista_id = public.meu_motorista_id() or public.e_equipe());
create policy repasses_equipe_escreve on public.repasses for all to authenticated
  using (public.e_equipe()) with check (public.e_equipe());

-- Webhooks: cliente vê o histórico dos seus avisos
create policy webhooks_ler on public.webhook_envios for select to authenticated
  using (cliente_id = public.meu_cliente_id() or public.e_equipe());

-- Funções internas não ficam expostas para quem não está logado
revoke execute on function public.meu_papel(), public.meu_cliente_id(), public.meu_motorista_id(), public.e_equipe() from anon;
revoke execute on function public.ao_criar_usuario(), public.antes_inserir_pedido(), public.registrar_evento_pedido(),
  public.antes_inserir_volume(), public.recalcular_peso_pedido() from anon, authenticated;;
