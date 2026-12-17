-- ===== Parâmetros da operação (uma linha só, editável pela torre) =====
create table public.parametros_operacao (
  id boolean primary key default true check (id),
  ad_valorem_pct numeric(6,3) not null default 0.8,
  gris_pct numeric(6,3) not null default 0.2,
  peso_tabela_max_kg numeric(8,3) not null default 30,
  kg_adicional_centavos int not null default 1014,
  icms_pct numeric(6,3) not null default 0,
  icms_a_revisar boolean not null default true,
  diaria_base_centavos int not null default 50000,
  diaria_km_inclusos int not null default 100,
  diaria_km_adicional_centavos int not null default 350,
  atualizado_em timestamptz not null default now()
);
insert into public.parametros_operacao default values;
alter table public.parametros_operacao enable row level security;
create policy parametros_equipe on public.parametros_operacao for all to authenticated using (privado.e_equipe()) with check (privado.e_equipe());

-- ===== Diária por tipo de veículo (fatores iguais aos do simulador do site) =====
create table public.diarias_veiculo (
  veiculo_tipo public.tipo_veiculo primary key,
  nome text not null,
  fator numeric(6,3) not null check (fator > 0),
  capacidade_kg numeric(10,1) not null,
  capacidade_volumes int not null,
  cnh_minima text not null check (cnh_minima in ('A', 'B', 'C', 'D', 'E')),
  ordem int not null
);
insert into public.diarias_veiculo values
  ('moto', 'Moto', 0.30, 30, 25, 'A', 1),
  ('carro', 'Carro de passeio', 0.45, 200, 60, 'B', 2),
  ('utilitario', 'Fiorino / utilitário leve', 0.60, 600, 120, 'B', 3),
  ('van', 'IVECO Daily / van', 1.00, 1500, 250, 'B', 4),
  ('vuc', 'VUC', 1.37, 3000, 400, 'C', 5),
  ('tres_quartos', 'Caminhão 3/4', 1.55, 4000, 500, 'C', 6),
  ('toco', 'Toco', 1.80, 6000, 600, 'C', 7),
  ('truck', 'Truck', 2.20, 12000, 900, 'C', 8),
  ('carreta', 'Carreta', 3.00, 25000, 1500, 'E', 9);
alter table public.diarias_veiculo enable row level security;
create policy diarias_ler on public.diarias_veiculo for select to authenticated using (true);
create policy diarias_equipe on public.diarias_veiculo for all to authenticated using (privado.e_equipe()) with check (privado.e_equipe());

create or replace function privado.diaria_centavos(p_tipo public.tipo_veiculo, p_km numeric) returns int
language sql stable security definer set search_path = '' as $$
  select round((po.diaria_base_centavos + greatest(0, coalesce(p_km, 0) - po.diaria_km_inclusos) * po.diaria_km_adicional_centavos) * d.fator)::int
  from public.parametros_operacao po, public.diarias_veiculo d where d.veiculo_tipo = p_tipo
$$;
revoke execute on function privado.diaria_centavos(public.tipo_veiculo, numeric) from public, anon, authenticated;

-- ===== Tabela de preços por pedido: 4 regiões, faixas de peso, prazo por região =====
alter table public.tabela_precos add column prazo_dias int not null default 1;
alter table public.tabela_precos alter column repasse_centavos drop not null;
delete from public.tabela_precos;
insert into public.tabela_precos (regiao, cep_inicio, cep_fim, servico, peso_min_kg, peso_max_kg, valor_centavos, prazo_dias)
select 'Região ' || c.reg, c.ini, c.fim, 'dia_seguinte', f.mn, f.mx,
  round(case c.reg when 'A' then f.a when 'B' then f.b when 'C' then f.c else f.d end * 100)::int, c.prazo
