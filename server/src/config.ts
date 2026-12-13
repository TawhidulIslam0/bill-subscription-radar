import "dotenv/config";

const required = ["DATABASE_URL", "JWT_SECRET", "CRON_SECRET"] as const;
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}
if ((process.env.JWT_SECRET ?? "").length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters.");
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
  jwtSecret: process.env.JWT_SECRET!,
  cookieSecure: process.env.COOKIE_SECURE === "true",
  cronSecret: process.env.CRON_SECRET!,
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpFrom: process.env.SMTP_FROM ?? "Bill & Subscription Radar <alerts@example.com>",
  nodeEnv: process.env.NODE_ENV ?? "development"
};
