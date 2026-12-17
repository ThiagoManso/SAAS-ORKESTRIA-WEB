-- ===== Estrutura =====
alter table public.rotas add column posicao extensions.geography(Point, 4326), add column posicao_em timestamptz, add column iniciada_em timestamptz;
alter table public.paradas add column observacao text;
alter table public.comprovantes add constraint comprovantes_parada_unica unique (parada_id);
alter table public.ocorrencias
  add column destino text check (destino in ('devolver', 'balcao', 'nova_tentativa')),
  add column ponto_id uuid references public.pontos_retirada(id),
  add column geo extensions.geography(Point, 4326);
create unique index ocorrencias_parada_unica on public.ocorrencias (parada_id);

-- Parada pertence a uma rota deste motorista?
create or replace function privado.parada_do_motorista(p_parada uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.paradas pa join public.rotas r on r.id = pa.rota_id
                 where pa.id = p_parada and r.motorista_id = privado.meu_motorista_id())
$$;
revoke execute on function privado.parada_do_motorista(uuid) from public, anon;
grant execute on function privado.parada_do_motorista(uuid) to authenticated;

-- ===== Fotos e assinaturas: bucket privado, uma pasta por parada =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy comprovantes_envia on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and privado.parada_do_motorista(((storage.foldername(name))[1])::uuid));
create policy comprovantes_le on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and (privado.e_equipe()
    or privado.parada_do_motorista(((storage.foldername(name))[1])::uuid)
    or exists (select 1 from public.paradas pa join public.pedidos p on p.id = pa.pedido_id
               where pa.id::text = (storage.foldername(name))[1] and p.cliente_id = privado.meu_cliente_id())));

-- ===== Ajudantes =====
create or replace function privado.ponto_geo(p_lat float8, p_lng float8) returns extensions.geography
language sql immutable set search_path = '' as $$
  select case when p_lat is null or p_lng is null then null
              else extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography end
$$;

-- Fecha a rota quando não resta parada pendente; ao terminar as coletas, o que foi coletado sai para entrega
create or replace function privado.atualizar_rota(p_rota uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.paradas where rota_id = p_rota and tipo = 'coleta' and resultado = 'pendente') then
    update public.pedidos p set status = 'em_rota'
     where p.status = 'coletado' and p.id in (select pedido_id from public.paradas where rota_id = p_rota and tipo = 'entrega' and resultado = 'pendente');
  end if;
  if not exists (select 1 from public.paradas where rota_id = p_rota and resultado = 'pendente') then
    update public.rotas set status = 'concluida', concluida_em = now() where id = p_rota and status <> 'concluida';
  end if;
end $$;

create or replace function privado.parada_minha(p_parada uuid) returns public.paradas
language plpgsql stable security definer set search_path = '' as $$
declare pa public.paradas;
begin
  select pa2.* into pa from public.paradas pa2 join public.rotas r on r.id = pa2.rota_id
   where pa2.id = p_parada and r.motorista_id = privado.meu_motorista_id() and r.liberada_em is not null;
  if pa.id is null then raise exception 'Parada não encontrada nas suas rotas' using errcode = 'P0001'; end if;
  return pa;
end $$;
revoke execute on function privado.atualizar_rota(uuid), privado.parada_minha(uuid), privado.ponto_geo(float8, float8) from public, anon, authenticated;

