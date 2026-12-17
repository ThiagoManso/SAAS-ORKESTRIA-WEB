create or replace function privado.registrar_evento_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare url text; nome_evento text;
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.eventos (pedido_id, status, registrado_por) values (new.id, new.status, (select auth.uid()));
    nome_evento := case new.status
      when 'criado' then 'pedido.criado'
      when 'coletado' then 'pedido.coletado'
      when 'em_rota' then 'pedido.em_rota'
      when 'entregue' then 'pedido.entregue'
      when 'ocorrencia' then 'pedido.ocorrencia'
      when 'cancelado' then 'pedido.cancelado'
      else null end;
    select webhook_url into url from public.clientes where id = new.cliente_id;
    if nome_evento is not null and url is not null then
      insert into public.webhook_envios (cliente_id, pedido_id, evento, teste, corpo)
      values (new.cliente_id, new.id, nome_evento, new.teste, jsonb_build_object(
        'evento', nome_evento, 'id', new.id, 'codigo_rastreio', new.codigo_rastreio,
        'referencia', new.referencia_cliente, 'status', new.status, 'teste', new.teste,
        'entregue_em', new.entregue_em, 'ocorrido_em', now()));
    end if;
  end if;
  return new;
end $$;
revoke execute on function privado.registrar_evento_pedido() from public, anon, authenticated;;
