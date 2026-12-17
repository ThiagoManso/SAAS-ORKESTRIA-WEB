revoke select on public.pedidos from authenticated, anon;
grant select (id, cliente_id, codigo_rastreio, referencia_cliente, servico, status, destinatario_nome, destinatario_telefone,
  destinatario_email, cep, logradouro, numero, complemento, bairro, cidade, uf, geo, peso_total_kg, valor_centavos,
  observacao, criado_por, criado_em, atualizado_em, entregue_em) on public.pedidos to authenticated;
revoke insert, update on public.pedidos from anon;;
