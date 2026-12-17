revoke select on public.api_chaves from authenticated, anon;
grant select (id, cliente_id, nome, prefixo, ambiente, criado_em, usado_em, revogada_em) on public.api_chaves to authenticated;
revoke insert, update, delete on public.api_chaves from anon;;
