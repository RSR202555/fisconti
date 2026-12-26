// Gravação feita pelo visitante. As regras do banco só permitem inserir, nunca ler.
const URL_BASE = import.meta.env.PUBLIC_SUPABASE_URL;
const CHAVE = import.meta.env.PUBLIC_SUPABASE_KEY;
export const configurado = Boolean(URL_BASE && CHAVE);

export async function registrar(tabela: 'leads' | 'oferta_cliques', dados: Record<string, unknown>) {
  if (!configurado) throw new Error('Supabase não configurado');
  const r = await fetch(`${URL_BASE}/rest/v1/${tabela}`, {
    method: 'POST',
    headers: { apikey: CHAVE, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(dados),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`Erro ${r.status}`);
}