-- ===== O que o motorista vê =====
create or replace function public.minhas_rotas() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare mid uuid := privado.meu_motorista_id();
begin
  if mid is null then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'data', r.data, 'status', r.status, 'hora_saida', r.hora_saida, 'km_previsto', r.km_previsto,
      'duracao_prevista_min', r.duracao_prevista_min, 'entregas', r.entregas, 'peso_kg', r.peso_kg, 'volumes', r.volumes,
      'repasse_previsto_centavos', r.repasse_previsto_centavos, 'geometria', r.geometria,
      'paradas', (select jsonb_agg(jsonb_build_object(
          'id', pa.id, 'ordem', pa.ordem, 'tipo', pa.tipo, 'resultado', pa.resultado, 'hora_prevista', pa.hora_prevista, 'hora_real', pa.hora_real,
          'lat', extensions.st_y(coalesce(p.geo, c.coleta_geo)::extensions.geometry), 'lng', extensions.st_x(coalesce(p.geo, c.coleta_geo)::extensions.geometry),
          'nome', coalesce(p.destinatario_nome, coalesce(c.nome_fantasia, c.razao_social)),
          'telefone', coalesce(p.destinatario_telefone, c.telefone),
          'endereco', coalesce(p.logradouro || ', ' || p.numero, c.coleta_logradouro || ', ' || c.coleta_numero),
          'complemento', coalesce(p.complemento, c.coleta_complemento), 'bairro', coalesce(p.bairro, c.coleta_bairro),
          'cep', coalesce(p.cep, c.coleta_cep), 'observacao', p.observacao,
          'codigo', p.codigo_rastreio, 'status_pedido', p.status,
          'volumes', case when pa.tipo = 'entrega'
              then (select jsonb_agg(v.codigo_barras order by v.codigo_barras) from public.volumes v where v.pedido_id = p.id)
              else (select jsonb_agg(jsonb_build_object('codigo', p2.codigo_rastreio, 'destinatario', p2.destinatario_nome, 'status', p2.status,
                      'volumes', (select jsonb_agg(v.codigo_barras order by v.codigo_barras) from public.volumes v where v.pedido_id = p2.id)) order by p2.codigo_rastreio)
                    from public.paradas pe join public.pedidos p2 on p2.id = pe.pedido_id
                    where pe.rota_id = r.id and pe.tipo = 'entrega' and p2.cliente_id = pa.cliente_id) end
        ) order by pa.ordem)
        from public.paradas pa left join public.pedidos p on p.id = pa.pedido_id left join public.clientes c on c.id = pa.cliente_id
        where pa.rota_id = r.id)
    ) order by r.data, r.hora_saida)
    from public.rotas r
    where r.motorista_id = mid and r.liberada_em is not null and (r.status <> 'concluida' or r.concluida_em > now() - interval '12 hours')
      and r.data >= current_date - 1), '[]');
end $$;

