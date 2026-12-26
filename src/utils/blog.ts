import { getCollection } from 'astro:content';
import { CATEGORIAS } from '../content.config';

export { CATEGORIAS };

export function slugCategoria(cat: string) {
  return cat
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function formatarData(d: Date) {
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Posts publicados (sem rascunhos), do mais recente para o mais antigo */
export async function getPosts() {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export function tempoLeitura(texto = '') {
  const palavras = texto.trim().split(/\s+/).length;
  return Math.max(1, Math.round(palavras / 200));
}

/** Arte da capa de cada categoria, usada quando o artigo não tem imagem */
export const VISUAL: Record<(typeof CATEGORIAS)[number], { icone: string; palavra: string; tema: 'verde' | 'dourado' | 'areia' }> = {
  'MEI e abertura de empresa': { icone: 'foguete', palavra: 'Crescer', tema: 'dourado' },
  'Impostos e planejamento': { icone: 'grafico', palavra: 'Planejar', tema: 'verde' },
  'Profissionais da saúde': { icone: 'saude', palavra: 'Cuidar', tema: 'areia' },
  'Produtor rural': { icone: 'rural', palavra: 'Cultivar', tema: 'verde' },
  'Departamento pessoal': { icone: 'pessoas', palavra: 'Contratar', tema: 'areia' },
  'Gestão e educação empreendedora': { icone: 'educacao', palavra: 'Aprender', tema: 'dourado' },
};
