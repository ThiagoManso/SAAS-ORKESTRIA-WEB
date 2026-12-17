create or replace function privado.antes_salvar_motorista() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.cpf is distinct from old.cpf) and not public.cpf_valido(new.cpf) then
    raise exception 'CPF inválido' using errcode = 'P0001';
  end if;
  new.atualizado_em := now();
  -- Ações do próprio sistema (localizador, tarefas agendadas) e das funções de análise passam direto
  if current_setting('orkestria.analise', true) = 'sim' or (select auth.uid()) is null then return new; end if;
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
end $$;;