create or replace function public.aceitar_rota(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.rotas set status = 'aceita', aceita_em = now()
   where id = p_id and motorista_id = privado.meu_motorista_id() and liberada_em is not null and status = 'planejada';
  if not found and not exists (select 1 from public.rotas where id = p_id and motorista_id = privado.meu_motorista_id() and status <> 'planejada') then
    raise exception 'Rota não encontrada' using errcode = 'P0001';
  end if;
end $$;

-- Coleta no cliente: os pedidos lidos ficam "coletado"; os não lidos saem da rota com ocorrência
create or replace function public.registrar_coleta(p_parada uuid, p_codigos text[], p_lat float8 default null, p_lng float8 default null, p_quando timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pa public.paradas := privado.parada_minha(p_parada); quando timestamptz := least(coalesce(p_quando, now()), now()); r record; coletados int := 0; faltaram int := 0;
begin
  if pa.tipo <> 'coleta' then raise exception 'Esta parada não é uma coleta' using errcode = 'P0001'; end if;
  if pa.resultado <> 'pendente' then return jsonb_build_object('ja_registrado', true); end if;
  if exists (select 1 from public.rotas where id = pa.rota_id and status = 'planejada') then
    raise exception 'Aceite a rota antes de começar' using errcode = 'P0001';
  end if;
  update public.rotas set status = 'em_andamento', iniciada_em = coalesce(iniciada_em, quando) where id = pa.rota_id and status = 'aceita';
  for r in select pe.id parada_id, p.id pedido_id, p.codigo_rastreio from public.paradas pe join public.pedidos p on p.id = pe.pedido_id
            where pe.rota_id = pa.rota_id and pe.tipo = 'entrega' and p.cliente_id = pa.cliente_id and pe.resultado = 'pendente' loop
    if r.codigo_rastreio = any (select upper(split_part(x, '-', 1)) from unnest(p_codigos) x) then
      update public.pedidos set status = 'coletado' where id = r.pedido_id and status in ('criado', 'aguardando_coleta');
      update public.eventos set geo = privado.ponto_geo(p_lat, p_lng), ocorrido_em = quando
       where id = (select max(id) from public.eventos where pedido_id = r.pedido_id and status = 'coletado');
      coletados := coletados + 1;
    else
      update public.paradas set resultado = 'ocorrencia', hora_real = quando, observacao = 'Não coletado no cliente' where id = r.parada_id;
      insert into public.ocorrencias (parada_id, tipo, observacao, geo) values (r.parada_id, 'outro', 'Pacote não estava pronto na coleta', privado.ponto_geo(p_lat, p_lng))
      on conflict (parada_id) do nothing;
      faltaram := faltaram + 1;
    end if;
  end loop;
  update public.paradas set resultado = 'entregue', hora_real = quando where id = pa.id;
  perform privado.atualizar_rota(pa.rota_id);
  return jsonb_build_object('coletados', coletados, 'nao_coletados', faltaram);
end $$;

create or replace function public.registrar_entrega(p_parada uuid, p_recebedor text, p_documento text default null, p_foto text default null, p_assinatura text default null,
  p_lat float8 default null, p_lng float8 default null, p_quando timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pa public.paradas := privado.parada_minha(p_parada); quando timestamptz := least(coalesce(p_quando, now()), now());
begin
  if pa.tipo <> 'entrega' then raise exception 'Esta parada não é uma entrega' using errcode = 'P0001'; end if;
  if pa.resultado = 'entregue' then return jsonb_build_object('ja_registrado', true); end if;
  if pa.resultado = 'ocorrencia' then raise exception 'Esta entrega já tem ocorrência registrada' using errcode = 'P0001'; end if;
  if coalesce(trim(p_recebedor), '') = '' then raise exception 'Informe o nome de quem recebeu' using errcode = 'P0001'; end if;
  if p_foto is null and p_assinatura is null then raise exception 'Registre a foto ou a assinatura' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.pedidos where id = pa.pedido_id and status in ('coletado', 'em_rota')) then
    raise exception 'Este pacote ainda não foi coletado' using errcode = 'P0001';
  end if;
  insert into public.comprovantes (parada_id, recebedor_nome, recebedor_documento, foto_path, assinatura_path, geo, registrado_em)
  values (pa.id, trim(p_recebedor), nullif(trim(coalesce(p_documento, '')), ''), p_foto, p_assinatura, privado.ponto_geo(p_lat, p_lng), quando)
  on conflict (parada_id) do nothing;
  update public.paradas set resultado = 'entregue', hora_real = quando where id = pa.id;
  update public.pedidos set status = 'entregue', entregue_em = quando where id = pa.pedido_id;
  update public.eventos set geo = privado.ponto_geo(p_lat, p_lng), ocorrido_em = quando
   where id = (select max(id) from public.eventos where pedido_id = pa.pedido_id and status = 'entregue');
  perform privado.atualizar_rota(pa.rota_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.registrar_ocorrencia(p_parada uuid, p_tipo text, p_observacao text default null, p_foto text default null,
  p_destino text default 'devolver', p_ponto uuid default null, p_lat float8 default null, p_lng float8 default null, p_quando timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pa public.paradas := privado.parada_minha(p_parada); quando timestamptz := least(coalesce(p_quando, now()), now()); nome_ponto text;
begin
  if pa.tipo <> 'entrega' then raise exception 'Ocorrência só em parada de entrega' using errcode = 'P0001'; end if;
  if pa.resultado <> 'pendente' then return jsonb_build_object('ja_registrado', true); end if;
  if p_destino not in ('devolver', 'balcao', 'nova_tentativa') then raise exception 'Destino inválido'; end if;
  if p_destino = 'balcao' then
    select nome into nome_ponto from public.pontos_retirada where id = p_ponto and situacao = 'aprovado' and faz_retirada;
    if nome_ponto is null then raise exception 'Escolha um balcão aprovado' using errcode = 'P0001'; end if;
  end if;
  insert into public.ocorrencias (parada_id, tipo, observacao, foto_path, destino, ponto_id, geo, registrado_em)
  values (pa.id, p_tipo::public.tipo_ocorrencia, nullif(trim(coalesce(p_observacao, '')), ''), p_foto, p_destino, case when p_destino = 'balcao' then p_ponto end,
          privado.ponto_geo(p_lat, p_lng), quando)
  on conflict (parada_id) do nothing;
  update public.paradas set resultado = 'ocorrencia', hora_real = quando,
    observacao = case when p_destino = 'balcao' then 'Deixado no balcão ' || nome_ponto when p_destino = 'devolver' then 'Volta para o remetente' else 'Nova tentativa' end
   where id = pa.id;
  update public.pedidos set status = 'ocorrencia' where id = pa.pedido_id and status in ('coletado', 'em_rota');
  update public.eventos set geo = privado.ponto_geo(p_lat, p_lng), ocorrido_em = quando,
    observacao = (select pa2.observacao from public.paradas pa2 where pa2.id = pa.id)
   where id = (select max(id) from public.eventos where pedido_id = pa.pedido_id and status = 'ocorrencia');
  perform privado.atualizar_rota(pa.rota_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.atualizar_posicao(p_rota uuid, p_lat float8, p_lng float8) returns void
language sql security definer set search_path = '' as $$
  update public.rotas set posicao = privado.ponto_geo(p_lat, p_lng), posicao_em = now()
   where id = p_rota and motorista_id = privado.meu_motorista_id() and status in ('aceita', 'em_andamento')
$$;

-- Balcões perto de onde o motorista está, para deixar um pacote
create or replace function public.balcoes_proximos(p_lat float8, p_lng float8) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'distancia_m'), '[]') from (
    select jsonb_build_object('id', id, 'nome', nome, 'endereco', logradouro || ', ' || numero, 'bairro', bairro, 'horario', horario,
      'distancia_m', lpad(round(extensions.st_distance(geo, privado.ponto_geo(p_lat, p_lng)))::text, 8, '0')) x
    from public.pontos_retirada
    where situacao = 'aprovado' and faz_retirada and geo is not null and privado.meu_motorista_id() is not null
    order by geo operator(extensions.<->) privado.ponto_geo(p_lat, p_lng) limit 6) s
$$;

revoke execute on function public.minhas_rotas(), public.aceitar_rota(uuid), public.registrar_coleta(uuid, text[], float8, float8, timestamptz),
  public.registrar_entrega(uuid, text, text, text, text, float8, float8, timestamptz),
  public.registrar_ocorrencia(uuid, text, text, text, text, uuid, float8, float8, timestamptz),
  public.atualizar_posicao(uuid, float8, float8), public.balcoes_proximos(float8, float8) from public, anon;
grant execute on function public.minhas_rotas(), public.aceitar_rota(uuid), public.registrar_coleta(uuid, text[], float8, float8, timestamptz),
  public.registrar_entrega(uuid, text, text, text, text, float8, float8, timestamptz),
  public.registrar_ocorrencia(uuid, text, text, text, text, uuid, float8, float8, timestamptz),
  public.atualizar_posicao(uuid, float8, float8), public.balcoes_proximos(float8, float8) to authenticated;

-- Rastreio público: mostra o balcão onde o pacote ficou
create or replace function public.rastrear(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'codigo', p.codigo_rastreio, 'status', p.status, 'servico', p.servico,
    'loja', coalesce(c.nome_fantasia, c.razao_social), 'bairro', p.bairro, 'cidade', p.cidade, 'entregue_em', p.entregue_em,
    'previsao', (select pa.hora_prevista from public.paradas pa where pa.pedido_id = p.id order by pa.hora_prevista desc nulls last limit 1),
    'recebedor', (select split_part(co.recebedor_nome, ' ', 1) from public.paradas pa join public.comprovantes co on co.parada_id = pa.id where pa.pedido_id = p.id limit 1),
    'balcao', (select jsonb_build_object('nome', pr.nome, 'endereco', pr.logradouro || ', ' || pr.numero, 'bairro', pr.bairro, 'horario', pr.horario)
               from public.paradas pa join public.ocorrencias o on o.parada_id = pa.id join public.pontos_retirada pr on pr.id = o.ponto_id
               where pa.pedido_id = p.id and p.status = 'ocorrencia' order by o.registrado_em desc limit 1),
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'em', e.ocorrido_em, 'observacao', e.observacao) order by e.ocorrido_em)
                         from public.eventos e where e.pedido_id = p.id), '[]'::jsonb))
  from public.pedidos p join public.clientes c on c.id = p.cliente_id
  where p.codigo_rastreio = upper(trim(p_codigo))
