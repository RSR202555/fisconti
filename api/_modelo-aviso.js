// Visual do aviso por e-mail. O "_" no nome impede a Vercel de publicar este arquivo como endereço.
// E-mail não lê o CSS do site: as cores de src/styles/global.css são repetidas aqui, em tabelas com estilo embutido.
const SITE = 'https://www.fisconti.com.br';
const COR = { verde: '#062d2a', dourado: '#958665', areia: '#ded7cd', areia2: '#ece7e0', texto: '#1d2624', suave: '#55605d' };
const SANS = "Montserrat,'Segoe UI',Helvetica,Arial,sans-serif";
const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
const EMPRESA = { mei: 'MEI', cnpj: 'Tem CNPJ', sem: 'Ainda não abriu' };

// Tudo o que o visitante digitou passa por aqui antes de entrar no HTML.
const seguro = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function formatarWhatsapp(numero) {
  const local = numero.length > 11 && numero.startsWith('55') ? numero.slice(2) : numero;
  return local.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
}

export function montarAviso(contato) {
  const mensagemDoSite = contato.oferta === 'contato';
  const origem = mensagemDoSite ? 'Mensagem do site' : 'Diagnóstico gratuito';
  const chamada = mensagemDoSite ? 'enviou uma mensagem pelo site.' : 'pediu o diagnóstico gratuito.';
  const linkWhatsapp = `https://wa.me/${contato.whatsapp.length <= 11 ? '55' : ''}${contato.whatsapp}`;
  const campos = [
    ['WhatsApp', formatarWhatsapp(contato.whatsapp)],
    ['E-mail', contato.email],
    ['Empresa', contato.perfil || EMPRESA[contato.empresa]],
    ['CNPJ', contato.cnpj?.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5')],
  ].filter(([, valor]) => valor);

  const text = [
    `${contato.nome} ${chamada}\n`,
    ...campos.map(([rotulo, valor]) => `${rotulo}: ${valor}`),
    contato.mensagem && `\nMensagem:\n${contato.mensagem}`,
    `\nChamar no WhatsApp: ${linkWhatsapp}`,
    `Ver no painel: ${SITE}/painel`,
  ].filter(Boolean).join('\n');

  const linhas = campos.map(([rotulo, valor]) => `
            <tr>
              <td width="96" valign="top" style="padding:12px 12px 12px 0;border-bottom:1px solid ${COR.areia2};font:400 13px/20px ${SANS};color:${COR.suave};">${rotulo}</td>
              <td valign="top" style="padding:12px 0;border-bottom:1px solid ${COR.areia2};font:600 15px/20px ${SANS};color:${COR.texto};word-break:break-word;">${seguro(valor)}</td>
            </tr>`).join('');

  const mensagem = contato.mensagem ? `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
            <tr><td style="padding:18px 20px;background:${COR.areia2};font:400 15px/24px ${SANS};color:${COR.texto};word-break:break-word;">
              <span style="font-size:13px;color:${COR.suave};">Mensagem</span><br>${seguro(contato.mensagem).replace(/\r?\n/g, '<br>')}
            </td></tr>
          </table>` : '';

  const botao = (link, rotulo, fundo, cor) =>
    `<a href="${seguro(link)}" style="display:inline-block;margin:0 8px 10px 0;padding:13px 22px;border:1px solid ${COR.verde};border-radius:4px;background:${fundo};font:600 14px/18px ${SANS};color:${cor};text-decoration:none;">${rotulo}</a>`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${origem}</title>
</head>
<body style="margin:0;padding:0;background:${COR.areia2};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${COR.areia2}" style="background:${COR.areia2};">
  <tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td bgcolor="${COR.verde}" style="padding:30px 32px;background:${COR.verde};border-bottom:3px solid ${COR.dourado};">
        <img src="${SITE}/brand/email-logo.png" width="230" height="44" alt="FISCONTI Soluções Contábeis" style="display:block;border:0;font:400 20px/44px ${SERIF};color:${COR.areia};">
      </td></tr>
      <tr><td bgcolor="#ffffff" style="padding:34px 32px 26px;background:#ffffff;">
          <h1 style="margin:0;font:500 32px/36px ${SERIF};color:${COR.verde};word-break:break-word;">${seguro(contato.nome)}</h1>
          <p style="margin:6px 0 20px;font:400 15px/24px ${SANS};color:${COR.suave};">${chamada}</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${COR.areia2};">${linhas}
          </table>${mensagem}
          <div style="margin-top:28px;">
            ${botao(linkWhatsapp, 'Chamar no WhatsApp', COR.verde, '#ffffff')}${contato.email ? botao(`mailto:${encodeURIComponent(contato.email)}`, 'Responder por e-mail', '#ffffff', COR.verde) : ''}
          </div>
      </td></tr>
      <tr><td style="padding:20px 32px;font:400 13px/20px ${SANS};color:${COR.suave};">
        Este contato também está salvo no <a href="${SITE}/painel" style="color:${COR.verde};">painel do site</a>.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  return { subject: `${origem}: ${contato.nome}`, text, html };
}
