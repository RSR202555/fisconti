# Site Fisconti Soluções Contábeis

Landing page + blog em **Astro** (site estático) com **painel de publicações** (Decap CMS) em `/admin`.

## Rodar localmente

```bash
npm install
npm run dev      # site em http://localhost:4321
npm run cms      # (outro terminal) libera o painel para editar os arquivos locais
```

Painel local: http://localhost:4321/admin/index.html → botão **Entrar** (sem senha no modo local).

## Onde editar

| O quê | Arquivo |
|---|---|
| WhatsApp, e-mail, Instagram, endereço, CNPJ/CRC | `src/data/site.ts` |
| Textos da landing (serviços, nichos, FAQ…) | `src/pages/index.astro` |
| Cores e fontes | `src/styles/global.css` |
| Posts do blog | `src/content/blog/*.md` (ou pelo painel) |
| Depoimentos | `src/data/depoimentos.json` (ou pelo painel) |
| Categorias do blog | `src/content.config.ts` **e** `public/admin/config.yml` (manter iguais) |

## Painel e banco de dados (/painel)

O painel em `/painel` reúne os **contatos da oferta e da seção Contato** (gráfico de cliques, quadro de etapas e ficha com anotações), os **artigos do blog** com prévia e os ajustes, inclusive a troca de senha. Usa o Supabase. Enquanto ele não estiver conectado, o blog lê `src/content/blog` e o formulário da oferta encaminha a pessoa para o WhatsApp.

### Conectar (uma vez)

1. Criar conta e projeto em https://supabase.com (região São Paulo).
2. **Authentication → Users → Add user**: criar o login do administrador (marcar *Auto Confirm User*).
3. Em `supabase/completo.sql`, trocar o e-mail da Parte 3 (no final) pelo desse login.
4. **SQL Editor**: colar o `supabase/completo.sql` inteiro e executar. O resultado deve dizer "Tudo pronto!". (Os arquivos `01`, `02` e `03` são as mesmas partes, separadas.)
5. **Authentication → Sign In / Providers**: desligar *Allow new users to sign up*.
6. **Project Settings → API Keys**: copiar a URL do projeto e a chave **publishable** (ou *anon*). Nunca usar a *secret* / *service_role*.
7. Copiar `.env.example` para `.env`, preencher e reiniciar `npm run dev`. Na Vercel, criar as mesmas variáveis em *Settings → Environment Variables* e refazer o deploy.
8. Vercel → *Settings → Git → Deploy Hooks*: criar um para a branch `main`, copiar o endereço e salvar em `/painel` → **Ajustes**. Assim o site se atualiza quando um artigo publicado muda.

Localmente, os artigos são relidos do banco ao abrir ou recarregar o blog. No site publicado, eles aparecem depois que a Vercel refaz o site (item 8).

Banco criado antes de as mensagens da seção Contato irem para o painel: executar uma vez `supabase/04-contato-e-vercel.sql`.

Depois de conectar, os artigos são editados em `/painel`; a parte de blog do `/admin` deixa de valer. O `/admin` continua servindo para os prints de depoimentos.

### Banco sempre ativo

O plano gratuito do Supabase pausa projetos sem uso por cerca de 7 dias. O Cron da Vercel (`crons` em `vercel.json`) chama `/api/manter-banco-ativo` todo dia, por volta das 6h de Brasília, e faz uma leitura mínima. Acompanhar em Vercel → *Settings → Cron Jobs*.

## Painel de publicações (/admin)

O cliente gerencia pelo painel:
- **Publicações do blog**: criar, editar, excluir, imagem de capa, categoria, rascunho
- **Depoimentos**: adicionar/remover depoimentos com foto

Cada publicação vira um commit no GitHub e a Netlify republica o site automaticamente (~1 min).

### Colocar no ar (uma vez)

1. Criar repositório no GitHub (ex.: `fisconti-site`) e enviar esta pasta.
2. Em `public/admin/config.yml`, trocar `repo: SEU-USUARIO/fisconti-site` pelo repositório real.
3. Netlify → **Add new site → Import from GitHub** → escolher o repositório (o `netlify.toml` já configura o build).
4. Login do painel (GitHub OAuth):
   - GitHub → Settings → Developer settings → **OAuth Apps → New**
     - Homepage URL: URL do site
     - Authorization callback URL: `https://api.netlify.com/auth/done`
   - Netlify → Site configuration → **Access & security → OAuth → Install provider → GitHub** (colar Client ID e Secret).
5. Criar uma conta GitHub para o cliente e adicioná-la como **colaboradora** do repositório.
6. Domínio: registrar (Registro.br) e apontar na Netlify; atualizar `site` em `astro.config.mjs` e `site_url` no `config.yml`.
7. Formulário de contato: grava no Supabase e aparece em `/painel` → **Contatos** (não envia notificação por e-mail).

O cliente acessa `https://dominio/admin`, clica em **Entrar com GitHub** e publica.

## Pendências de conteúdo (cliente)
- Foto profissional do Ronielder (substituir o bloco "Foto de Ronielder Pires" em `index.astro`)
- Depoimentos reais (pelo painel)
- E-mail definitivo, endereço completo, CNPJ e CRC (`src/data/site.ts`)
- Revisar os 3 posts iniciais do blog
- Confirmar a fonte exata do logotipo (títulos usam Cormorant Garamond como aproximação)