from (values
 (0,0.25,7.2,8.04,8.76,13.68),(0.25,0.5,7.2,8.04,8.76,15.05),(0.5,0.75,7.2,8.04,8.76,15.2),(0.75,1,7.2,8.04,8.76,15.35),
 (1,1.5,7.27,8.12,8.84,15.5),(1.5,2,7.34,8.2,8.94,15.66),(2,2.5,8.23,9.18,10.01,17.54),(2.5,3,8.3,9.28,10.1,17.71),
 (3,3.5,9.55,10.67,11.63,20.38),(3.5,4,9.65,10.78,11.74,20.58),(4,4.5,9.94,11.1,12.1,21.19),(4.5,5,10.04,11.21,12.22,21.41),
 (5,6,11.84,13.22,14.41,25.26),(6,7,11.96,13.36,14.56,25.51),(7,8,12.08,13.5,14.7,25.76),(8,9,14.75,16.46,17.94,31.44),
 (9,10,14.89,16.63,18.12,31.75),(10,11,15.04,16.79,18.3,32.06),(11,12,15.19,16.96,18.48,32.39),(12,13,19.44,21.71,23.65,41.46),
 (13,14,19.63,21.92,23.89,41.87),(14,15,19.84,22.15,24.13,42.29),(15,16,20.03,22.37,24.37,42.71),(16,17,20.23,22.6,24.61,43.14),
 (17,18,20.44,22.82,24.86,43.57),(18,19,20.64,23.05,25.12,44.0),(19,20,20.84,23.28,25.36,44.45),(20,21,28.14,31.43,34.24,60.0),
 (21,22,28.43,31.74,34.58,60.6),(22,23,28.7,32.05,34.93,61.21),(23,24,28.99,32.38,35.28,61.82),(24,25,29.28,32.7,35.63,62.44),
 (25,26,29.58,33.02,35.99,63.06),(26,27,29.87,33.36,36.35,63.7),(27,28,30.17,33.7,36.71,64.33),(28,29,30.47,34.03,37.08,64.98),
 (29,30,30.78,34.37,37.44,65.63)
) as f(mn, mx, a, b, c, d)
cross join (values ('A',1001000,8020060,1),('C',8020070,8020320,2),('D',8020330,8020360,2),('C',8020370,8030570,2),('B',8030580,8491030,1)) as c(reg, ini, fim, prazo);

-- Pedido guarda o valor da nota e a composição do preço
alter table public.pedidos
  add column valor_nota_centavos int check (valor_nota_centavos is null or valor_nota_centavos >= 0),
  add column frete_centavos int, add column ad_valorem_centavos int, add column gris_centavos int, add column icms_centavos int,
  add column prazo_dias int, add column regiao text;
grant select (valor_nota_centavos, frete_centavos, ad_valorem_centavos, gris_centavos, icms_centavos, prazo_dias, regiao) on public.pedidos to authenticated;

-- Cálculo único do preço: frete da faixa (acima de 30 kg: faixa de 29–30 + kg adicional ou fração) + ad valorem + GRIS (+ ICMS, hoje 0)
create or replace function privado.calcular_preco(p_cep text, p_peso_kg numeric, p_servico public.servico, p_nota_centavos int)
returns table (frete_centavos int, ad_valorem_centavos int, gris_centavos int, icms_centavos int, total_centavos int, prazo_dias int, regiao text)
language plpgsql stable security definer set search_path = '' as $$
declare po public.parametros_operacao; t public.tabela_precos; peso numeric := greatest(coalesce(p_peso_kg, 0), 0.001); extra int := 0;
begin
  if not public.cep_coberto(p_cep) then return; end if;
  select * into po from public.parametros_operacao;
  select * into t from public.tabela_precos tp
   where tp.ativo and tp.servico = p_servico and p_cep::int between tp.cep_inicio and tp.cep_fim
     and least(peso, po.peso_tabela_max_kg) > tp.peso_min_kg and least(peso, po.peso_tabela_max_kg) <= tp.peso_max_kg
   order by tp.valor_centavos limit 1;
  if t.id is null then return; end if;
  if peso > po.peso_tabela_max_kg then extra := ceil(peso - po.peso_tabela_max_kg)::int * po.kg_adicional_centavos; end if;
  frete_centavos := t.valor_centavos + extra;
  ad_valorem_centavos := round(coalesce(p_nota_centavos, 0) * po.ad_valorem_pct / 100);
  gris_centavos := round(coalesce(p_nota_centavos, 0) * po.gris_pct / 100);
  icms_centavos := round((frete_centavos + ad_valorem_centavos + gris_centavos) * po.icms_pct / 100);
  total_centavos := frete_centavos + ad_valorem_centavos + gris_centavos + icms_centavos;
  prazo_dias := t.prazo_dias; regiao := t.regiao;
  return next;
end $$;
revoke execute on function privado.calcular_preco(text, numeric, public.servico, int) from public, anon, authenticated;

create or replace function privado.cotar_interno(p_cep text, p_peso_kg numeric, p_servico public.servico)
returns table (valor_centavos int, repasse_centavos int, regiao text)
language sql stable security definer set search_path = '' as $$
  select c.total_centavos, null::int, c.regiao from privado.calcular_preco(p_cep, p_peso_kg, p_servico, null) c
