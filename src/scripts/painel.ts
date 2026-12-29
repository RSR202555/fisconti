import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { marked } from 'marked';

const URL_BASE = import.meta.env.PUBLIC_SUPABASE_URL;
const CHAVE = import.meta.env.PUBLIC_SUPABASE_KEY;

const SITUACOES: Record<string, string> = { novo: 'Novos', contatado: 'Contatados', avaliacao: 'Em avaliação', cliente: 'Viraram clientes', perdido: 'Sem interesse' };
const EMPRESAS: Record<string, string> = { mei: 'MEI', cnpj: 'CNPJ', sem: 'Ainda não abriu' };
const veioDoContato = (l: Lead) => l.oferta === 'contato'; // seção Contato do site, e não a oferta
const tipoEmpresa = (l: Lead) => l.perfil || EMPRESAS[l.empresa ?? ''] || 'Não informado';
const LIMITE = 500;
const DIAS = 14;
const VISUAL: Record<string, { icone: string; tema: string }> = JSON.parse(document.body.dataset.visual!);

interface Lead { id: string; criado_em: string; nome: string; whatsapp: string; email: string | null; empresa: string | null; cnpj: string | null; oferta: string; perfil: string | null; mensagem: string | null; status: string; observacoes: string }
interface Post { id: string; slug: string; titulo: string; descricao: string; conteudo: string; categoria: string; imagem: string | null; autor: string; data: string; publicado: boolean }

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;

// Os dados vêm de um formulário público: entram sempre como texto, nunca como HTML.
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...filhos: (Node | string)[]) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}

const icone = (nome: string) => $<HTMLTemplateElement>('#i-' + nome).content.cloneNode(true);

let tempoAviso = 0;
function avisar(msg: string, falhou = false) {
  const a = $('#aviso');
  a.textContent = msg;
  a.classList.toggle('falhou', falhou);
  a.hidden = false;
  // Popover: aparece por cima da ficha, que é um dialog
  a.popover = 'manual';
  if (a.matches(':popover-open')) a.hidePopover();
  a.showPopover();
  clearTimeout(tempoAviso);
  tempoAviso = window.setTimeout(() => { a.hidePopover(); a.hidden = true; }, falhou ? 9000 : 5000);
}
const erro = (acao: string, e: { message: string }) => avisar(`Não foi possível ${acao}: ${e.message}`, true);

function erroLogin(msg: string, form = '#login') {
  const p = $(form + ' .erro');
  p.textContent = msg;
  p.hidden = false;
}

if (!URL_BASE || !CHAVE) {
  erroLogin('O painel ainda não está ligado ao banco de dados. Siga o passo a passo "Painel e banco de dados" do README.');
  $<HTMLButtonElement>('#login button').disabled = true;
} else {
  iniciar(createClient(URL_BASE, CHAVE));
}

