do $$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('privado.geocodificar_passo()'::regprocedure);
  a := $x$      update privado.geo_fila set request_id = null, proxima = now() + interval '1 minute' where id = f.id; continue;
    end if;$x$;
  b := a || $x$
    if f.etapa = 0 then
      -- ViaCEP: descobre rua e bairro do CEP e segue para a busca pela rua
      begin arr := resp.content::jsonb; exception when others then arr := '{}'; end;
      if coalesce(arr ->> 'logradouro', '') <> '' then
        update privado.geo_fila set rua = arr ->> 'logradouro', bairro = arr ->> 'bairro', etapa = 2, request_id = null, proxima = now() where id = f.id;
      else
        update privado.geo_fila set etapa = 3, request_id = null, proxima = now() where id = f.id;
      end if;
      continue;
    end if;$x$;
  if position(a in d) = 0 then raise exception 'trecho 1 não encontrado'; end if;
  d := replace(d, a, b);
  a := $x$  if f.etapa in (1, 2) and coalesce(f.rua, '') = '' then$x$;
  b := $x$  if f.etapa = 0 then
    update privado.geo_fila set enviado_em = now(), request_id = net.http_get('https://viacep.com.br/ws/' || f.cep || '/json/', timeout_milliseconds := 8000) where id = f.id;
    return;
  end if;
$x$ || a;
  if position(a in d) = 0 then raise exception 'trecho 2 não encontrado'; end if;
  d := replace(d, a, b);
  execute d;
end $$;

create or replace function privado.geo_motorista() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.cep_base is distinct from old.cep_base then
    new.base_geo := null;
    if new.cep_base is null then new.base_geo_status := 'falhou';
    else new.base_geo_status := 'pendente'; perform privado.enfileirar_geo('motorista', new.id, new.cep_base, null, null, 'São Paulo', 0, null); end if;
  end if;
  return new;
end $$;

update public.motoristas set base_geo_status = 'pendente' where base_geo_status = 'falhou' and cep_base is not null;
select privado.enfileirar_geo('motorista', id, cep_base, null, null, 'São Paulo', 0, null) from public.motoristas where base_geo_status = 'pendente' and cep_base is not null;;
