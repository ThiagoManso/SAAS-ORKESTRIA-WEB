-- Endereços viram coordenada sozinhos: fila processada 1 endereço a cada 2 segundos (regra de uso do Nominatim/OpenStreetMap).
alter table public.pedidos add column geo_status text not null default 'pendente' check (geo_status in ('pendente', 'ok', 'aproximado', 'manual', 'falhou'));
alter table public.clientes add column coleta_geo_status text not null default 'pendente' check (coleta_geo_status in ('pendente', 'ok', 'aproximado', 'manual', 'falhou'));
alter table public.motoristas add column base_geo extensions.geography(Point, 4326), add column base_geo_status text not null default 'pendente' check (base_geo_status in ('pendente', 'ok', 'aproximado', 'manual', 'falhou'));
grant select (geo_status) on public.pedidos to authenticated;
grant select (coleta_geo_status) on public.clientes to authenticated;

create table privado.geo_fila (
  id bigserial primary key,
  tipo text not null check (tipo in ('pedido', 'cliente', 'motorista')),
  alvo uuid not null,
  cep text, rua text, numero text, cidade text not null default 'São Paulo',
  etapa int not null default 1,
  request_id bigint, enviado_em timestamptz,
  proxima timestamptz not null default now(),
  unique (tipo, alvo)
);

create or replace function privado.urlcod(t text) returns text
language plpgsql immutable set search_path = '' as $$
declare b bytea := convert_to(coalesce(t, ''), 'UTF8'); r text := ''; i int; c int;
begin
  for i in 0 .. length(b) - 1 loop
    c := get_byte(b, i);
    if (c between 48 and 57) or (c between 65 and 90) or (c between 97 and 122) or c in (45, 46, 95, 126) then r := r || chr(c);
    else r := r || '%' || upper(lpad(to_hex(c), 2, '0')); end if;
  end loop;
  return r;
end $$;

create or replace function privado.enfileirar_geo(p_tipo text, p_alvo uuid, p_cep text, p_rua text, p_numero text, p_cidade text, p_etapa int default 1) returns void
language sql security definer set search_path = '' as $$
  insert into privado.geo_fila (tipo, alvo, cep, rua, numero, cidade, etapa)
  values (p_tipo, p_alvo, p_cep, p_rua, p_numero, coalesce(p_cidade, 'São Paulo'), p_etapa)
  on conflict (tipo, alvo) do update set cep = excluded.cep, rua = excluded.rua, numero = excluded.numero, cidade = excluded.cidade,
    etapa = excluded.etapa, request_id = null, enviado_em = null, proxima = now()
$$;

-- Gatilhos: endereço novo ou alterado volta para a fila (a não ser que a coordenada tenha sido marcada à mão)
create or replace function privado.geo_pedido() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.geo_status = 'manual' and old.geo_status is distinct from 'manual' then
    delete from privado.geo_fila where tipo = 'pedido' and alvo = new.id; return new;
  end if;
  if tg_op = 'INSERT' or (new.cep, new.logradouro, new.numero) is distinct from (old.cep, old.logradouro, old.numero) then
    if new.teste then new.geo_status := 'pendente'; return new; end if;
    new.geo := null; new.geo_status := 'pendente';
    perform privado.enfileirar_geo('pedido', new.id, new.cep, new.logradouro, new.numero, new.cidade);
  end if;
  return new;
end $$;
create trigger geo_pedido before insert or update of cep, logradouro, numero, geo_status on public.pedidos for each row execute function privado.geo_pedido();

create or replace function privado.geo_cliente() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.coleta_geo_status = 'manual' and old.coleta_geo_status is distinct from 'manual' then
    delete from privado.geo_fila where tipo = 'cliente' and alvo = new.id; return new;
  end if;
  if tg_op = 'INSERT' or (new.coleta_cep, new.coleta_logradouro, new.coleta_numero) is distinct from (old.coleta_cep, old.coleta_logradouro, old.coleta_numero) then
    new.coleta_geo := null; new.coleta_geo_status := 'pendente';
    perform privado.enfileirar_geo('cliente', new.id, new.coleta_cep, new.coleta_logradouro, new.coleta_numero, new.coleta_cidade);
  end if;
  return new;
end $$;
create trigger geo_cliente before insert or update of coleta_cep, coleta_logradouro, coleta_numero, coleta_geo_status on public.clientes for each row execute function privado.geo_cliente();

create or replace function privado.geo_motorista() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.cep_base is distinct from old.cep_base then
    new.base_geo := null;
    if new.cep_base is null then new.base_geo_status := 'falhou';
    else new.base_geo_status := 'pendente'; perform privado.enfileirar_geo('motorista', new.id, new.cep_base, null, null, 'São Paulo', 3); end if;
  end if;
  return new;
