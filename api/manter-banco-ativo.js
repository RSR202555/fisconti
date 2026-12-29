// Chamada uma vez por dia pelo Cron da Vercel (vercel.json → crons).
// O plano gratuito do Supabase pausa projetos sem uso por cerca de 7 dias; esta leitura conta como uso.
// Lê só o que já é público (id de um artigo publicado) e não devolve dado nenhum.
export async function GET() {
  const responder = (status, corpo) => Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_KEY: chave } = process.env;
  if (!url || !chave) {
    console.error('Faltam PUBLIC_SUPABASE_URL e PUBLIC_SUPABASE_KEY na Vercel.');
    return responder(500, { ok: false });
  }
  try {
    const r = await fetch(`${url}/rest/v1/posts?select=id&limit=1`, { headers: { apikey: chave }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Supabase respondeu ${r.status}: ${await r.text()}`);
    await r.json();
    return responder(200, { ok: true });
  } catch (e) {
    console.error('Banco não respondeu:', e.message);
    return responder(500, { ok: false });
  }
}
