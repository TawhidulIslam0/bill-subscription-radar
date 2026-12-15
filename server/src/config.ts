import "dotenv/config";

const required = ["DATABASE_URL", "JWT_SECRET", "CRON_SECRET"] as const;
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}
if ((process.env.JWT_SECRET ?? "").length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters.");
}
if ((process.env.CRON_SECRET ?? "").length < 32) {
  throw new Error("CRON_SECRET must be at least 32 characters.");
}

const port = Number(process.env.PORT ?? 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const clientOrigin = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
try {
  const origin = new URL(clientOrigin);
  if (!["http:", "https:"].includes(origin.protocol) || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error();
  }
} catch {
  throw new Error("CLIENT_ORIGIN must be a valid HTTP(S) origin.");
}

const smtpPort = Number(process.env.SMTP_PORT ?? 587);
if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
  throw new Error("SMTP_PORT must be an integer between 1 and 65535.");
}
const smtpValues = [process.env.SMTP_HOST, process.env.SMTP_USER, process.env.SMTP_PASS].filter(Boolean);
if (smtpValues.length > 0 && smtpValues.length !== 3) {
  throw new Error("SMTP_HOST, SMTP_USER, and SMTP_PASS must be configured together.");
}

export const config = {
  port,
  clientOrigin,
  jwtSecret: process.env.JWT_SECRET!,
  cookieSecure: process.env.COOKIE_SECURE === "true",
  cronSecret: process.env.CRON_SECRET!,
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort,
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpFrom: process.env.SMTP_FROM ?? "Bill & Subscription Radar <alerts@example.com>",
  nodeEnv: process.env.NODE_ENV ?? "development"
};
