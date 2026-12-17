-- Índice repetido em comprovantes (a restrição original já garante uma por parada)
alter table public.comprovantes drop constraint if exists comprovantes_parada_unica;

-- Histórico das tarefas agendadas: guarda só 2 dias (a localização roda a cada 2 s)
select cron.schedule('orkestria-limpar-historico', '17 4 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '2 days' $$);
delete from cron.job_run_details where end_time < now() - interval '1 day';

-- Índices para as consultas mais usadas da torre e do painel
create index if not exists webhook_envios_cliente on public.webhook_envios (cliente_id);
create index if not exists webhook_envios_pedido on public.webhook_envios (pedido_id);
create index if not exists paradas_cliente on public.paradas (cliente_id);
create index if not exists perfis_cliente on public.perfis (cliente_id);
create index if not exists api_chaves_cliente on public.api_chaves (cliente_id);
create index if not exists ocorrencias_ponto on public.ocorrencias (ponto_id);;
