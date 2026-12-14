import nodemailer from "nodemailer";
import { config } from "../config.js";

export async function sendEmail(to: string, subject: string, text: string) {
  if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
    throw new Error("SMTP is not configured.");
  }
  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: { user: config.smtpUser, pass: config.smtpPass }
  });
  await transporter.sendMail({
    from: config.smtpFrom,
    to,
    subject,
    text
  });
}
