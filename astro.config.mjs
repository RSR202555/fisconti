import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Só no `npm run dev`: relê os artigos do Supabase ao abrir a página inicial ou o blog.
// No site publicado, quem atualiza é o Deploy Hook da Vercel (painel → Ajustes).
const artigosAoVivo = {
  name: 'artigos-ao-vivo',
  hooks: {
    'astro:server:setup': ({ server, refreshContent, logger }) => {
      server.middlewares.use(async (req, _res, next) => {
        if (refreshContent && /^\/(blog(\/.*)?)?(\?.*)?$/.test(req.url ?? '')) {
          await refreshContent({ loaders: ['supabase-posts'] }).catch((e) => logger.warn(`Artigos não atualizados: ${e.message}`));
        }
        next();
      });
    },
  },
};

// Trocar pelo domínio definitivo quando for registrado
export default defineConfig({
  site: 'https://www.fisconti.com.br',
  // Nenhum script embutido na página: a política de segurança (CSP, em vercel.json) só aceita arquivos do próprio site.
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [artigosAoVivo, sitemap({ filter: (pagina) => !pagina.includes('/painel') })],
});
