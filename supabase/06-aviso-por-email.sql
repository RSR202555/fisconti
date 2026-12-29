-- Aviso por e-mail a cada contato novo. Rodar depois do completo.sql (ou do 05-seguranca.sql).
-- Supabase → SQL Editor → New query → colar tudo → Run. Não apaga nada e pode ser executado mais de uma vez.
-- O resultado mostra o AVISO_SEGREDO, que deve ser cadastrado na Vercel. Não envie esse valor a ninguém.

create extension if not exists pg_net with schema extensions;

-- O segredo é criado aqui, uma única vez, e fica guardado no cofre (Vault) do Supabase.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'aviso_segredo') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'aviso_segredo',
      'Autoriza o banco a chamar /api/avisar-contato'
    );
  end if;
end
$$;

create or replace function public.avisar_contato() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- A chamada sai em segundo plano, depois que o contato já foi gravado.
  perform net.http_post(
    url := 'https://www.fisconti.com.br/api/avisar-contato',
    body := jsonb_build_object(
      'nome', new.nome, 'whatsapp', new.whatsapp, 'email', new.email, 'empresa', new.empresa,
      'cnpj', new.cnpj, 'oferta', new.oferta, 'perfil', new.perfil, 'mensagem', new.mensagem
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-aviso-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_segredo')
    ),
    timeout_milliseconds := 20000
  );
  return new;
exception when others then
  raise warning 'Aviso por e-mail não disparado: %', sqlerrm;
  return new; -- o contato é gravado mesmo assim
end
$$;
revoke all on function public.avisar_contato() from public, anon, authenticated;

drop trigger if exists avisar_leads on public.leads;
create trigger avisar_leads after insert on public.leads for each row execute function public.avisar_contato();

select decrypted_secret as "AVISO_SEGREDO (cadastrar na Vercel)" from vault.decrypted_secrets where name = 'aviso_segredo';
