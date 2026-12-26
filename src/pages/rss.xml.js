import rss from '@astrojs/rss';
import { getPosts } from '../utils/blog';

export async function GET(context) {
  const posts = await getPosts();
  return rss({
    title: 'Blog Fisconti Soluções Contábeis',
    description: 'Contabilidade descomplicada para quem empreende.',
    site: context.site,
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.date,
      link: `/blog/${p.id}/`,
    })),
  });
}