end $$;
create trigger geo_motorista before insert or update of cep_base on public.motoristas for each row execute function privado.geo_motorista();

-- Um passo da fila: confere a resposta anterior e envia o próximo endereço
create or replace function privado.geocodificar_passo() returns void
language plpgsql security definer set search_path = '' as $$
declare f privado.geo_fila; resp record; arr jsonb; lat float8; lon float8; ponto extensions.geography; situacao text; url text; cepf text;
begin
  for f in select * from privado.geo_fila where request_id is not null loop
    select status_code, content into resp from net._http_response where id = f.request_id;
    if not found then
      if f.enviado_em < now() - interval '60 seconds' then update privado.geo_fila set request_id = null, proxima = now() where id = f.id; end if;
      continue;
    end if;
    if resp.status_code <> 200 then
      update privado.geo_fila set request_id = null, proxima = now() + interval '1 minute' where id = f.id; continue;
    end if;
    begin arr := resp.content::jsonb; exception when others then arr := '[]'; end;
    lat := (arr -> 0 ->> 'lat')::float8; lon := (arr -> 0 ->> 'lon')::float8;
    if lat between -24.05 and -23.30 and lon between -46.90 and -46.30 then
      ponto := extensions.st_setsrid(extensions.st_makepoint(lon, lat), 4326)::extensions.geography;
      situacao := case when f.etapa = 1 then 'ok' else 'aproximado' end;
      if f.tipo = 'pedido' then update public.pedidos set geo = ponto, geo_status = situacao where id = f.alvo and geo_status = 'pendente';
      elsif f.tipo = 'cliente' then update public.clientes set coleta_geo = ponto, coleta_geo_status = situacao where id = f.alvo and coleta_geo_status = 'pendente';
      else update public.motoristas set base_geo = ponto, base_geo_status = situacao where id = f.alvo; end if;
      delete from privado.geo_fila where id = f.id;
    elsif f.etapa >= 3 then
      if f.tipo = 'pedido' then update public.pedidos set geo_status = 'falhou' where id = f.alvo and geo_status = 'pendente';
      elsif f.tipo = 'cliente' then update public.clientes set coleta_geo_status = 'falhou' where id = f.alvo and coleta_geo_status = 'pendente';
      else update public.motoristas set base_geo_status = 'falhou' where id = f.alvo; end if;
      delete from privado.geo_fila where id = f.id;
    else
      update privado.geo_fila set etapa = etapa + 1, request_id = null, proxima = now() where id = f.id;
    end if;
  end loop;

  if exists (select 1 from privado.geo_fila where request_id is not null) then return; end if;
  select * into f from privado.geo_fila where proxima <= now() order by proxima, id limit 1;
  if f.id is null then return; end if;
  cepf := case when f.cep ~ '^\d{8}$' then substr(f.cep, 1, 5) || '-' || substr(f.cep, 6) else f.cep end;
  url := 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&city=' || privado.urlcod(f.cidade) ||
    case f.etapa
      when 1 then '&street=' || privado.urlcod(coalesce(f.numero || ' ', '') || coalesce(f.rua, '')) || '&postalcode=' || privado.urlcod(cepf)
      when 2 then '&street=' || privado.urlcod(coalesce(f.rua, ''))
      else '&postalcode=' || privado.urlcod(cepf) end;
  if f.etapa in (1, 2) and coalesce(f.rua, '') = '' then
    update privado.geo_fila set etapa = 3 where id = f.id; return;
  end if;
  update privado.geo_fila set enviado_em = now(), request_id = net.http_get(url,
    headers := '{"User-Agent": "OrkestriaOS/1.0 (thiago.manso@orkestriaos.com.br)", "Accept-Language": "pt-BR"}'::jsonb, timeout_milliseconds := 10000)
  where id = f.id;
end $$;
revoke execute on function privado.geocodificar_passo(), privado.enfileirar_geo(text, uuid, text, text, text, text, int), privado.urlcod(text) from public, anon, authenticated;

select cron.schedule('orkestria-geocodificar', '2 seconds', 'select privado.geocodificar_passo()');

-- Põe na fila o que já existe
select privado.enfileirar_geo('cliente', id, coleta_cep, coleta_logradouro, coleta_numero, coleta_cidade) from public.clientes;
select privado.enfileirar_geo('pedido', id, cep, logradouro, numero, cidade) from public.pedidos where not teste and status not in ('entregue', 'cancelado', 'devolvido');
select privado.enfileirar_geo('motorista', id, cep_base, null, null, 'São Paulo', 3) from public.motoristas where cep_base is not null;;
