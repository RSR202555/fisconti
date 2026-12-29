// Chamada pelo banco (supabase/06-aviso-por-email.sql) sempre que um contato novo é gravado.
// Manda o aviso da caixa da Hostinger para ela mesma. Se falhar, o contato continua salvo no /painel.
import { createHash, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';
import { montarAviso } from './_modelo-aviso.js';

const resumo = (valor) => createHash('sha256').update(valor).digest();

export async function POST(request) {
  const responder = (status) => Response.json({ ok: status === 200 }, { status, headers: { 'Cache-Control': 'no-store' } });
  const { SMTP_USUARIO: usuario, SMTP_SENHA: senha, AVISO_SEGREDO: segredo } = process.env;
  if (!usuario || !senha || !segredo) {
    console.error('Faltam SMTP_USUARIO, SMTP_SENHA ou AVISO_SEGREDO na Vercel.');
    return responder(500);
  }
  // Sem o segredo, qualquer pessoa poderia usar este endereço para encher a caixa de e-mail.
  if (!timingSafeEqual(resumo(request.headers.get('x-aviso-segredo') ?? ''), resumo(segredo))) return responder(401);

  const contato = await request.json().catch(() => null);
  if (!contato?.nome || !contato?.whatsapp) return responder(400);

  try {
    await nodemailer
      .createTransport({
        host: 'smtp.hostinger.com',
        port: 465,
        secure: true,
        auth: { user: usuario, pass: senha },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 8000,
      })
      .sendMail({
        from: { name: 'Site Fisconti', address: usuario },
        to: usuario,
        // "Responder" no e-mail já escreve para o cliente.
        replyTo: contato.email ? { name: contato.nome, address: contato.email } : undefined,
        ...montarAviso(contato),
      });
    return responder(200);
  } catch (e) {
    console.error('Aviso não enviado:', e.code ?? '', e.message);
    return responder(500);
  }
}
