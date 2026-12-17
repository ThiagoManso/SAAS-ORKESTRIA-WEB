do $$
declare d text;
begin
  d := pg_get_functiondef('privado.geocodificar_passo()'::regprocedure);
  d := regexp_replace(d, '\msituacao\M', 'v_sit', 'g');
  execute d;
end $$;;
