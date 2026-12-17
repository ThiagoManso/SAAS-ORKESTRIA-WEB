do $$
declare d text;
begin
  d := pg_get_functiondef('public.enviar_cadastro_motorista(text)'::regprocedure);
  d := replace(d, 'where id = m.id;', 'where id = m.id;' || chr(10) || '  perform set_config(''orkestria.analise'', '''', true);');
  execute d;
  d := pg_get_functiondef('public.analisar_motorista(uuid, text, text)'::regprocedure);
  d := replace(d, 'where id = p_id;', 'where id = p_id;' || chr(10) || '  perform set_config(''orkestria.analise'', '''', true);');
  execute d;
end $$;
select proname from pg_proc where proname in ('enviar_cadastro_motorista','analisar_motorista') and prosrc like '%orkestria.analise'''', '''''''', true)%';;