$$;

-- Webhook de entrega leva quem recebeu; de ocorrência, o motivo
do $$ declare d text; begin
  d := pg_get_functiondef('privado.registrar_evento_pedido()'::regprocedure);
  d := replace(d, $x$'entregue_em', new.entregue_em,$x$, $x$'entregue_em', new.entregue_em,
        'recebedor', (select co.recebedor_nome from public.paradas pa join public.comprovantes co on co.parada_id = pa.id where pa.pedido_id = new.id limit 1),
        'ocorrencia', (select jsonb_build_object('tipo', o.tipo, 'observacao', o.observacao, 'destino', o.destino) from public.paradas pa join public.ocorrencias o on o.parada_id = pa.id where pa.pedido_id = new.id and new.status = 'ocorrencia' order by o.registrado_em desc limit 1),$x$);
  execute d;
end $$;

-- Torre: posição do motorista e hora real de cada parada
do $$ declare d text; begin
  d := pg_get_functiondef('public.dados_roteirizacao(date)'::regprocedure);
  d := replace(d, $x$'geometria', r.geometria,$x$, $x$'geometria', r.geometria, 'aceita_em', r.aceita_em, 'iniciada_em', r.iniciada_em, 'concluida_em', r.concluida_em,
        'posicao_em', r.posicao_em, 'posicao_lat', extensions.st_y(r.posicao::extensions.geometry), 'posicao_lng', extensions.st_x(r.posicao::extensions.geometry),$x$);
  d := replace(d, $x$'resultado', pa.resultado,$x$, $x$'resultado', pa.resultado, 'hora_real', pa.hora_real, 'observacao_parada', pa.observacao,$x$);
  execute d;
end $$;;
