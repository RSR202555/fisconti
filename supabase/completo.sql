-- =====================================================================
-- FISCONTI: SQL COMPLETO DO SUPABASE
-- 1. Antes, crie o login em Authentication > Users > Add user (marque "Auto Confirm User").
-- 2. No FINAL deste arquivo, na Parte 3, coloque o e-mail desse login.
-- 3. Cole tudo em SQL Editor > New query e clique em Run. Pode rodar de novo sem duplicar nada.
-- =====================================================================

-- ############ PARTE 1: ESTRUTURA E PERMISSÕES ############

-- ---------- Administradores ----------
-- Ter login não basta: só quem está nesta tabela enxerga o painel.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
    -- Quem ativou a verificação em duas etapas só entra depois de informar o código.
    and (
      coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified')
    )
$$;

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

-- ---------- Limite de envios (contra robôs) ----------
-- Por visitante e no total, a cada hora. Acima disso o banco responde 429 e o site oferece o WhatsApp.
-- O IP não é guardado: só um código gerado a partir dele, apagado no primeiro envio depois de 1 hora.
create table if not exists public.envios_recentes (
  tabela text not null,
  origem text,
  criado_em timestamptz not null default now()
);
create index if not exists envios_recentes_busca on public.envios_recentes (tabela, criado_em);
alter table public.envios_recentes enable row level security;
revoke all on public.envios_recentes from anon, authenticated;

create or replace function public.limitar_envios() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  por_origem constant int := tg_argv[0]::int;
  no_total constant int := tg_argv[1]::int;
  cabecalhos json := nullif(current_setting('request.headers', true), '')::json;
  ip inet;
  codigo text;
begin
  begin
    ip := btrim(coalesce(cabecalhos ->> 'cf-connecting-ip', split_part(cabecalhos ->> 'x-forwarded-for', ',', 1)))::inet;
    -- Uma mesma conexão IPv6 pode trocar de endereço à vontade dentro do bloco /64.
    if family(ip) = 6 then ip := network(set_masklen(ip, 64)); end if;
    codigo := encode(sha256(convert_to('fisconti:' || ip::text, 'UTF8')), 'hex');
  exception when others then
    codigo := null; -- sem IP válido, vale só o limite total
  end;

  perform pg_advisory_xact_lock(hashtext('envios:' || tg_table_name)); -- envios simultâneos não furam a contagem
  delete from public.envios_recentes where criado_em < now() - interval '1 hour';
  if (select count(*) from public.envios_recentes where tabela = tg_table_name) >= no_total
    or (codigo is not null and (select count(*) from public.envios_recentes where tabela = tg_table_name and origem = codigo) >= por_origem)
  then
    raise exception 'Muitos envios. Tente mais tarde.' using errcode = 'PT429';
  end if;
  insert into public.envios_recentes (tabela, origem) values (tg_table_name, codigo);
  return new;
end
$$;
revoke all on function public.limitar_envios() from public, anon, authenticated;

drop trigger if exists limitar_leads on public.leads;
create trigger limitar_leads before insert on public.leads for each row execute function public.limitar_envios('5', '100');
drop trigger if exists limitar_cliques on public.oferta_cliques;
create trigger limitar_cliques before insert on public.oferta_cliques for each row execute function public.limitar_envios('30', '2000');

-- ---------- Imagens do blog ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog', 'blog', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "admin envia imagens" on storage.objects;
create policy "admin envia imagens" on storage.objects for insert to authenticated with check (bucket_id = 'blog' and (select public.is_admin()));

-- ############ PARTE 2: ARTIGOS QUE JÁ EXISTEM NO SITE ############

insert into public.posts (slug, titulo, descricao, categoria, autor, data, imagem, publicado, conteudo) values (
  'de-mei-para-me-quando-e-como-fazer-a-transicao', 'De MEI para ME: quando e como fazer a transição', 'Seu negócio cresceu e o MEI ficou pequeno? Entenda os sinais de que chegou a hora de virar Microempresa e como fazer essa mudança com segurança.', 'MEI e abertura de empresa', 'Ronielder Pires', '2026-12-18', null, true, 'O MEI é uma ótima porta de entrada para o empreendedorismo: pouca burocracia, imposto fixo e formalização rápida. Mas, à medida que o negócio cresce, ele pode deixar de ser o enquadramento ideal — e continuar nele pode trazer **multas, cobranças retroativas e limitações** para o seu crescimento.

## Sinais de que chegou a hora de mudar

- **O faturamento passou (ou vai passar) do limite anual do MEI.** Esse é o motivo mais comum e o que exige mais atenção.
- **Você precisa contratar mais de um funcionário.** O MEI permite apenas um empregado.
- **Quer ter um sócio.** O MEI não admite sociedade.
- **Sua atividade não é permitida ao MEI**, ou você quer incluir uma nova atividade que não está na lista.
- **Clientes maiores exigem uma estrutura mais robusta** para fechar contratos.

## O que acontece se eu ultrapassar o limite?

Depende de quanto você ultrapassou. Em alguns casos, o desenquadramento vale a partir do ano seguinte; em outros, ele é **retroativo** e pode gerar impostos a pagar sobre todo o período. Por isso, o ideal é **planejar a transição antes** de estourar o limite.

> Quanto antes você planejar, mais opções você tem — e menos surpresas desagradáveis.

## Como funciona a transição

1. **Diagnóstico:** analisamos seu faturamento, suas atividades e seus planos para o futuro.
2. **Escolha do regime tributário:** Simples Nacional, Lucro Presumido ou outro — a escolha certa faz muita diferença no imposto que você vai pagar.
3. **Desenquadramento e alterações cadastrais** na Receita Federal, Junta Comercial e prefeitura.
4. **Nova rotina contábil:** emissão de notas, apuração de impostos e obrigações acessórias passam a ser acompanhadas por um contador.

## Conte com quem entende

A transição de MEI para ME não precisa ser complicada. Na Fisconti, cuidamos de todo o processo para você continuar focado no que faz de melhor: **fazer a sua empresa crescer**.'
) on conflict (slug) do nothing;

