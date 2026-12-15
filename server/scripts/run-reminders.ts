import "dotenv/config";

const apiUrl = process.env.RADAR_API_URL ?? "http://localhost:4000";
const cronSecret = process.env.CRON_SECRET;
if (!cronSecret) throw new Error("CRON_SECRET is required.");

const response = await fetch(`${apiUrl.replace(/\/$/, "")}/api/internal/run-reminders`, {
  method: "POST",
  headers: { "x-cron-secret": cronSecret }
});
const body = await response.text();
if (!response.ok) {
  throw new Error(`Reminder run failed (${response.status}): ${body}`);
}
console.log(body);
