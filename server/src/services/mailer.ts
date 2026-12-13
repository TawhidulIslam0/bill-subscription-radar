import nodemailer from "nodemailer";
import { config } from "../config.js";

export async function sendRenewalEmail(to: string, name: string, renewalDate: Date, amountCents: number, currency: string) {
  if (!config.smtpHost || !config.smtpUser || !config.smtpPass) return false;
  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: { user: config.smtpUser, pass: config.smtpPass }
  });
  await transporter.sendMail({
    from: config.smtpFrom,
    to,
    subject: `Upcoming renewal: ${name}`,
    text: `${name} is scheduled to renew on ${renewalDate.toISOString().slice(0, 10)}. Expected amount: ${(amountCents / 100).toFixed(2)} ${currency}. Open Bill & Subscription Radar to review it.`
  });
  return true;
}
