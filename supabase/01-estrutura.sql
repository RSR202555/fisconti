-- Fisconti: banco do site (contatos da oferta + blog + painel)
-- Supabase → SQL Editor → New query → colar tudo → Run. Pode ser executado mais de uma vez.

-- ---------- Administradores ----------
-- Ter login não basta: só quem está nesta tabela enxerga o painel.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

-- ---------- Contatos que responderam à oferta ----------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  whatsapp text not null check (whatsapp ~ '^[0-9]{10,13}$'),
  email text not null check (char_length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  empresa text not null check (empresa in ('mei', 'cnpj', 'sem')),
  -- aceita também o CNPJ alfanumérico
  cnpj text check (cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$'),
  oferta text not null default 'diagnostico-gratuito' check (char_length(oferta) <= 60),
  visita uuid,
  consentimento boolean not null check (consentimento),
  status text not null default 'novo' check (status in ('novo', 'contatado', 'avaliacao', 'cliente', 'perdido')),
  observacoes text not null default ''
);
create index if not exists leads_criado_em on public.leads (criado_em desc);

-- ---------- Cliques na oferta (anônimos) ----------
create table if not exists public.oferta_cliques (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  oferta text not null default 'diagnostico-gratuito' check (char_length(oferta) <= 60),
  visita uuid
);

-- ---------- Blog ----------
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  titulo text not null check (btrim(titulo) <> ''),
  descricao text not null default '',
  conteudo text not null default '',
  categoria text not null,
  imagem text,
  autor text not null default 'Ronielder Pires',
  data date not null default current_date,
  publicado boolean not null default false,
  criado_em timestamptz not null default now()
);

-- ---------- Configuração do painel ----------
create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  url_publicacao text not null default '' check (url_publicacao = '' or url_publicacao like 'https://api.netlify.com/build_hooks/%')
);
insert into public.config (id) values (1) on conflict do nothing;

-- ---------- Permissões ----------
alter table public.admins enable row level security;
alter table public.leads enable row level security;
alter table public.oferta_cliques enable row level security;
alter table public.posts enable row level security;
alter table public.config enable row level security;

revoke all on public.admins, public.leads, public.oferta_cliques, public.posts, public.config from anon, authenticated;

-- Visitante: só envia o formulário, registra o clique e lê artigos publicados.
grant insert (nome, whatsapp, email, empresa, cnpj, oferta, visita, consentimento) on public.leads to anon, authenticated;
grant insert (oferta, visita) on public.oferta_cliques to anon, authenticated;
grant select on public.posts to anon, authenticated;
-- Administrador (as regras abaixo exigem is_admin)
grant select, delete on public.leads to authenticated;
grant update (status, observacoes) on public.leads to authenticated;
grant select on public.oferta_cliques to authenticated;
grant insert, update, delete on public.posts to authenticated;
grant select, update on public.config to authenticated;

drop policy if exists "site envia contato" on public.leads;
create policy "site envia contato" on public.leads for insert to anon, authenticated with check (true);
drop policy if exists "admin le contatos" on public.leads;
create policy "admin le contatos" on public.leads for select to authenticated using ((select public.is_admin()));
drop policy if exists "admin atualiza contatos" on public.leads;
create policy "admin atualiza contatos" on public.leads for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "admin exclui contatos" on public.leads;
create policy "admin exclui contatos" on public.leads for delete to authenticated using ((select public.is_admin()));

drop policy if exists "site registra clique" on public.oferta_cliques;
create policy "site registra clique" on public.oferta_cliques for insert to anon, authenticated with check (true);
drop policy if exists "admin le cliques" on public.oferta_cliques;
create policy "admin le cliques" on public.oferta_cliques for select to authenticated using ((select public.is_admin()));

drop policy if exists "publico le publicados" on public.posts;
create policy "publico le publicados" on public.posts for select to anon, authenticated using (publicado);
drop policy if exists "admin gerencia posts" on public.posts;
create policy "admin gerencia posts" on public.posts for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "admin gerencia config" on public.config;
create policy "admin gerencia config" on public.config for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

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

-- ---------- Imagens do blog ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog', 'blog', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "admin envia imagens" on storage.objects;
create policy "admin envia imagens" on storage.objects for insert to authenticated with check (bucket_id = 'blog' and (select public.is_admin()));
