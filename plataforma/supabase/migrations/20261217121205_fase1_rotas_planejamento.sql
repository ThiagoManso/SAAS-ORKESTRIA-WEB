-- Paradas de coleta (no cliente) e de entrega (no destinatário)
alter table public.paradas alter column pedido_id drop not null;
alter table public.paradas
  add column tipo text not null default 'entrega' check (tipo in ('coleta', 'entrega')),
  add column cliente_id uuid references public.clientes(id),
  add column saida_prevista timestamptz,
  add column distancia_m int;
alter table public.paradas add constraint paradas_tipo_alvo check ((tipo = 'entrega' and pedido_id is not null) or (tipo = 'coleta' and cliente_id is not null));

alter table public.rotas
  add column hora_saida timestamptz,
  add column veiculo_tipo public.tipo_veiculo,
  add column peso_kg numeric,
  add column volumes int,
  add column entregas int,
  add column repasse_previsto_centavos int,
  add column geometria jsonb,
  add column liberada_em timestamptz,
  add column cor int;
create index rotas_data on public.rotas (data);

-- Pedido em rota liberada e ainda não concluída não entra em outro planejamento
create or replace function privado.pedido_em_rota_ativa(p_pedido uuid, p_ignorar_data date default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.paradas pa join public.rotas r on r.id = pa.rota_id
    where pa.pedido_id = p_pedido and r.status <> 'concluida' and pa.resultado = 'pendente'
      and (r.liberada_em is not null or r.data is distinct from p_ignorar_data))
$$;
revoke execute on function privado.pedido_em_rota_ativa(uuid, date) from public, anon, authenticated;

-- Tudo o que a torre precisa para planejar um dia
create or replace function public.dados_roteirizacao(p_data date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare res jsonb;
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  with ped as (
    select p.id, p.codigo_rastreio, p.cliente_id, p.destinatario_nome, p.logradouro, p.numero, p.complemento, p.bairro, p.cep, p.status,
      p.geo_status, extensions.st_y(p.geo::extensions.geometry) lat, extensions.st_x(p.geo::extensions.geometry) lng,
      p.peso_total_kg peso_kg, greatest(1, (select count(*) from public.volumes v where v.pedido_id = p.id))::int volumes, p.criado_em
    from public.pedidos p
    where not p.teste and p.status in ('criado', 'aguardando_coleta') and not privado.pedido_em_rota_ativa(p.id, p_data)
  )
  select jsonb_build_object(
    'pedidos', coalesce((select jsonb_agg(to_jsonb(ped) order by ped.criado_em) from ped), '[]'),
    'clientes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', coalesce(c.nome_fantasia, c.razao_social),
        'endereco', c.coleta_logradouro || ', ' || c.coleta_numero || coalesce(' - ' || c.coleta_bairro, ''), 'cep', c.coleta_cep,
        'geo_status', c.coleta_geo_status, 'lat', extensions.st_y(c.coleta_geo::extensions.geometry), 'lng', extensions.st_x(c.coleta_geo::extensions.geometry)))
      from public.clientes c where c.id in (select cliente_id from ped) or c.id in (select pa.cliente_id from public.paradas pa join public.rotas r on r.id = pa.rota_id where r.data = p_data)), '[]'),
    'motoristas', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nome', m.nome, 'telefone', m.telefone, 'veiculo_tipo', m.veiculo_tipo, 'placa', m.veiculo_placa,
        'base_geo_status', m.base_geo_status, 'lat', extensions.st_y(m.base_geo::extensions.geometry), 'lng', extensions.st_x(m.base_geo::extensions.geometry),
        'com_rota_liberada', exists (select 1 from public.rotas r where r.motorista_id = m.id and r.data = p_data and r.liberada_em is not null)) order by m.nome)
      from public.motoristas m where m.situacao = 'aprovado'), '[]'),
    'rotas', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'motorista_id', r.motorista_id, 'status', r.status, 'liberada_em', r.liberada_em, 'cor', r.cor,
        'hora_saida', r.hora_saida, 'veiculo_tipo', r.veiculo_tipo, 'km_previsto', r.km_previsto, 'duracao_prevista_min', r.duracao_prevista_min,
        'peso_kg', r.peso_kg, 'volumes', r.volumes, 'entregas', r.entregas, 'repasse_previsto_centavos', r.repasse_previsto_centavos, 'geometria', r.geometria,
        'paradas', (select jsonb_agg(jsonb_build_object('id', pa.id, 'ordem', pa.ordem, 'tipo', pa.tipo, 'pedido_id', pa.pedido_id, 'cliente_id', pa.cliente_id,
            'hora_prevista', pa.hora_prevista, 'saida_prevista', pa.saida_prevista, 'distancia_m', pa.distancia_m, 'resultado', pa.resultado,
            'codigo_rastreio', p.codigo_rastreio, 'destinatario_nome', p.destinatario_nome,
            'endereco', coalesce(p.logradouro || ', ' || p.numero || coalesce(' - ' || p.bairro, ''), c.coleta_logradouro || ', ' || c.coleta_numero),
            'lat', extensions.st_y(coalesce(p.geo, c.coleta_geo)::extensions.geometry), 'lng', extensions.st_x(coalesce(p.geo, c.coleta_geo)::extensions.geometry),
            'peso_kg', p.peso_total_kg) order by pa.ordem)
          from public.paradas pa left join public.pedidos p on p.id = pa.pedido_id left join public.clientes c on c.id = pa.cliente_id where pa.rota_id = r.id)
      ) order by r.cor) from public.rotas r where r.data = p_data), '[]')
  ) into res;
  return res;
