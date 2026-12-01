// Email with nodemailer. Uses your SMTP settings from .env (Gmail app password, Brevo, Mailtrap…).
// Without SMTP settings it uses a free Ethereal test inbox: mails are not delivered, but each one gets a
// preview link that is shown in the app's notifications.
import nodemailer from 'nodemailer';
import { config } from '../config.js';

let transporter = null, mode = 'none';
async function getTransport() {
  if (transporter) return transporter;
  if (config.smtp.host) {
    transporter = nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined });
    mode = 'smtp';
  } else if (!config.offline) {
    try {
      const acc = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({ host: acc.smtp.host, port: acc.smtp.port, secure: acc.smtp.secure, auth: { user: acc.user, pass: acc.pass } });
      mode = 'ethereal';
    } catch { transporter = nodemailer.createTransport({ jsonTransport: true }); mode = 'json'; }
  } else { transporter = nodemailer.createTransport({ jsonTransport: true }); mode = 'json'; }
  return transporter;
}
export const mailMode = () => mode;

const shell = (title, body, cta) => `<!doctype html><html><body style="margin:0;background:#F3F7F9;font-family:Segoe UI,Arial,sans-serif;color:#14232C">
<div style="max-width:560px;margin:0 auto;padding:24px">
 <div style="background:linear-gradient(135deg,#0B2230,#12707A);border-radius:18px 18px 0 0;padding:22px 26px;color:#fff">
  <div style="font-size:20px;font-weight:800">☂️ monsoon<span style="color:#F2A541">-</span>wallet</div>
  <div style="font-size:13px;opacity:.8;margin-top:2px">Saving for a rainy day, literally.</div></div>
 <div style="background:#fff;border-radius:0 0 18px 18px;padding:26px;border:1px solid #E3ECEF;border-top:none">
  <div style="font-size:21px;font-weight:800;margin-bottom:10px">${title}</div>
  <div style="font-size:15px;line-height:1.6;color:#3D5560">${body}</div>
  ${cta ? `<a href="${cta.url}" style="display:inline-block;margin-top:20px;background:#12707A;color:#fff;text-decoration:none;padding:12px 22px;border-radius:12px;font-weight:700">${cta.label}</a>` : ''}
 </div>
 <div style="font-size:12px;color:#8A9AA2;text-align:center;margin-top:14px">You get these because email alerts are on in your profile. Team Quantum Leapers · The Big Hack 2.0</div>
</div></body></html>`;

export async function sendMail(to, title, bodyHtml, cta) {
  const t = await getTransport();
  const info = await t.sendMail({ from: config.smtp.from, to, subject: `${title} · monsoon-wallet`, html: shell(title, bodyHtml, cta),
    text: bodyHtml.replace(/<[^>]+>/g, '') });
  return { mode, id: info.messageId, preview: mode === 'ethereal' ? nodemailer.getTestMessageUrl(info) || null : null };
}