insert into public.posts (slug, titulo, descricao, categoria, autor, data, imagem, publicado, conteudo) values (
  'planejamento-tributario-pagar-menos-impostos-legalmente', 'Planejamento tributário: como pagar menos impostos dentro da lei', 'O planejamento tributário é uma das ferramentas mais poderosas para a saúde financeira da sua empresa. Veja o que é e por que ele importa.', 'Impostos e planejamento', 'Ronielder Pires', '2026-12-10', null, true, 'Muitos empresários pagam mais impostos do que deveriam simplesmente porque **nunca revisaram o enquadramento tributário** da empresa. O planejamento tributário existe justamente para evitar isso.

## O que é planejamento tributário?

É a análise das opções que a legislação oferece para que a sua empresa pague **o menor valor de impostos possível, de forma totalmente legal**. Não se trata de sonegação — é usar a lei a seu favor.

## Onde ele faz diferença

- **Escolha do regime tributário:** Simples Nacional, Lucro Presumido ou Lucro Real. Cada um tem regras próprias, e o melhor para a sua empresa depende do faturamento, da margem de lucro e da atividade.
- **Enquadramento correto das atividades:** um CNAE mal escolhido pode aumentar a alíquota.
- **Remuneração dos sócios:** o equilíbrio entre pró-labore e distribuição de lucros impacta diretamente nos tributos.
- **Aproveitamento de benefícios e créditos** previstos na legislação.

## Quando fazer?

O momento ideal é **antes da abertura da empresa** e, depois, **anualmente**, já que a escolha do regime tributário normalmente é feita no início de cada ano. Mudanças relevantes no faturamento ou na operação também são um bom gatilho para revisar.

> Contabilidade não é só entregar guias: é gerar informação para decisões mais seguras.

## Fale com a Fisconti

Nosso papel é entregar a solução. Se você nunca fez um planejamento tributário — ou não faz há algum tempo — converse com a gente e descubra quanto a sua empresa pode economizar.'
) on conflict (slug) do nothing;

insert into public.posts (slug, titulo, descricao, categoria, autor, data, imagem, publicado, conteudo) values (
  'profissionais-da-saude-pessoa-fisica-ou-juridica', 'Médicos, dentistas e psicólogos: atuar como pessoa física ou jurídica?', 'Entenda as diferenças entre trabalhar como autônomo (PF) ou abrir uma empresa (PJ) e descubra qual caminho pode reduzir seus impostos.', 'Profissionais da saúde', 'Ronielder Pires', '2026-12-15', null, true, 'Essa é uma das dúvidas mais comuns entre profissionais da saúde. E a resposta, como quase tudo em contabilidade, é: **depende do seu caso**. Mas existem pontos que ajudam muito a tomar essa decisão.

## Como funciona na pessoa física

Atuando como autônomo, você recolhe o **Imposto de Renda pelo carnê-leão**, com alíquotas progressivas que podem chegar à faixa mais alta da tabela, além da contribuição ao INSS. Para quem tem um faturamento mais alto, essa carga costuma pesar bastante.

## Como funciona na pessoa jurídica

Com uma empresa, a tributação passa a seguir o **regime tributário escolhido** (como o Simples Nacional ou o Lucro Presumido). Em muitos casos, a carga total fica significativamente menor do que na pessoa física.

Além disso, ter um CNPJ pode facilitar:

- Contratos com clínicas, hospitais e operadoras de planos de saúde;
- Organização financeira, separando as contas pessoais das profissionais;
- Planejamento da sua retirada por meio de pró-labore e distribuição de lucros.

## Então sempre vale a pena abrir empresa?

Não necessariamente. Quem fatura pouco ou está começando pode não ter vantagem — afinal, a empresa também tem custos, como a contabilidade e taxas de manutenção. **O que define a melhor opção é uma simulação com os seus números.**

## Faça a simulação

Na Fisconti, comparamos os cenários de pessoa física e jurídica para a sua realidade e mostramos, com clareza, qual caminho é mais vantajoso. Sem complicação e sem compromisso.'
) on conflict (slug) do nothing;

-- ############ PARTE 3: LIBERAR O ADMINISTRADOR ############

-- >>> TROQUE O E-MAIL NA LINHA ABAIXO <<<
insert into public.admins (user_id)
select id from auth.users where lower(email) = lower('TROQUE-PELO-EMAIL@exemplo.com')
on conflict do nothing;

-- Conferência: o resultado aparece embaixo do editor
select
  (select count(*) from public.posts) as artigos,
  (select count(*) from public.admins) as administradores,
  case when exists (select 1 from public.admins)
    then 'Tudo pronto!'
    else 'Falta o administrador: crie o login, corrija o e-mail na Parte 3 e rode de novo.'
  end as situacao;