function iniciar(db: SupabaseClient) {
  let leads: Lead[] = [];
  let posts: Post[] = [];
  let cliques: string[] = [];
  let arrastado: Lead | null = null;
  let post: Post | null = null;
  let capa: string | null = null;

  // ---------- Acesso ----------
  // Com a verificação em duas etapas ativa, a senha sozinha não abre o painel (o banco também exige o código).
  async function pedirCodigo() {
    const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) { erroLogin(`Não foi possível verificar o acesso: ${error.message}`); return true; }
    if (data.nextLevel !== 'aal2' || data.currentLevel === 'aal2') return false;
    $('#login').hidden = true;
    $('#codigo').hidden = false;
    $<HTMLInputElement>('#codigo input').focus();
    return true;
  }
  $('#codigo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const botao = $<HTMLButtonElement>('#codigo .btn');
    const digitado = $<HTMLInputElement>('#codigo input');
    $('#codigo .erro').hidden = true;
    botao.disabled = true;
    const { data } = await db.auth.mfa.listFactors();
    const fator = data?.totp[0];
    const { error } = fator ? await db.auth.mfa.challengeAndVerify({ factorId: fator.id, code: digitado.value.trim() }) : { error: { message: 'verificação não encontrada' } };
    digitado.value = '';
    if (error) { erroLogin('Código incorreto ou vencido. Digite o que está aparecendo agora no aplicativo.', '#codigo'); digitado.focus(); }
    else {
      $('#codigo').hidden = true;
      $('#login').hidden = false;
      await abrir();
    }
    botao.disabled = false;
  });
  $('#outra-conta').addEventListener('click', async () => { await db.auth.signOut({ scope: 'local' }); location.reload(); });

  async function abrir() {
    if (await pedirCodigo()) return;
    const { data, error } = await db.rpc('is_admin');
    if (error || !data) {
      await db.auth.signOut();
      return erroLogin(error ? `Não foi possível verificar o acesso: ${error.message}` : 'Este usuário não tem acesso ao painel.');
    }
    const { data: sessao } = await db.auth.getSession();
    $('#conta').textContent = `Você entrou como ${sessao.session?.user.email ?? ''}`;
    $('#entrada').hidden = true;
    $('#app').hidden = false;
    mostrar('contatos');
  }
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target as HTMLFormElement);
    const botao = $<HTMLButtonElement>('#login button');
    $('#login .erro').hidden = true;
    botao.disabled = true;
    const { error } = await db.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('senha')) });
    if (error) erroLogin(error.code === 'invalid_credentials' ? 'E-mail ou senha incorretos.' : error.code === 'email_not_confirmed' ? 'Este e-mail ainda não foi confirmado no Supabase.' : `Não foi possível entrar: ${error.message}`);
    else await abrir();
    botao.disabled = false;
  });
  $('#sair').addEventListener('click', async () => { await db.auth.signOut(); location.reload(); });
  db.auth.getSession().then(({ data }) => { if (data.session) abrir(); });

  function mostrar(aba: string) {
    document.querySelectorAll<HTMLElement>('[data-aba]').forEach((b) => {
      const ativa = b.dataset.aba === aba;
      if (ativa) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
      $('#' + b.dataset.aba).hidden = !ativa;
    });
    if (aba === 'contatos') carregarLeads();
    if (aba === 'blog') { fecharEditor(); carregarPosts(); }
    if (aba === 'ajustes') carregarAjustes();
  }
  document.querySelectorAll<HTMLElement>('[data-aba]').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.aba!)));

  // ---------- Contatos ----------
  const busca = $<HTMLInputElement>('#busca');
  const ficha = $<HTMLDialogElement>('#ficha');
  busca.addEventListener('input', desenharQuadro);

  const chaveDia = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  function haQuanto(iso: string) {
    const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (min < 1) return 'agora mesmo';
    if (min < 60) return `há ${min} min`;
    if (min < 1440) return `há ${plural(Math.floor(min / 60), 'hora', 'horas')}`;
    return `há ${plural(Math.floor(min / 1440), 'dia', 'dias')}`;
  }
  function linkZap(l: Lead) {
    const fone = l.whatsapp.length <= 11 ? '55' + l.whatsapp : l.whatsapp;
    const ola = `Olá, ${l.nome.split(' ')[0]}! Aqui é da Fisconti. Recebemos ${veioDoContato(l) ? 'a sua mensagem pelo site' : 'o seu pedido de diagnóstico gratuito'}.`;
    return el('a', { className: 'btn btn-gold', href: `https://wa.me/${fone}?text=${encodeURIComponent(ola)}`, target: '_blank', rel: 'noopener' }, icone('whatsapp'), 'Chamar no WhatsApp');
  }
  const foneBonito = (f: string) => f.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
  const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).map((p) => [...p][0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();

  async function buscarCliques(desde: Date) {
    const datas: string[] = [];
    for (let i = 0; i < 20; i++) {
      const { data, error } = await db.from('oferta_cliques').select('criado_em').gte('criado_em', desde.toISOString()).order('criado_em').range(i * 1000, i * 1000 + 999);
      if (error) { erro('carregar os cliques', error); break; }
      datas.push(...data.map((c) => c.criado_em));
      if (data.length < 1000) break;
    }
    return datas;
  }
  async function carregarLeads(silencioso = false) {
    const desde = new Date();
    desde.setHours(0, 0, 0, 0);
    desde.setDate(desde.getDate() - DIAS + 1);
    const [{ data, error }, novosCliques] = await Promise.all([db.from('leads').select('*').order('criado_em', { ascending: false }).limit(LIMITE), buscarCliques(desde)]);
    if (error) { if (!silencioso) erro('carregar os contatos', error); return; }
    if (ficha.open || arrastado) return; // não mexe na tela durante um atendimento
    const conhecidos = new Set(leads.map((l) => l.id));
    const chegaram = silencioso ? data.filter((l) => !conhecidos.has(l.id)) : [];
    leads = data;
    cliques = novosCliques;
    desenhar();
    if (chegaram.length) avisar(chegaram.length === 1 ? `Novo contato: ${chegaram[0].nome}` : `${chegaram.length} novos contatos`);
  }
  setInterval(() => { if (!document.hidden && !$('#app').hidden && !$('#contatos').hidden) carregarLeads(true); }, 60000);

  function desenhar() {
    const h = new Date().getHours();
    const esperando = leads.filter((l) => l.status === 'novo');
    $('#saudacao').textContent = h < 12 ? 'Bom dia!' : h < 18 ? 'Boa tarde!' : 'Boa noite!';
    $('#resumo').textContent = esperando.length ? `${plural(esperando.length, 'pessoa está', 'pessoas estão')} esperando o seu contato.` : 'Nenhum contato esperando. Tudo em dia por aqui.';
    $('#badge').hidden = !esperando.length;
    $('#badge').textContent = String(esperando.length);
    desenharProximo(esperando);
    desenharGrafico();
    desenharQuadro();
  }
  function desenharProximo(esperando: Lead[]) {
    const l = esperando.at(-1); // quem espera há mais tempo
    if (!l) {
      return $('#proximo').replaceChildren(
        el('p', { className: 'rot', textContent: 'Próximo atendimento' }),
        el('h2', { textContent: leads.length ? 'Todos já foram atendidos' : 'Seu primeiro contato vai aparecer aqui' }),
        el('p', { textContent: leads.length ? 'Aproveite para retomar quem está em avaliação.' : 'Assim que alguém responder à oferta ou enviar uma mensagem pelo site, você vê o nome e já pode chamar.' }));
    }
    const ver = el('button', { className: 'btn btn-ghost', textContent: 'Ver ficha' });
    ver.addEventListener('click', () => abrirFicha(l));
    $('#proximo').replaceChildren(
      el('p', { className: 'rot', textContent: 'Próximo atendimento' }),
      el('h2', { textContent: l.nome }),
      el('p', { textContent: `${tipoEmpresa(l)}, ${veioDoContato(l) ? 'enviou uma mensagem' : 'pediu o diagnóstico'} ${haQuanto(l.criado_em)}` }),
      el('div', { className: 'acoes' }, linkZap(l), ver));
  }
  function desenharGrafico() {
    const contar = (datas: string[]) => datas.reduce((m, d) => { const k = chaveDia(new Date(d)); return m.set(k, (m.get(k) ?? 0) + 1); }, new Map<string, number>());
    const porClique = contar(cliques);
    const porLead = contar(leads.filter((l) => !veioDoContato(l)).map((l) => l.criado_em));
    const dias = Array.from({ length: DIAS }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - DIAS + 1 + i);
      return { dia: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), c: porClique.get(chaveDia(d)) ?? 0, l: porLead.get(chaveDia(d)) ?? 0 };
    });
    const tc = dias.reduce((s, d) => s + d.c, 0);
    const tl = dias.reduce((s, d) => s + d.l, 0);
    const max = Math.max(1, ...dias.flatMap((d) => [d.c, d.l]));
    $('#t-cliques').textContent = String(tc);
    $('#t-leads').textContent = String(tl);
    $('#t-taxa').textContent = tc ? `${Math.min(100, Math.round((tl / tc) * 100))}%` : '–';
    const barra = (n: number) => { const i = el('i'); i.style.height = `${(n / max) * 100}%`; return i; };
    $('#plot').replaceChildren(...(tc + tl ? dias.map((d) => el('button', { className: 'dia', type: 'button', ariaLabel: `${d.dia}: ${plural(d.c, 'clique', 'cliques')}, ${plural(d.l, 'contato', 'contatos')}` },
      el('span', { className: 'col' }, barra(d.c), barra(d.l)),
      el('span', { className: 'rotulo', textContent: d.dia.slice(0, 2) }),
      el('span', { className: 'dica' }, el('b', { textContent: d.dia }), el('span', { textContent: plural(d.c, 'clique', 'cliques') }), el('span', { textContent: plural(d.l, 'contato', 'contatos') }))))
      : [el('p', { className: 'sem-dados', textContent: 'Os cliques e contatos dos próximos dias aparecem aqui.' })]));
    const linha = (tag: 'th' | 'td', ...v: (string | number)[]) => el('tr', {}, ...v.map((x) => el(tag, { textContent: String(x) })));
    $('#tabela').replaceChildren(el('table', {}, linha('th', 'Dia', 'Cliques', 'Contatos'), ...dias.map((d) => linha('td', d.dia, d.c, d.l))));
  }

  async function mover(l: Lead, status: string) {
    if (l.status === status) return;
    const antes = l.status;
    l.status = status;
    desenhar();
    const { error } = await db.from('leads').update({ status }).eq('id', l.id).select('id').single();
    if (error) { l.status = antes; desenhar(); return erro('mudar a etapa', error); }
    avisar(`${l.nome.split(' ')[0]} foi para "${SITUACOES[status]}".`);
  }
  function desenharQuadro() {
    const q = busca.value.trim().toLowerCase();
    const digitos = q.replace(/[^0-9a-z]/g, '');
    const achados = leads.filter((l) => !q || l.nome.toLowerCase().includes(q) || (l.email ?? '').toLowerCase().includes(q) || (digitos && `${l.whatsapp} ${(l.cnpj ?? '').toLowerCase()}`.includes(digitos)));
    $('#quadro').replaceChildren(...Object.entries(SITUACOES).map(([id, nome]) => {
      const daqui = achados.filter((l) => l.status === id);
      const col = el('div', { className: 'etapa' }, el('h3', {}, nome, el('span', { textContent: String(daqui.length) })), ...daqui.map(cartao),
        ...(daqui.length ? [] : [el('p', { textContent: q ? 'Ninguém com essa busca.' : 'Arraste alguém para cá.' })]));
      col.dataset.etapa = id;
      col.addEventListener('dragover', (e) => { if (arrastado) { e.preventDefault(); col.classList.add('alvo'); } });
      col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget as Node)) col.classList.remove('alvo'); });
      col.addEventListener('drop', (e) => { e.preventDefault(); const l = arrastado; arrastado = null; col.classList.remove('alvo'); if (l) mover(l, id); });
      return col;
    }));
  }
  function cartao(l: Lead) {
    const c = el('div', { className: 'pessoa', draggable: true, tabIndex: 0, role: 'button' },
      el('span', { className: 'inicial', textContent: iniciais(l.nome), ariaHidden: 'true' }), el('strong', { textContent: l.nome }), el('small', { textContent: `${tipoEmpresa(l)}, ${haQuanto(l.criado_em)}` }));
    c.addEventListener('click', () => abrirFicha(l));
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirFicha(l); } });
    c.addEventListener('dragstart', (e) => { arrastado = l; e.dataTransfer!.setData('text/plain', l.id); e.dataTransfer!.effectAllowed = 'move'; c.classList.add('indo'); });
    c.addEventListener('dragend', () => { arrastado = null; c.classList.remove('indo'); });
    return c;
  }
  function abrirFicha(l: Lead) {
    const fechar = el('button', { className: 'fechar', ariaLabel: 'Fechar ficha' }, icone('fechar'));
    fechar.addEventListener('click', () => ficha.close());
    const obs = el('textarea', { rows: 5, value: l.observacoes, placeholder: 'O que foi conversado, próximos passos, melhor horário…' });
    const salvar = el('button', { className: 'btn btn-green', textContent: 'Salvar anotações' });
    const excluir = el('button', { className: 'perigo', textContent: 'Excluir contato' });
    const etapas = Object.entries(SITUACOES).map(([id, nome]) => {
      const b = el('button', { type: 'button', textContent: nome });
      b.setAttribute('aria-pressed', String(l.status === id));
      b.addEventListener('click', async () => { await mover(l, id); etapas.forEach((x) => x.setAttribute('aria-pressed', String(x.textContent === SITUACOES[l.status]))); });
      return b;
    });
    salvar.addEventListener('click', async () => {
      const { error } = await db.from('leads').update({ observacoes: obs.value }).eq('id', l.id).select('id').single();
      if (error) return erro('salvar as anotações', error);
      l.observacoes = obs.value;
      avisar('Anotações salvas.');
    });
    excluir.addEventListener('click', async () => {
      if (!confirm(`Excluir o contato de ${l.nome}? Não dá para desfazer.`)) return;
      const { error } = await db.from('leads').delete().eq('id', l.id).select('id').single();
      if (error) return erro('excluir o contato', error);
      obs.value = l.observacoes;
      ficha.close();
      leads = leads.filter((x) => x.id !== l.id);
      desenhar();
      avisar('Contato excluído.');
    });
    ficha.onclose = () => { if (obs.value !== l.observacoes) salvar.click(); }; // não perde o que foi digitado
    ficha.replaceChildren(
      el('div', { className: 'ficha-topo' }, fechar, el('h2', { id: 'ficha-nome', textContent: l.nome }),
        el('p', { textContent: `${veioDoContato(l) ? 'Enviou uma mensagem' : 'Pediu o diagnóstico'} em ${new Date(l.criado_em).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}` }), linkZap(l)),
      el('div', { className: 'ficha-corpo' },
        el('ul', {},
          el('li', {}, icone('whatsapp'), foneBonito(l.whatsapp)),
          ...(l.email ? [el('li', {}, icone('email'), el('a', { href: `mailto:${encodeURIComponent(l.email)}`, textContent: l.email }))] : []),
          el('li', {}, icone('predio'), tipoEmpresa(l) + (l.cnpj ? `, ${l.cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5')}` : ''))),
        ...(l.mensagem ? [el('div', { className: 'recado' }, el('strong', { textContent: 'Mensagem' }), el('p', { textContent: l.mensagem }))] : []),
        el('fieldset', {}, el('legend', { textContent: 'Etapa' }), el('div', { className: 'chips' }, ...etapas)),
        el('label', {}, 'Anotações', obs),
        el('div', { className: 'acoes' }, salvar), excluir));
    ficha.showModal();
  }
  ficha.addEventListener('click', (e) => { if (e.target === ficha) ficha.close(); });

  // ---------- Blog ----------
  const editor = $<HTMLFormElement>('#editor');
  const campo = (n: string) => editor.elements.namedItem(n) as HTMLInputElement;

  let filtroPosts = '';
  document.querySelectorAll<HTMLElement>('#filtro-posts button').forEach((b, _, todos) => b.addEventListener('click', () => {
    filtroPosts = b.dataset.f!;
    todos.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    listarPosts();
  }));
  async function carregarPosts() {
    const { data, error } = await db.from('posts').select('*').order('data', { ascending: false });
    if (error) return erro('carregar os artigos', error);
    posts = data;
    listarPosts();
  }
  function listarPosts() {
    const publicados = posts.filter((p) => p.publicado).length;
    $('#resumo-blog').textContent = `${plural(publicados, 'artigo publicado', 'artigos publicados')} e ${plural(posts.length - publicados, 'rascunho', 'rascunhos')}.`;
    const lista = posts.filter((p) => !filtroPosts || p.publicado === (filtroPosts === 'sim'));
    $('#lista-posts').replaceChildren(...(lista.length ? lista.map((p) => {
      const v = VISUAL[p.categoria] ?? { icone: 'educacao', tema: 'verde' };
      const b = el('button', { className: 'artigo' },
        el('span', { className: `arte ${v.tema}` }, p.imagem ? el('img', { src: p.imagem, alt: '', loading: 'lazy' }) : icone(v.icone),
          el('span', { className: `selo ${p.publicado ? '' : 'rascunho'}`, textContent: p.publicado ? 'Publicado' : 'Rascunho' })),
        el('span', { className: 'txt' }, el('small', { textContent: p.categoria }), el('strong', { textContent: p.titulo }), el('small', { textContent: p.data.split('-').reverse().join('/') })));
      b.addEventListener('click', () => abrirEditor(p));
      return b;
    }) : [el('p', { className: 'vazio', textContent: posts.length ? 'Nenhum artigo neste filtro.' : 'Nenhum artigo ainda. Escreva o primeiro.' })]));
  }
  const ESTILO = 'body{font:16px/1.75 Montserrat,system-ui,sans-serif;color:#263230;margin:1rem .4rem;overflow-wrap:anywhere}h1,h2,h3{font-family:"Cormorant Garamond",Georgia,serif;font-weight:600;color:#062d2a;line-height:1.15}h1{font-size:2.2rem}h2{font-size:1.8rem}blockquote{margin:1.5rem 0;padding-left:1.2rem;border-left:2px solid #958665;font-family:Georgia,serif;font-style:italic}img{max-width:100%}.r{color:#55605d}';
  let tempoPrevia = 0;
  function atualizarPrevia() {
    clearTimeout(tempoPrevia);
    tempoPrevia = window.setTimeout(() => {
      const cab = el('div', {}, el('h1', { textContent: campo('titulo').value || 'Título do artigo' }), el('p', { className: 'r', textContent: campo('descricao').value }));
      // iframe com sandbox: nada do que for colado aqui executa no painel
      $<HTMLIFrameElement>('#previa').srcdoc = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Montserrat:wght@400;600&display=swap"><style>${ESTILO}</style>${cab.innerHTML}${marked.parse(campo('conteudo').value, { async: false })}`;
    }, 250);
  }
  editor.addEventListener('input', atualizarPrevia);
  function mostrarCapa() {
    $('#capa').hidden = !capa;
    if (capa) $<HTMLImageElement>('#capa img').src = capa;
  }
  function abrirEditor(p: Post | null) {
    post = p;
    capa = p?.imagem ?? null;
    editor.reset();
    const hoje = new Date();
    const base = p ?? { titulo: '', descricao: '', conteudo: '', autor: 'Ronielder Pires', data: `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}` };
    for (const [k, v] of Object.entries(base)) if (['titulo', 'descricao', 'conteudo', 'autor', 'data', 'categoria'].includes(k)) campo(k).value = String(v);
    campo('publicado').checked = p?.publicado ?? false;
    $('#excluir-post').hidden = !p;
    mostrarCapa();
    $('#titulo-editor').textContent = p ? 'Editar artigo' : 'Novo artigo';
    atualizarPrevia();
    $('#posts').hidden = true;
    editor.hidden = false;
    campo('titulo').focus();
  }
  function fecharEditor() {
    editor.hidden = true;
    $('#posts').hidden = false;
  }
  $('#novo-post').addEventListener('click', () => abrirEditor(null));
  $('#cancelar').addEventListener('click', fecharEditor);
  $('#tirar-capa').addEventListener('click', () => { capa = null; mostrarCapa(); });
  editor.querySelectorAll<HTMLElement>('[data-md]').forEach((b) => b.addEventListener('click', () => {
    const t = campo('conteudo') as unknown as HTMLTextAreaElement;
    const [antes, depois] = b.dataset.md!.split('|');
    const { selectionStart: i, selectionEnd: f } = t;
    t.setRangeText(antes + t.value.slice(i, f) + depois, i, f);
    t.setSelectionRange(i + antes.length, f + antes.length);
    t.focus();
    atualizarPrevia();
  }));

  const criarSlug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'artigo';

  editor.addEventListener('submit', async (e) => {
    e.preventDefault();
    const botao = (e as SubmitEvent).submitter as HTMLButtonElement;
    botao.disabled = true;
    try {
      const arquivo = campo('arquivo').files?.[0];
      if (arquivo) {
        const caminho = `${Date.now()}.${arquivo.type.split('/')[1].replace('jpeg', 'jpg')}`;
        const { error } = await db.storage.from('blog').upload(caminho, arquivo);
        if (error) return erro('enviar a imagem', error);
        capa = db.storage.from('blog').getPublicUrl(caminho).data.publicUrl;
        campo('arquivo').value = '';
        mostrarCapa();
      }
      const dados = {
        titulo: campo('titulo').value.trim(), descricao: campo('descricao').value.trim(), conteudo: campo('conteudo').value,
        categoria: campo('categoria').value, autor: campo('autor').value.trim(), data: campo('data').value, publicado: campo('publicado').checked, imagem: capa,
      };
      // O endereço do artigo nasce do título e não muda depois, para não quebrar links já compartilhados.
      const { error } = post
        ? await db.from('posts').update(dados).eq('id', post.id).select('id').single()
        : await db.from('posts').insert({ ...dados, slug: criarSlug(dados.titulo) }).select('id').single();
      if (error) return error.code === '23505' ? avisar('Já existe um artigo com esse título. Mude o título para salvar.', true) : erro('salvar o artigo', error);
      const afetaSite = dados.publicado || post?.publicado;
      fecharEditor();
      carregarPosts();
      if (afetaSite) await publicarSite('Artigo salvo.');
      else avisar('Rascunho salvo.');
    } finally {
      botao.disabled = false;
    }
  });
  $('#excluir-post').addEventListener('click', async () => {
    if (!post || !confirm(`Excluir o artigo "${post.titulo}"? Não dá para desfazer.`)) return;
    const { error } = await db.from('posts').delete().eq('id', post.id).select('id').single();
    if (error) return erro('excluir o artigo', error);
    const estava = post.publicado;
    fecharEditor();
    carregarPosts();
    if (estava) await publicarSite('Artigo excluído.');
    else avisar('Artigo excluído.');
  });

  // ---------- Publicação ----------
  async function lerUrl() {
    const { data, error } = await db.from('config').select('url_publicacao').eq('id', 1).single();
    if (error) erro('ler os ajustes', error);
    return data?.url_publicacao as string | undefined;
  }
  async function publicarSite(antes = '') {
    if (import.meta.env.DEV) return avisar(`${antes} Abra ou recarregue o blog para ver.`.trim());
    const url = await lerUrl();
    if (url === undefined) return;
    if (!url) return avisar(`${antes} O site ainda não se atualiza sozinho: preencha o endereço de publicação em Ajustes.`.trim());
    try {
      await fetch(url, { method: 'POST', mode: 'no-cors' });
      avisar(`${antes} Pedido de atualização enviado; o site deve mudar em alguns minutos.`.trim());
    } catch {
      avisar(`${antes} Não foi possível pedir a atualização do site. Tente em Ajustes.`.trim(), true);
    }
  }
  const ajustes = $<HTMLFormElement>('#form-ajustes');
  const campoUrl = ajustes.elements.namedItem('url') as HTMLInputElement;
  async function carregarAjustes() {
    carregar2fa();
    campoUrl.value = (await lerUrl()) ?? '';
  }
  ajustes.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await db.from('config').update({ url_publicacao: campoUrl.value.trim() }).eq('id', 1).select('id').single();
    if (error) return error.code === '23514' ? avisar('Use o endereço do Deploy Hook, que começa com https://api.vercel.com/v1/integrations/deploy/', true) : erro('salvar os ajustes', error);
    avisar('Ajustes salvos.');
  });
  $('#publicar').addEventListener('click', () => publicarSite());

  // ---------- Verificação em duas etapas ----------
  const form2fa = $<HTMLFormElement>('#form-2fa');
  const acao2fa = $<HTMLButtonElement>('#acao-2fa');
  const codigo2fa = form2fa.elements.namedItem('codigo') as HTMLInputElement;
  let fatorAtivo = '';
  let fatorNovo = '';
  async function carregar2fa() {
    const { data, error } = await db.auth.mfa.listFactors();
    if (error) return erro('ler a verificação em duas etapas', error);
    fatorAtivo = data.totp[0]?.id ?? '';
    fatorNovo = '';
    $('#passos-2fa').hidden = true;
    codigo2fa.value = '';
    codigo2fa.required = false;
    $('#estado-2fa').textContent = fatorAtivo ? 'Ativa. A cada entrada, o painel pede o código do aplicativo.' : 'Desativada. Com ela, quem descobrir a sua senha ainda não consegue entrar.';
    acao2fa.textContent = fatorAtivo ? 'Desativar' : 'Ativar';
    acao2fa.disabled = false;
  }
  form2fa.addEventListener('submit', async (e) => {
    e.preventDefault();
    acao2fa.disabled = true;
    try {
      if (fatorAtivo) {
        if (!confirm('Desativar a verificação em duas etapas? O painel volta a ser protegido só pela senha.')) return;
        const { error } = await db.auth.mfa.unenroll({ factorId: fatorAtivo });
        if (error) return erro('desativar a verificação', error);
        await db.auth.refreshSession();
        await carregar2fa();
        return avisar('Verificação em duas etapas desativada.');
      }
      if (fatorNovo) {
        const { error } = await db.auth.mfa.challengeAndVerify({ factorId: fatorNovo, code: codigo2fa.value.trim() });
        if (error) { codigo2fa.value = ''; return avisar('Código incorreto ou vencido. Digite o que está aparecendo agora no aplicativo.', true); }
        await carregar2fa();
        return avisar('Verificação em duas etapas ativada.');
      }
      // Restos de uma ativação que não foi concluída
      const { data: atuais } = await db.auth.mfa.listFactors();
      for (const f of atuais?.all ?? []) if (f.status === 'unverified') await db.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp', issuer: 'Painel Fisconti' });
      if (error) return erro('ativar a verificação', error);
      fatorNovo = data.id;
      $<HTMLImageElement>('#qr-2fa').src = 'data:image/svg+xml;utf-8,' + encodeURIComponent(data.totp.qr_code.replace(/^data:[^,]*,/, ''));
      $('#chave-2fa').textContent = data.totp.secret;
      $('#passos-2fa').hidden = false;
      codigo2fa.required = true;
      acao2fa.textContent = 'Confirmar código';
      codigo2fa.focus();
    } finally {
      acao2fa.disabled = false;
    }
  });

  $<HTMLFormElement>('#form-senha').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const f = new FormData(form);
    if (f.get('nova') !== f.get('repete')) return avisar('As duas senhas estão diferentes.', true);
    const { error } = await db.auth.updateUser({ password: String(f.get('nova')) });
    if (error) return erro('alterar a senha', error);
    form.reset();
    avisar('Senha alterada. Use a nova no próximo acesso.');
  });
}
