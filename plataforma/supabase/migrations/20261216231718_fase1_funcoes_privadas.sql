create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

alter function public.meu_papel() set schema privado;
alter function public.meu_cliente_id() set schema privado;
alter function public.meu_motorista_id() set schema privado;
alter function public.e_equipe() set schema privado;

revoke execute on function privado.meu_papel(), privado.meu_cliente_id(), privado.meu_motorista_id(), privado.e_equipe() from public, anon;
grant execute on function privado.meu_papel(), privado.meu_cliente_id(), privado.meu_motorista_id(), privado.e_equipe() to authenticated;

alter function public.ao_criar_usuario() set schema privado;
alter function public.antes_inserir_pedido() set schema privado;
alter function public.antes_atualizar_pedido() set schema privado;
alter function public.registrar_evento_pedido() set schema privado;
alter function public.antes_inserir_volume() set schema privado;
alter function public.recalcular_peso_pedido() set schema privado;

revoke execute on function privado.ao_criar_usuario(), privado.antes_inserir_pedido(), privado.antes_atualizar_pedido(),
  privado.registrar_evento_pedido(), privado.antes_inserir_volume(), privado.recalcular_peso_pedido() from public, anon, authenticated;

revoke execute on function public.rastrear(text) from public;
grant execute on function public.rastrear(text) to anon, authenticated;
revoke execute on function public.gerar_codigo_rastreio() from public, anon;;
