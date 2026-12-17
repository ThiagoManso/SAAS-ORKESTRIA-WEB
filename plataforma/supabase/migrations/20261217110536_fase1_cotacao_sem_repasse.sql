-- Clientes não leem a tabela (ela tem o repasse do motorista); só a equipe.
drop policy precos_ler on public.tabela_precos;
create policy precos_ler on public.tabela_precos for select to authenticated using (privado.e_equipe());

-- Cotação interna (preço + repasse), usada pelos gatilhos
create or replace function privado.cotar_interno(p_cep text, p_peso_kg numeric, p_servico public.servico)
returns table (valor_centavos int, repasse_centavos int, regiao text)
language sql stable security definer set search_path = '' as $$
  select t.valor_centavos, t.repasse_centavos, t.regiao
  from public.tabela_precos t
  where public.cep_coberto(p_cep) and t.ativo and t.servico = p_servico
    and p_cep::int between t.cep_inicio and t.cep_fim
    and p_peso_kg > t.peso_min_kg and p_peso_kg <= t.peso_max_kg
  order by t.valor_centavos limit 1
$$;
revoke execute on function privado.cotar_interno(text, numeric, public.servico) from public, anon, authenticated;

-- Cotação pública para clientes logados: só preço e se o CEP é atendido
drop function public.cotar(text, numeric, public.servico);
create function public.cotar(p_cep text, p_peso_kg numeric, p_servico public.servico default 'dia_seguinte')
returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when not public.cep_coberto(p_cep) then jsonb_build_object('atendido', false, 'motivo', 'CEP fora da área de cobertura (capital de SP)')
    when c.valor_centavos is null then jsonb_build_object('atendido', false, 'motivo', 'Peso fora das faixas da tabela')
    else jsonb_build_object('atendido', true, 'servico', p_servico, 'valor_centavos', c.valor_centavos, 'prazo', 'dia seguinte à coleta')
  end
  from (select 1) x
  left join lateral (select * from privado.cotar_interno(p_cep, p_peso_kg, p_servico)) c on true
$$;
revoke execute on function public.cotar(text, numeric, public.servico) from public, anon;
grant execute on function public.cotar(text, numeric, public.servico) to authenticated;

-- Gatilhos passam a usar a cotação interna
create or replace function privado.antes_inserir_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cot record;
begin
  if not public.cep_coberto(new.cep) then
    raise exception 'CEP % fora da área de cobertura (capital de SP)', new.cep using errcode = 'P0001';
  end if;
  new.criado_por := coalesce(new.criado_por, (select auth.uid()));
  if new.valor_centavos is null and new.peso_total_kg > 0 then
    select * into cot from privado.cotar_interno(new.cep, new.peso_total_kg, new.servico);
    new.valor_centavos := cot.valor_centavos;
    new.repasse_centavos := cot.repasse_centavos;
  end if;
  return new;
end $$;

create or replace function privado.recalcular_peso_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid := coalesce(new.pedido_id, old.pedido_id);
  peso numeric; ped record; cot record;
begin
  select coalesce(sum(peso_kg), 0) into peso from public.volumes where pedido_id = pid;
  select * into ped from public.pedidos where id = pid;
  if ped.status in ('criado', 'aguardando_coleta') then
    select * into cot from privado.cotar_interno(ped.cep, peso, ped.servico);
    update public.pedidos set peso_total_kg = peso, valor_centavos = cot.valor_centavos, repasse_centavos = cot.repasse_centavos where id = pid;
  else
    update public.pedidos set peso_total_kg = peso where id = pid;
  end if;
  return null;
end $$;
revoke execute on function privado.antes_inserir_pedido(), privado.recalcular_peso_pedido() from public, anon, authenticated;;
