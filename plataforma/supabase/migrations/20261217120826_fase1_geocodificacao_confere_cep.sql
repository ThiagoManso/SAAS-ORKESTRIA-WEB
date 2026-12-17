alter table privado.geo_fila add column bairro text;

create or replace function privado.enfileirar_geo(p_tipo text, p_alvo uuid, p_cep text, p_rua text, p_numero text, p_cidade text, p_etapa int default 1, p_bairro text default null) returns void
language sql security definer set search_path = '' as $$
  insert into privado.geo_fila (tipo, alvo, cep, rua, numero, cidade, etapa, bairro)
  values (p_tipo, p_alvo, p_cep, p_rua, p_numero, coalesce(p_cidade, 'São Paulo'), p_etapa, p_bairro)
  on conflict (tipo, alvo) do update set cep = excluded.cep, rua = excluded.rua, numero = excluded.numero, cidade = excluded.cidade,
    bairro = excluded.bairro, etapa = excluded.etapa, request_id = null, enviado_em = null, proxima = now()
$$;
drop function privado.enfileirar_geo(text, uuid, text, text, text, text, int);
revoke execute on function privado.enfileirar_geo(text, uuid, text, text, text, text, int, text) from public, anon, authenticated;

create or replace function privado.geo_pedido() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.geo_status = 'manual' and old.geo_status is distinct from 'manual' then
    delete from privado.geo_fila where tipo = 'pedido' and alvo = new.id; return new;
  end if;
  if tg_op = 'INSERT' or (new.cep, new.logradouro, new.numero, new.bairro) is distinct from (old.cep, old.logradouro, old.numero, old.bairro) then
    if new.teste then new.geo_status := 'pendente'; return new; end if;
    new.geo := null; new.geo_status := 'pendente';
    perform privado.enfileirar_geo('pedido', new.id, new.cep, new.logradouro, new.numero, new.cidade, 1, new.bairro);
  end if;
  return new;
end $$;
drop trigger geo_pedido on public.pedidos;
create trigger geo_pedido before insert or update of cep, logradouro, numero, bairro, geo_status on public.pedidos for each row execute function privado.geo_pedido();

create or replace function privado.geo_cliente() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.coleta_geo_status = 'manual' and old.coleta_geo_status is distinct from 'manual' then
    delete from privado.geo_fila where tipo = 'cliente' and alvo = new.id; return new;
  end if;
  if tg_op = 'INSERT' or (new.coleta_cep, new.coleta_logradouro, new.coleta_numero) is distinct from (old.coleta_cep, old.coleta_logradouro, old.coleta_numero) then
    new.coleta_geo := null; new.coleta_geo_status := 'pendente';
    perform privado.enfileirar_geo('cliente', new.id, new.coleta_cep, new.coleta_logradouro, new.coleta_numero, new.coleta_cidade, 1, new.coleta_bairro);
  end if;
  return new;
end $$;

create or replace function privado.geo_motorista() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.cep_base is distinct from old.cep_base then
    new.base_geo := null;
    if new.cep_base is null then new.base_geo_status := 'falhou';
    else new.base_geo_status := 'pendente'; perform privado.enfileirar_geo('motorista', new.id, new.cep_base, null, null, 'São Paulo', 3, null); end if;
  end if;
  return new;
end $$;

create or replace function privado.normalizar(t text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(coalesce(t, '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '[^a-z0-9]', '', 'g')
$$;

create or replace function privado.geocodificar_passo() returns void
language plpgsql security definer set search_path = '' as $$
declare f privado.geo_fila; resp record; arr jsonb; e jsonb; esc jsonb; ad jsonb; pc text; lat float8; lon float8;
  ponto extensions.geography; situacao text; url text; cepf text; bairro_res text;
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
    if jsonb_typeof(arr) <> 'array' then arr := '[]'; end if;

    -- Escolhe o resultado que confere: mesmo CEP (5 dígitos) > mesmo bairro > mesma região de CEP (3 dígitos). Só capital.
    esc := null;
    for e in select * from jsonb_array_elements(arr) loop
      ad := e -> 'address';
      lat := (e ->> 'lat')::float8; lon := (e ->> 'lon')::float8;
      continue when not (lat between -24.05 and -23.30 and lon between -46.90 and -46.30);
      continue when coalesce(ad ->> 'city', ad ->> 'town', ad ->> 'municipality', 'São Paulo') <> 'São Paulo';
      pc := regexp_replace(coalesce(ad ->> 'postcode', ''), '\D', '', 'g');
      bairro_res := coalesce(ad ->> 'suburb', ad ->> 'neighbourhood', ad ->> 'quarter', '');
      if f.etapa = 3 or (length(pc) >= 5 and left(pc, 5) = left(f.cep, 5)) then esc := e || '{"_nota":3}'; exit; end if;
      if f.bairro is not null and privado.normalizar(bairro_res) = privado.normalizar(f.bairro) and coalesce((esc ->> '_nota')::int, 0) < 2 then esc := e || '{"_nota":2}'; end if;
      if length(pc) >= 3 and left(pc, 3) = left(f.cep, 3) and esc is null then esc := e || '{"_nota":1}'; end if;
    end loop;

    if esc is not null then
      ponto := extensions.st_setsrid(extensions.st_makepoint((esc ->> 'lon')::float8, (esc ->> 'lat')::float8), 4326)::extensions.geography;
      situacao := case when f.etapa = 1 and (esc ->> '_nota')::int >= 2 then 'ok' else 'aproximado' end;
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
  if f.etapa in (1, 2) and coalesce(f.rua, '') = '' then update privado.geo_fila set etapa = 3 where id = f.id; return; end if;
  cepf := case when f.cep ~ '^\d{8}$' then substr(f.cep, 1, 5) || '-' || substr(f.cep, 6) else f.cep end;
  url := 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=br&city=' || privado.urlcod(f.cidade) ||
    case f.etapa
      when 1 then '&limit=5&street=' || privado.urlcod(coalesce(f.numero || ' ', '') || f.rua)
      when 2 then '&limit=5&street=' || privado.urlcod(f.rua)
      else '&limit=1&postalcode=' || privado.urlcod(cepf) end;
  update privado.geo_fila set enviado_em = now(), request_id = net.http_get(url,
    headers := '{"User-Agent": "OrkestriaOS/1.0 (thiago.manso@orkestriaos.com.br)", "Accept-Language": "pt-BR"}'::jsonb, timeout_milliseconds := 10000)
  where id = f.id;
end $$;
revoke execute on function privado.geocodificar_passo(), privado.normalizar(text) from public, anon, authenticated;

-- Refaz o que já tinha sido localizado com a regra antiga
update public.pedidos set geo = null, geo_status = 'pendente' where geo_status in ('ok', 'aproximado');
select privado.enfileirar_geo('pedido', id, cep, logradouro, numero, cidade, 1, bairro) from public.pedidos where not teste and geo_status = 'pendente' and status not in ('entregue', 'cancelado', 'devolvido');
update public.clientes set coleta_geo = null, coleta_geo_status = 'pendente';
select privado.enfileirar_geo('cliente', id, coleta_cep, coleta_logradouro, coleta_numero, coleta_cidade, 1, coleta_bairro) from public.clientes;;
