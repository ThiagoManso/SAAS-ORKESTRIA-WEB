alter table public.perfis add column email text;
update public.perfis p set email = u.email from auth.users u where u.id = p.id;

create or replace function privado.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome, email, papel)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)),
    new.email,
    case when new.raw_user_meta_data ->> 'papel' = 'motorista' then 'motorista'::public.papel else 'cliente'::public.papel end
  );
  return new;
end $$;
revoke execute on function privado.ao_criar_usuario() from public, anon, authenticated;;
