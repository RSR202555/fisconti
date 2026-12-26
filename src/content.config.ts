import { defineCollection } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { z } from 'astro/zod';

export const CATEGORIAS = [
  'MEI e abertura de empresa',
  'Impostos e planejamento',
  'Profissionais da saúde',
  'Produtor rural',
  'Departamento pessoal',
  'Gestão e educação empreendedora',
] as const;

// Com o Supabase conectado, os artigos vêm do painel (/painel). Sem ele, dos arquivos em src/content/blog.
const SUPABASE_URL = import.meta.env.PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.PUBLIC_SUPABASE_KEY;

const artigosDoBanco: Loader = {
  name: 'supabase-posts',
  async load({ store, parseData, renderMarkdown, generateDigest }) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/posts?select=*&publicado=is.true`, { headers: { apikey: SUPABASE_KEY } });
    // Falhar aqui interrompe o build: melhor manter o site atual no ar do que publicar sem os artigos.
    if (!r.ok) throw new Error(`Não foi possível ler os artigos do Supabase (${r.status}): ${await r.text()}`);
    const posts = await r.json();
    const slugs = new Set(posts.map((p: { slug: string }) => p.slug));
    for (const id of store.keys()) if (!slugs.has(id)) store.delete(id);
    for (const p of posts) {
      const digest = generateDigest(p);
      if (store.get(p.slug)?.digest === digest) continue; // sem mudança
      const data = await parseData({
        id: p.slug,
        data: { title: p.titulo, description: p.descricao, date: p.data, category: p.categoria, image: p.imagem, author: p.autor, draft: false },
      });
      store.set({ id: p.slug, digest, data, body: p.conteudo, rendered: await renderMarkdown(p.conteudo) });
    }
  },
};

const blog = defineCollection({
  loader: SUPABASE_URL && SUPABASE_KEY ? artigosDoBanco : glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    category: z.enum(CATEGORIAS),
    image: z.string().optional().nullable(),
    author: z.string().default('Ronielder Pires'),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog };
