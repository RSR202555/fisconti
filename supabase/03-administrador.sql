-- Antes: Supabase → Authentication → Users → Add user (e-mail e senha, marcando "Auto Confirm User").
-- Depois troque o e-mail abaixo pelo mesmo que você cadastrou e clique em Run.
insert into public.admins (user_id)
select id from auth.users where email = 'TROQUE-PELO-EMAIL@exemplo.com'
on conflict do nothing
returning 'administrador liberado' as resultado;
-- Se não aparecer "administrador liberado", o e-mail está diferente do cadastrado (ou já estava liberado).
