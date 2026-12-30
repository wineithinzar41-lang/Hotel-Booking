import nodemailer from 'nodemailer';
import { env } from '../config/env';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

const transporter =
  env.mailerEnabled
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      })
    : null;

/**
 * Mail adapter. When SMTP credentials are not configured (development / test),
 * messages are logged instead of sent. In production configure SMTP_* variables.
 */
export async function sendMail(message: MailMessage): Promise<{ delivered: boolean }> {
  if (!transporter) {
    console.info(`[mailer:console] To: ${message.to} | Subject: ${message.subject}\n${message.text}`);
    return { delivered: false };
  }
  await transporter.sendMail({
    from: env.MAIL_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
  return { delivered: true };
}