end $$;

-- Salva o plano do dia (substitui o que ainda não foi liberado)
create or replace function public.salvar_plano(p_data date, p_hora_saida timestamptz, p_rotas jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare r jsonb; pa jsonb; rid uuid; n int := 0; idx int := 0; ped uuid; problema text;
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  delete from public.rotas where data = p_data and liberada_em is null and status = 'planejada';
  for r in select * from jsonb_array_elements(p_rotas) loop
    if not exists (select 1 from public.motoristas where id = (r ->> 'motorista_id')::uuid and situacao = 'aprovado') then
      raise exception 'Motorista não aprovado' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.rotas where motorista_id = (r ->> 'motorista_id')::uuid and data = p_data and liberada_em is not null) then
      raise exception 'Um dos motoristas já tem rota liberada neste dia' using errcode = 'P0001';
    end if;
    insert into public.rotas (data, motorista_id, status, km_previsto, duracao_prevista_min, criado_por, hora_saida, veiculo_tipo, peso_kg, volumes, geometria, cor)
    values (p_data, (r ->> 'motorista_id')::uuid, 'planejada', (r ->> 'km_previsto')::numeric, (r ->> 'duracao_prevista_min')::int, (select auth.uid()),
      p_hora_saida, (r ->> 'veiculo_tipo')::public.tipo_veiculo, (r ->> 'peso_kg')::numeric, (r ->> 'volumes')::int, r -> 'geometria', idx)
    returning id into rid;
    idx := idx + 1;
    for pa in select * from jsonb_array_elements(r -> 'paradas') loop
      ped := nullif(pa ->> 'pedido_id', '')::uuid;
      if ped is not null then
        select case when p.teste then 'é de teste' when p.status not in ('criado', 'aguardando_coleta') then 'já saiu para entrega ou foi encerrado'
                    when privado.pedido_em_rota_ativa(p.id, p_data) then 'já está em outra rota' end
          into problema from public.pedidos p where p.id = ped;
        if problema is not null then raise exception 'Um pedido % — recarregue a tela e roteirize de novo', problema using errcode = 'P0001'; end if;
      end if;
      insert into public.paradas (rota_id, pedido_id, cliente_id, tipo, ordem, hora_prevista, saida_prevista, distancia_m)
      values (rid, ped, coalesce(nullif(pa ->> 'cliente_id', '')::uuid, (select cliente_id from public.pedidos where id = ped)),
        pa ->> 'tipo', (pa ->> 'ordem')::int, (pa ->> 'hora_prevista')::timestamptz, (pa ->> 'saida_prevista')::timestamptz, (pa ->> 'distancia_m')::int);
    end loop;
    update public.rotas set
      entregas = (select count(*) from public.paradas where rota_id = rid and tipo = 'entrega'),
      repasse_previsto_centavos = (select coalesce(sum(p.repasse_centavos), 0) from public.paradas pa join public.pedidos p on p.id = pa.pedido_id where pa.rota_id = rid)
    where id = rid;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.liberar_rotas(p_data date) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  update public.rotas set liberada_em = now() where data = p_data and liberada_em is null and status = 'planejada';
  get diagnostics n = row_count;
  update public.pedidos p set status = 'aguardando_coleta'
   where p.status = 'criado' and p.id in (select pa.pedido_id from public.paradas pa join public.rotas r on r.id = pa.rota_id where r.data = p_data and r.liberada_em is not null);
  return n;
end $$;

create or replace function public.descartar_plano(p_data date) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  delete from public.rotas where data = p_data and liberada_em is null and status = 'planejada';
  get diagnostics n = row_count; return n;
end $$;

-- Volta uma rota liberada para rascunho, enquanto o motorista não aceitou
create or replace function public.recolher_rota(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  update public.rotas set liberada_em = null where id = p_id and status = 'planejada';
  if not found then raise exception 'A rota já foi aceita pelo motorista' using errcode = 'P0001'; end if;
end $$;

-- Corrige a localização à mão (clique no mapa)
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
  else raise exception 'Tipo inválido'; end if;
end $$;

revoke execute on function public.dados_roteirizacao(date), public.salvar_plano(date, timestamptz, jsonb), public.liberar_rotas(date),
  public.descartar_plano(date), public.recolher_rota(uuid), public.corrigir_localizacao(text, uuid, float8, float8) from public, anon;
grant execute on function public.dados_roteirizacao(date), public.salvar_plano(date, timestamptz, jsonb), public.liberar_rotas(date),
  public.descartar_plano(date), public.recolher_rota(uuid), public.corrigir_localizacao(text, uuid, float8, float8) to authenticated;;
