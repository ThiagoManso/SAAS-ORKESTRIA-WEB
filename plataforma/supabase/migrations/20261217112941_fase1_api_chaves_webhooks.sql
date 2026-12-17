create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- Pedidos criados com chave de teste não entram na operação
alter table public.pedidos add column teste boolean not null default false;
grant select (teste) on public.pedidos to authenticated;
alter table public.webhook_envios add column request_id bigint;
alter table public.webhook_envios add column teste boolean not null default false;

-- ===== Chaves de API (o cliente gera; a chave completa aparece uma única vez) =====
create or replace function public.gerar_chave_api(p_nome text default 'Chave principal', p_ambiente text default 'producao')
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  cid uuid := privado.meu_cliente_id();
  prefixo text;
  segredo text;
  chave text;
begin
  if cid is null then raise exception 'Conta sem empresa vinculada' using errcode = '42501'; end if;
  if p_ambiente not in ('teste', 'producao') then raise exception 'Ambiente inválido'; end if;
  prefixo := case when p_ambiente = 'teste' then 'ork_test_' else 'ork_live_' end;
  segredo := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', 'xyz');
  chave := prefixo || segredo;
  insert into public.api_chaves (cliente_id, nome, prefixo, hash, ambiente)
  values (cid, coalesce(nullif(trim(p_nome), ''), 'Chave'), prefixo || left(segredo, 6), encode(extensions.digest(chave, 'sha256'), 'hex'), p_ambiente);
  return jsonb_build_object('chave', chave, 'prefixo', prefixo || left(segredo, 6), 'ambiente', p_ambiente);
end $$;

create or replace function public.revogar_chave_api(p_id uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.api_chaves set revogada_em = now()
  where id = p_id and cliente_id = privado.meu_cliente_id() and revogada_em is null
$$;

-- ===== Webhook do cliente =====
create or replace function public.configurar_webhook(p_url text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare cid uuid := privado.meu_cliente_id(); seg text;
begin
  if cid is null then raise exception 'Conta sem empresa vinculada' using errcode = '42501'; end if;
  if p_url is not null and p_url <> '' and p_url !~ '^https://' then raise exception 'A URL do webhook precisa começar com https://'; end if;
  update public.clientes
     set webhook_url = nullif(trim(p_url), ''),
         webhook_segredo = coalesce(webhook_segredo, 'whsec_' || encode(extensions.gen_random_bytes(24), 'hex'))
   where id = cid
  returning webhook_segredo into seg;
  return jsonb_build_object('webhook_url', nullif(trim(p_url), ''), 'segredo', seg);
end $$;

create or replace function public.meu_webhook() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('webhook_url', webhook_url, 'segredo', webhook_segredo)
  from public.clientes where id = privado.meu_cliente_id()
$$;

create or replace function public.testar_webhook() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare cid uuid := privado.meu_cliente_id(); url text;
begin
  select webhook_url into url from public.clientes where id = cid;
  if url is null then raise exception 'Configure a URL do webhook primeiro'; end if;
  insert into public.webhook_envios (cliente_id, evento, corpo, teste)
  values (cid, 'webhook.teste', jsonb_build_object('evento', 'webhook.teste', 'mensagem', 'Seu webhook da Orkestria está funcionando.', 'ocorrido_em', now()), true);
end $$;

-- O cliente não lê o segredo pela tabela, só pela função acima
revoke select on public.clientes from authenticated, anon;
grant select (id, razao_social, nome_fantasia, cnpj, email_financeiro, telefone, coleta_cep, coleta_logradouro, coleta_numero,
  coleta_complemento, coleta_bairro, coleta_cidade, coleta_uf, coleta_geo, plano, webhook_url, ativo, criado_em) on public.clientes to authenticated;

revoke execute on function public.gerar_chave_api(text, text), public.revogar_chave_api(uuid), public.configurar_webhook(text),
  public.meu_webhook(), public.testar_webhook() from public, anon;
grant execute on function public.gerar_chave_api(text, text), public.revogar_chave_api(uuid), public.configurar_webhook(text),
  public.meu_webhook(), public.testar_webhook() to authenticated;

-- ===== Envio dos webhooks: assinatura HMAC-SHA256 do corpo, novas tentativas com espera crescente =====
create or replace function privado.enviar_webhooks() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; corpo_txt text; n int := 0;
begin
  for r in
    select w.id, w.corpo, w.evento, c.webhook_url, c.webhook_segredo, w.tentativas
      from public.webhook_envios w join public.clientes c on c.id = w.cliente_id
     where w.entregue_em is null and w.request_id is null and w.tentativas < 8
       and w.proxima_tentativa <= now() and c.webhook_url is not null
     order by w.proxima_tentativa limit 100
  loop
    corpo_txt := r.corpo::text;
    update public.webhook_envios set
      request_id = net.http_post(
        url := r.webhook_url,
        body := r.corpo,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'User-Agent', 'Orkestria-Webhooks/1.0',
          'X-Orkestria-Evento', r.evento,
          'X-Orkestria-Envio', r.id::text,
          'X-Orkestria-Assinatura', 'sha256=' || encode(extensions.hmac(corpo_txt, r.webhook_segredo, 'sha256'), 'hex')),
        timeout_milliseconds := 8000),
      tentativas = r.tentativas + 1
    where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function privado.conferir_webhooks() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.webhook_envios w set
    ultimo_status = coalesce(resp.status_code, 0),
    entregue_em = case when resp.status_code between 200 and 299 then now() else null end,
    proxima_tentativa = case when resp.status_code between 200 and 299 then w.proxima_tentativa
                             else now() + (interval '1 minute' * power(3, least(w.tentativas, 7))) end,
    request_id = null
  from net._http_response resp
  where resp.id = w.request_id and w.entregue_em is null;
end $$;

revoke execute on function privado.enviar_webhooks(), privado.conferir_webhooks() from public, anon, authenticated;

select cron.schedule('orkestria-webhooks', '* * * * *', $$ select privado.conferir_webhooks(); select privado.enviar_webhooks(); $$);;
