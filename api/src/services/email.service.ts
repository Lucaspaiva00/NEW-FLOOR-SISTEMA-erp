import {ContaEmailUsuario,transporteUsuario} from "./emailUsuario.service";
import nodemailer from "nodemailer";
import {
  templateEmailRecuperacaoSenha,
  textoEmailRecuperacaoSenha,
} from "../templates/emailLayout";

const CCO_ATENDIMENTO_PADRAO = "atendimento@newfloorpisos.com.br";

interface SendEmailOptions {
  to: string;
  subject: string;
  copiarAtendimento?: boolean;
  contaUsuario?: ContaEmailUsuario;
  html?: string;
  text?: string;
  attachments?: nodemailer.SendMailOptions["attachments"];
}

function ccoAtendimento(destinatario: string): string | undefined {
  const email = destinatario.trim().toLowerCase();

  if (email === CCO_ATENDIMENTO_PADRAO) {
    return undefined;
  }

  return (
    process.env.EMAIL_CCO_ATENDIMENTO?.trim() || CCO_ATENDIMENTO_PADRAO
  );
}

function isErroFilaSmtp(error: unknown) {
  const err = error as {
    code?: string;
    responseCode?: number;
    response?: string;
  };

  return (
    err?.code === "EMESSAGE" ||
    err?.responseCode === 451 ||
    String(err?.response || "").includes("queue file write error")
  );
}

function usarSomenteTexto() {
  return process.env.EMAIL_SOMENTE_TEXTO === "true";
}

function normalizarAssunto(subject: string) {
  return subject
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "");
}

function remetente() {
  return process.env.EMAIL_FROM?.trim() || process.env.SMTP_USER!.trim();
}

function portasSmtp() {
  return [465, 587];
}

function criarTransporter(port: number): nodemailer.Transporter {
  const secure = port === 465;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "email-ssl.com.br",
    port,
    secure,
    requireTLS: !secure,
    pool: false,
    auth: {
      user: process.env.SMTP_USER?.trim(),
      pass: process.env.SMTP_PASS,
    },
  } as nodemailer.TransportOptions);
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
  attachments,
  copiarAtendimento = true,
  contaUsuario,
}: SendEmailOptions): Promise<void> {
  if (!contaUsuario && !process.env.SMTP_USER?.trim()) {
    throw new Error("SMTP_USER não configurado no .env");
  }

  const from = contaUsuario ? { name: contaUsuario.nome, address: contaUsuario.email } : remetente();
  const assunto = normalizarAssunto(subject);
  const somenteTexto = usarSomenteTexto();

  const copiaUsuario = contaUsuario?.copiaOculta;
  const bcc = contaUsuario
    ? copiaUsuario && !to.split(",").some(email => email.trim().toLowerCase() === copiaUsuario) ? copiaUsuario : undefined
    : copiarAtendimento ? ccoAtendimento(to) : undefined;
  const base = {
    from,
    ...(contaUsuario ? {replyTo:{name:contaUsuario.nome,address:contaUsuario.email}} : {}),
    to,
    subject: assunto,
    attachments,
    ...(bcc ? { bcc } : {}),
  };
  const mensagens: nodemailer.SendMailOptions[] = [];

  if (html && !somenteTexto) {
    mensagens.push({ ...base, html });
  }

  if (text) {
    mensagens.push({ ...base, text, encoding: "7bit" });
  }

  if (!mensagens.length) {
    throw new Error("E-mail sem conteúdo");
  }

  let ultimoErro: unknown;

  for (const porta of (contaUsuario ? [contaUsuario.port] : portasSmtp())) {
    const transporter = contaUsuario ? transporteUsuario(contaUsuario) : criarTransporter(porta);

    for (const mail of mensagens) {
      try {
        await transporter.sendMail(mail);
        return;
      } catch (error) {
        ultimoErro = error;

        if (!isErroFilaSmtp(error)) {
          throw error;
        }

        console.warn(
          `Falha SMTP (porta ${porta}), tentando alternativa:`,
          error
        );
      }
    }
  }

  throw ultimoErro;
}

export async function enviarCodigoRecuperacaoSenha(
  email: string,
  codigo: string
): Promise<void> {
  await sendEmail({
    to: email,
    subject: "Recuperacao de senha - NEW FLOOR",
    text: textoEmailRecuperacaoSenha(codigo),
    html: templateEmailRecuperacaoSenha(codigo),
  });
}