$$;

drop function public.cotar(text, numeric, public.servico);
create function public.cotar(p_cep text, p_peso_kg numeric, p_servico public.servico default 'dia_seguinte', p_valor_nota numeric default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when not public.cep_coberto(p_cep) then jsonb_build_object('atendido', false, 'motivo', 'CEP fora da área de cobertura (capital de SP)')
    when not (p_peso_kg > 0) then jsonb_build_object('atendido', false, 'motivo', 'Informe o peso em kg')
    when c.total_centavos is null then jsonb_build_object('atendido', false, 'motivo', 'CEP sem preço na tabela')
    else jsonb_build_object('atendido', true, 'servico', p_servico, 'valor_centavos', c.total_centavos,
      'frete_centavos', c.frete_centavos, 'ad_valorem_centavos', c.ad_valorem_centavos, 'gris_centavos', c.gris_centavos,
      'icms_centavos', c.icms_centavos, 'regiao', c.regiao, 'prazo_dias', c.prazo_dias,
      'prazo', case when c.prazo_dias = 1 then '1 dia útil após a coleta' else c.prazo_dias || ' dias úteis após a coleta' end)
  end
  from (select 1) x
  left join lateral (select * from privado.calcular_preco(p_cep, p_peso_kg, p_servico, round(p_valor_nota * 100)::int)) c on true
$$;
revoke execute on function public.cotar(text, numeric, public.servico, numeric) from public, anon;
grant execute on function public.cotar(text, numeric, public.servico, numeric) to authenticated, service_role;

create or replace function privado.precificar(p public.pedidos) returns public.pedidos
language plpgsql stable security definer set search_path = '' as $$
declare c record;
begin
  select * into c from privado.calcular_preco(p.cep, p.peso_total_kg, p.servico, p.valor_nota_centavos);
  p.frete_centavos := c.frete_centavos; p.ad_valorem_centavos := c.ad_valorem_centavos; p.gris_centavos := c.gris_centavos;
  p.icms_centavos := c.icms_centavos; p.valor_centavos := c.total_centavos; p.prazo_dias := c.prazo_dias; p.regiao := c.regiao;
  p.repasse_centavos := null;
  return p;
end $$;
revoke execute on function privado.precificar(public.pedidos) from public, anon, authenticated;

create or replace function privado.antes_inserir_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cep_coberto(new.cep) then
    raise exception 'CEP % fora da área de cobertura (capital de SP)', new.cep using errcode = 'P0001';
  end if;
  new.criado_por := coalesce(new.criado_por, (select auth.uid()));
  new := privado.precificar(new);
  return new;
end $$;

create or replace function privado.antes_atualizar_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.atualizado_em := now();
  if new.status = 'entregue' and old.status <> 'entregue' then
    new.entregue_em := coalesce(new.entregue_em, now());
  end if;
  if new.status in ('criado', 'aguardando_coleta')
     and (new.peso_total_kg, new.cep, new.valor_nota_centavos, new.servico) is distinct from (old.peso_total_kg, old.cep, old.valor_nota_centavos, old.servico) then
    new := privado.precificar(new);
  end if;
  return new;
end $$;

create or replace function privado.recalcular_peso_pedido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid uuid := coalesce(new.pedido_id, old.pedido_id); peso numeric;
begin
  select coalesce(sum(peso_kg), 0) into peso from public.volumes where pedido_id = pid;
  update public.pedidos set peso_total_kg = peso where id = pid and peso_total_kg is distinct from peso;
  return null;
end $$;

-- Rota: o motorista recebe a diária do seu veículo pelos km previstos
do $$ declare d text; a text; begin
  d := pg_get_functiondef('public.salvar_plano(date, timestamptz, jsonb)'::regprocedure);
  a := $x$repasse_previsto_centavos = (select coalesce(sum(p.repasse_centavos), 0) from public.paradas pa join public.pedidos p on p.id = pa.pedido_id where pa.rota_id = rid)$x$;
  if position(a in d) = 0 then raise exception 'trecho do repasse não encontrado'; end if;
  d := replace(d, a, $x$repasse_previsto_centavos = privado.diaria_centavos((r ->> 'veiculo_tipo')::public.tipo_veiculo, (r ->> 'km_previsto')::numeric)$x$);
  execute d;
end $$;;
