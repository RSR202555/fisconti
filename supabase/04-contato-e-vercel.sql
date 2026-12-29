-- Só para bancos criados ANTES desta mudança. Quem rodar o completo.sql atual não precisa deste arquivo.
-- Supabase → SQL Editor → New query → colar tudo → Run. Não apaga nada e pode ser executado mais de uma vez.

-- ---------- Formulário de contato e publicação na Vercel ----------
-- As mensagens da seção Contato entram em leads com oferta = 'contato'. Nelas, e-mail e tipo de empresa são opcionais.
alter table public.leads add column if not exists perfil text;
alter table public.leads add column if not exists mensagem text;
alter table public.leads alter column email drop not null;
alter table public.leads alter column empresa drop not null;
alter table public.leads drop constraint if exists leads_campos_por_origem;
alter table public.leads add constraint leads_campos_por_origem check (
  case when oferta = 'contato'
    then mensagem is not null and char_length(btrim(mensagem)) between 1 and 3000 and (perfil is null or char_length(perfil) <= 60)
    else email is not null and empresa is not null and mensagem is null and perfil is null
  end
);
grant insert (perfil, mensagem) on public.leads to anon, authenticated;

-- Endereço que refaz o site quando um artigo muda: Deploy Hook da Vercel ou build hook da Netlify.
alter table public.config drop constraint if exists config_url_publicacao_check;
alter table public.config add constraint config_url_publicacao_check check (
  url_publicacao = ''
  or url_publicacao like 'https://api.vercel.com/v1/integrations/deploy/%'
  or url_publicacao like 'https://api.netlify.com/build_hooks/%'
);

select 'Banco atualizado!' as resultado;
