# Site Fisconti Soluções Contábeis

Landing page + blog em **Astro** (site estático), com painel de contatos e artigos em `/painel` (Supabase).

## Rodar localmente

```bash
npm install
npm run dev      # site em http://localhost:4321
```

## Onde editar

| O quê | Arquivo |
|---|---|
| WhatsApp, e-mail, Instagram, endereço, CNPJ/CRC | `src/data/site.ts` |
| Textos da landing (serviços, nichos, FAQ…) | `src/pages/index.astro` |
| Cores e fontes | `src/styles/global.css` |
| Posts do blog | `src/content/blog/*.md` |
| Depoimentos | `src/data/depoimentos.json` |
| Categorias do blog | `src/content.config.ts` |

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

Banco criado antes de as mensagens da seção Contato irem para o painel: executar uma vez `supabase/04-contato-e-vercel.sql` e depois `supabase/05-seguranca.sql`.

Os prints de depoimentos são trocados em `src/data/depoimentos.json` (imagens em `public/`).

### Segurança

- **Duas etapas:** `/painel` → *Ajustes* → *Verificação em duas etapas*. Depois de ativada, o banco também exige o código. Celular perdido: Supabase → *Authentication → Users* → usuário → remover o fator de MFA.
- **Limite de envios:** 5 mensagens por hora por visitante e 100 no total (`limitar_envios`, no SQL). Acima disso, o site oferece o WhatsApp.
- **Cabeçalhos:** a CSP em `vercel.json` só libera os endereços já usados. Um serviço externo novo (mapa, vídeo, métricas) precisa ser incluído ali.

### Aviso por e-mail a cada contato

Quando um contato é gravado, o banco chama `/api/avisar-contato`, que envia o aviso da caixa `fisconti@fisconti.com.br` para ela mesma. "Responder" já escreve para o cliente. O visual do e-mail fica em `api/_modelo-aviso.js`. Para ativar, uma vez e nesta ordem:

1. Publicar o site com `api/avisar-contato.js`.
2. Supabase → **SQL Editor**: executar `supabase/06-aviso-por-email.sql` e copiar o `AVISO_SEGREDO` que aparece no resultado.
3. Vercel → *Settings → Environment Variables* (ambiente *Production*): criar `SMTP_USUARIO` (`fisconti@fisconti.com.br`), `SMTP_SENHA` (senha da caixa na Hostinger) e `AVISO_SEGREDO`. Nunca usar o prefixo `PUBLIC_` nelas.
4. Refazer o deploy e enviar um contato de teste pelo site.

Se o aviso falhar, o contato continua no painel, mas não há nova tentativa. Ver o motivo em Vercel → *Logs*. Ao trocar a senha da caixa, atualizar `SMTP_SENHA` e refazer o deploy.

### Banco sempre ativo

O plano gratuito do Supabase pausa projetos sem uso por cerca de 7 dias. O Cron da Vercel (`crons` em `vercel.json`) chama `/api/manter-banco-ativo` todo dia, por volta das 6h de Brasília, e faz uma leitura mínima. Acompanhar em Vercel → *Settings → Cron Jobs*.

## Colocar no ar

A Vercel publica sozinha a cada envio para a branch `main` do GitHub. O formulário de contato grava no Supabase e aparece em `/painel` → **Contatos** e, com o aviso ativado, também chega por e-mail.

## Pendências de conteúdo (cliente)
- Foto profissional do Ronielder (substituir o bloco "Foto de Ronielder Pires" em `index.astro`)
- Depoimentos reais (`src/data/depoimentos.json`)
- Endereço completo, CNPJ e CRC (`src/data/site.ts`)
- Revisar os 3 posts iniciais do blog
- Confirmar a fonte exata do logotipo (títulos usam Cormorant Garamond como aproximação)
