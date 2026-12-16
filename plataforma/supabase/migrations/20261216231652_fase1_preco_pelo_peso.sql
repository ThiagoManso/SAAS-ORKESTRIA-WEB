-- Recalcula peso e preço do pedido quando os volumes mudam (antes da coleta)
create or replace function public.recalcular_peso_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid := coalesce(new.pedido_id, old.pedido_id);
  peso numeric;
  ped record;
  cot record;
begin
  select coalesce(sum(peso_kg), 0) into peso from public.volumes where pedido_id = pid;
  select * into ped from public.pedidos where id = pid;
  if ped.status in ('criado', 'aguardando_coleta') then
    select * into cot from public.cotar(ped.cep, peso, ped.servico);
    update public.pedidos
       set peso_total_kg = peso,
           valor_centavos = cot.valor_centavos,
           repasse_centavos = cot.repasse_centavos
     where id = pid;
  else
    update public.pedidos set peso_total_kg = peso where id = pid;
  end if;
  return null;
end $$;

revoke execute on function public.recalcular_peso_pedido() from anon, authenticated;;
