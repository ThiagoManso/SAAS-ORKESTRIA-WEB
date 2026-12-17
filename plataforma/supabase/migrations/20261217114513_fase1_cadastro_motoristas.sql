-- ===== Dados a mais do cadastro =====
alter table public.motoristas
  add column cnh_categoria text check (cnh_categoria is null or cnh_categoria ~ '^(A|B|C|D|E|AB|AC|AD|AE)$'),
  add column cep_base text check (cep_base is null or cep_base ~ '^\d{8}$'),
  add column veiculo_modelo text,
  add column termos_aceitos_em timestamptz,
  add column termos_versao text,
  add column enviado_analise_em timestamptz,
  add column analisado_em timestamptz,
  add column analisado_por uuid references auth.users(id),
  add column motivo text,
  add column atualizado_em timestamptz not null default now();

alter table public.motorista_documentos
  add column situacao text not null default 'enviado' check (situacao in ('enviado', 'aprovado', 'recusado')),
  add column observacao text,
  add column tamanho_bytes int;
create unique index motorista_documentos_um_por_tipo on public.motorista_documentos (motorista_id, tipo) where tipo <> 'outro';

-- CPF com dígitos verificadores válidos
create or replace function public.cpf_valido(c text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare s int; d1 int; d2 int; i int;
begin
  if c !~ '^\d{11}$' or c ~ '^(\d)\1{10}$' then return false; end if;
  s := 0; for i in 1..9 loop s := s + substr(c, i, 1)::int * (11 - i); end loop;
  d1 := (s * 10) % 11; if d1 = 10 then d1 := 0; end if;
  s := 0; for i in 1..10 loop s := s + substr(c, i, 1)::int * (12 - i); end loop;
  d2 := (s * 10) % 11; if d2 = 10 then d2 := 0; end if;
  return d1 = substr(c, 10, 1)::int and d2 = substr(c, 11, 1)::int;
end $$;

-- ===== O motorista edita o próprio cadastro enquanto não foi aprovado; a situação só muda pelas funções abaixo =====
create or replace function privado.antes_salvar_motorista() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cpf_valido(new.cpf) then raise exception 'CPF inválido' using errcode = 'P0001'; end if;
  new.atualizado_em := now();
  if current_setting('orkestria.analise', true) = 'sim' then return new; end if;
  if tg_op = 'INSERT' then
    new.situacao := 'pendente'; new.aprovado_em := null; new.enviado_analise_em := null;
    new.analisado_em := null; new.analisado_por := null; new.motivo := null;
  else
    if not privado.e_equipe() and old.situacao in ('aprovado', 'bloqueado') then
      raise exception 'Cadastro aprovado ou bloqueado: para mudar algum dado, fale com a equipe Orkestria' using errcode = '42501';
    end if;
    new.situacao := old.situacao; new.aprovado_em := old.aprovado_em; new.enviado_analise_em := old.enviado_analise_em;
    new.analisado_em := old.analisado_em; new.analisado_por := old.analisado_por; new.motivo := old.motivo;
    new.usuario_id := old.usuario_id;
  end if;
  return new;
end $$;
create trigger antes_salvar_motorista before insert or update on public.motoristas
  for each row execute function privado.antes_salvar_motorista();

drop policy if exists motoristas_equipe_altera on public.motoristas;
create policy motoristas_altera on public.motoristas for update to authenticated
  using (privado.e_equipe() or usuario_id = (select auth.uid()))
  with check (privado.e_equipe() or usuario_id = (select auth.uid()));

-- Documentos: o motorista envia, troca e apaga enquanto o cadastro não foi aprovado
create or replace function privado.motorista_pode_editar(p_motorista uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.motoristas m where m.id = p_motorista and m.usuario_id = (select auth.uid())
                 and m.situacao in ('pendente', 'em_ajuste'))
$$;
revoke execute on function privado.motorista_pode_editar(uuid) from public, anon;
grant execute on function privado.motorista_pode_editar(uuid) to authenticated;

drop policy if exists docs_envia on public.motorista_documentos;
create policy docs_envia on public.motorista_documentos for insert to authenticated
  with check (privado.motorista_pode_editar(motorista_id) and situacao = 'enviado' and observacao is null);
create policy docs_apaga on public.motorista_documentos for delete to authenticated
  using (privado.motorista_pode_editar(motorista_id) or privado.e_equipe());
create policy docs_equipe_altera on public.motorista_documentos for update to authenticated
  using (privado.e_equipe()) with check (privado.e_equipe());

-- ===== Arquivos: bucket privado, uma pasta por motorista =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('motoristas', 'motoristas', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy motoristas_arquivos_envia on storage.objects for insert to authenticated
  with check (bucket_id = 'motoristas' and privado.motorista_pode_editar(((storage.foldername(name))[1])::uuid));
create policy motoristas_arquivos_le on storage.objects for select to authenticated
  using (bucket_id = 'motoristas' and (privado.e_equipe()
    or exists (select 1 from public.motoristas m where m.id::text = (storage.foldername(name))[1] and m.usuario_id = (select auth.uid()))));
create policy motoristas_arquivos_apaga on storage.objects for delete to authenticated
  using (bucket_id = 'motoristas' and (privado.e_equipe() or privado.motorista_pode_editar(((storage.foldername(name))[1])::uuid)));

-- ===== Fluxo de análise =====
create or replace function privado.docs_faltando(p_motorista uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t order by t), '{}') from unnest(array['cnh', 'crlv', 'comprovante_endereco', 'selfie']) t
  where not exists (select 1 from public.motorista_documentos d where d.motorista_id = p_motorista and d.tipo = t and d.situacao <> 'recusado')
$$;
revoke execute on function privado.docs_faltando(uuid) from public, anon, authenticated;

create or replace function public.enviar_cadastro_motorista(p_termos_versao text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.motoristas; faltam text[];
begin
  select * into m from public.motoristas where usuario_id = (select auth.uid());
  if m.id is null then raise exception 'Preencha seus dados antes de enviar' using errcode = 'P0001'; end if;
  if m.situacao not in ('pendente', 'em_ajuste') then raise exception 'Seu cadastro já foi analisado' using errcode = 'P0001'; end if;
  if m.cnh_numero is null or m.cnh_validade is null or m.cnh_categoria is null or m.chave_pix is null
     or (m.veiculo_tipo <> 'moto' and m.veiculo_tipo is null) or m.veiculo_placa is null then
    raise exception 'Faltam dados: CNH (número, categoria e validade), placa e chave Pix' using errcode = 'P0001';
  end if;
  if m.cnh_validade < current_date then raise exception 'A CNH está vencida' using errcode = 'P0001'; end if;
  faltam := privado.docs_faltando(m.id);
  if cardinality(faltam) > 0 then raise exception 'Faltam documentos: %', array_to_string(faltam, ', ') using errcode = 'P0001'; end if;
  perform set_config('orkestria.analise', 'sim', true);
  update public.motoristas set situacao = 'pendente', enviado_analise_em = now(), motivo = null,
    termos_aceitos_em = now(), termos_versao = p_termos_versao where id = m.id;
  return jsonb_build_object('situacao', 'pendente');
end $$;

create or replace function public.analisar_motorista(p_id uuid, p_decisao text, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.motoristas; faltam text[];
begin
  if not privado.e_equipe() then raise exception 'Apenas a equipe Orkestria' using errcode = '42501'; end if;
  select * into m from public.motoristas where id = p_id;
  if m.id is null then raise exception 'Motorista não encontrado'; end if;
  if p_decisao not in ('aprovar', 'ajuste', 'bloquear', 'reativar') then raise exception 'Decisão inválida'; end if;
  if p_decisao in ('ajuste', 'bloquear') and coalesce(trim(p_motivo), '') = '' then
    raise exception 'Escreva o motivo para o motorista' using errcode = 'P0001';
  end if;
  if p_decisao = 'aprovar' then
    faltam := privado.docs_faltando(m.id);
    if cardinality(faltam) > 0 then raise exception 'Faltam documentos: %', array_to_string(faltam, ', ') using errcode = 'P0001'; end if;
    if exists (select 1 from public.motorista_documentos where motorista_id = m.id and situacao = 'enviado') then
      raise exception 'Confira todos os documentos antes de aprovar' using errcode = 'P0001';
    end if;
    if m.cnh_validade is null or m.cnh_validade < current_date then raise exception 'A CNH está vencida ou sem validade' using errcode = 'P0001'; end if;
  end if;
  perform set_config('orkestria.analise', 'sim', true);
  update public.motoristas set
    situacao = case p_decisao when 'aprovar' then 'aprovado' when 'ajuste' then 'em_ajuste' when 'bloquear' then 'bloqueado' else 'aprovado' end::public.situacao_motorista,
    aprovado_em = case when p_decisao in ('aprovar', 'reativar') then coalesce(m.aprovado_em, now()) else m.aprovado_em end,
    motivo = case when p_decisao in ('ajuste', 'bloquear') then trim(p_motivo) else null end,
    enviado_analise_em = case when p_decisao = 'ajuste' then null else m.enviado_analise_em end,
    analisado_em = now(), analisado_por = (select auth.uid())
  where id = p_id;
end $$;

revoke execute on function public.enviar_cadastro_motorista(text), public.analisar_motorista(uuid, text, text) from public, anon;
grant execute on function public.enviar_cadastro_motorista(text), public.analisar_motorista(uuid, text, text) to authenticated;;
