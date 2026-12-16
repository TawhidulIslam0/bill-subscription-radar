import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { spawn, type ChildProcess } from "node:child_process";
import { prisma } from "../src/db.js";

const port = 4011;
const baseUrl = `http://localhost:${port}`;
let api: ChildProcess;
let userAId = "";
let userBId = "";

async function waitForApi() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Integration API did not start.");
}

async function request(path: string, options: RequestInit = {}, cookie?: string) {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (cookie) headers.set("cookie", cookie);
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const setCookie = response.headers.get("set-cookie");
  const sessionCookie = setCookie?.split(";")[0];
  const body = response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : await response.text();
  return { response, body, sessionCookie };
}

before(async () => {
  api = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"]
  });
  await waitForApi();
});

after(async () => {
  if (userAId) await prisma.user.deleteMany({ where: { id: userAId } }).catch(() => {});
  if (userBId) await prisma.user.deleteMany({ where: { id: userBId } }).catch(() => {});
  await prisma.$disconnect();
  api?.kill();
});

test("register, login, subscriptions, payments, and user isolation", async () => {
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const emailA = `radar-a-${suffix}@example.com`;
  const emailB = `radar-b-${suffix}@example.com`;
  const password = "TestPassword123!";

  const invalidCurrencyRegistration = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: emailA, password, defaultCurrency: "1$!" })
  });
  assert.equal(invalidCurrencyRegistration.response.status, 400);

  const registeredA = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: emailA, password })
  });
  assert.equal(registeredA.response.status, 201);
  assert.ok(registeredA.sessionCookie);
  userAId = registeredA.body.user.id;

  const loggedOut = await request("/api/auth/logout", { method: "POST" }, registeredA.sessionCookie);
  assert.equal(loggedOut.response.status, 200);

  const loginA = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: emailA, password })
  });
  assert.equal(loginA.response.status, 200);
  assert.ok(loginA.sessionCookie);
  const cookieA = loginA.sessionCookie!;
  const wrongOrigin = await request("/api/auth/me", {
    headers: { origin: "https://attacker.example" }
  }, cookieA);
  assert.equal(wrongOrigin.response.status, 403);

  const me = await request("/api/auth/me", {}, cookieA);
  assert.equal(me.response.status, 200);
  assert.equal(me.body.user.email, emailA);

  const cronUnauthorized = await request("/api/internal/run-reminders", { method: "POST" });
  assert.equal(cronUnauthorized.response.status, 401);
  const cronAuthorized = await request("/api/internal/run-reminders", {
    method: "POST",
    headers: { "x-cron-secret": process.env.CRON_SECRET ?? "" }
  });
  assert.equal(cronAuthorized.response.status, 200);
  assert.equal(cronAuthorized.body.ok, true);

  const unauthenticated = await request("/api/subscriptions");
  assert.equal(unauthenticated.response.status, 401);

  const missingRoute = await request("/api/this-route-does-not-exist");
  assert.equal(missingRoute.response.status, 404);
  assert.equal(missingRoute.body.error, "Route not found.");

  const created = await request("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      name: "Integration Stream",
      category: "Entertainment",
      amountCents: 1299,
      currency: "USD",
      billingCycle: "monthly",
      nextRenewalDate: "2026-12-20",
      remindDaysBefore: 3,
      isTrial: false,
      trialEndsAt: null,
      notes: "Created by integration test",
      cancellationUrl: "https://example.com/cancel"
    })
  }, cookieA);
  assert.equal(created.response.status, 201);
  const subscriptionId = created.body.subscription.id;

  const invalidCurrencySubscription = await request("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      name: "Invalid Currency",
      amountCents: 500,
      currency: "1$!",
      billingCycle: "monthly",
      nextRenewalDate: "2026-12-20",
      remindDaysBefore: 3
    })
  }, cookieA);
  assert.equal(invalidCurrencySubscription.response.status, 400);

  const trialWithoutEnd = await request("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      name: "Trial Without End",
      amountCents: 0,
      currency: "USD",
      billingCycle: "monthly",
      nextRenewalDate: "2026-12-20",
      remindDaysBefore: 3,
      isTrial: true
    })
  }, cookieA);
  assert.equal(trialWithoutEnd.response.status, 400);
  assert.equal(trialWithoutEnd.body.error, "Trial end date is required for trials.");

  const trialWithMismatchedDates = await request("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      name: "Trial With Mismatched Dates",
      amountCents: 0,
      currency: "USD",
      billingCycle: "monthly",
      nextRenewalDate: "2026-12-20",
      trialEndsAt: "2026-12-21",
      remindDaysBefore: 3,
      isTrial: true
    })
  }, cookieA);
  assert.equal(trialWithMismatchedDates.response.status, 400);

  const trialUpdateWithoutEnd = await request(`/api/subscriptions/${subscriptionId}`, {
    method: "PATCH",
    body: JSON.stringify({ isTrial: true })
  }, cookieA);
  assert.equal(trialUpdateWithoutEnd.response.status, 400);
  assert.equal(trialUpdateWithoutEnd.body.error, "Trial end date is required for trials.");

  const trialUpdateWithMismatchedDates = await request(`/api/subscriptions/${subscriptionId}`, {
    method: "PATCH",
    body: JSON.stringify({
      isTrial: true,
      trialEndsAt: "2026-12-20",
      nextRenewalDate: "2026-12-21"
    })
  }, cookieA);
  assert.equal(trialUpdateWithMismatchedDates.response.status, 400);

  const edited = await request(`/api/subscriptions/${subscriptionId}`, {
    method: "PATCH",
    body: JSON.stringify({ name: "Integration Stream Plus", amountCents: 1499 })
  }, cookieA);
  assert.equal(edited.response.status, 200);
  assert.equal(edited.body.subscription.name, "Integration Stream Plus");
  assert.equal(edited.body.subscription.amountCents, 1499);

  for (const status of ["paused", "active", "canceled", "active"]) {
    const transitioned = await request(`/api/subscriptions/${subscriptionId}`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    }, cookieA);
    assert.equal(transitioned.response.status, 200);
    assert.equal(transitioned.body.subscription.status, status);
  }

  const trial = await request("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      name: "Integration Trial",
      category: "Software",
      amountCents: 2000,
      currency: "USD",
      billingCycle: "monthly",
      nextRenewalDate: "2026-12-22",
      trialEndsAt: "2026-12-22",
      remindDaysBefore: 2,
      isTrial: true,
      status: "active"
    })
  }, cookieA);
  assert.equal(trial.response.status, 201);
  assert.equal(trial.body.subscription.isTrial, true);
  assert.equal(trial.body.subscription.trialEndsAt.slice(0, 10), "2026-12-22");

  const renewed = await request(`/api/subscriptions/${subscriptionId}/renew`, {
    method: "POST",
    body: JSON.stringify({ paidAmountCents: 1299, paidOn: "2026-12-15", note: "Integration payment" })
  }, cookieA);
  assert.equal(renewed.response.status, 200);
  assert.ok(renewed.body.payment);

  const invalidRenewalDate = await request(`/api/subscriptions/${subscriptionId}/renew`, {
    method: "POST",
    body: JSON.stringify({ paidOn: "2026-02-31" })
  }, cookieA);
  assert.equal(invalidRenewalDate.response.status, 400);

  const excessiveRenewalAmount = await request(`/api/subscriptions/${subscriptionId}/renew`, {
    method: "POST",
    body: JSON.stringify({ paidAmountCents: 100_000_001 })
  }, cookieA);
  assert.equal(excessiveRenewalAmount.response.status, 400);

  const paymentId = renewed.body.payment.id;
  const paymentHistory = await request("/api/subscriptions/payments", {}, cookieA);
  assert.equal(paymentHistory.response.status, 200);
  assert.equal(paymentHistory.body.payments.length, 1);
  assert.equal(paymentHistory.body.payments[0].id, paymentId);

  const failedPayment = await request(`/api/subscriptions/payments/${paymentId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "failed", note: "Updated integration failure" })
  }, cookieA);
  assert.equal(failedPayment.response.status, 200);
  assert.equal(failedPayment.body.payment.status, "failed");

  const subscriptionAfterFailure = await request("/api/subscriptions", {}, cookieA);
  assert.equal(subscriptionAfterFailure.response.status, 200);
  const streamAfterFailure = subscriptionAfterFailure.body.subscriptions.find((item: any) => item.id === subscriptionId);
  assert.equal(streamAfterFailure.nextRenewalDate.slice(0, 10), "2026-12-20");
  assert.ok(streamAfterFailure.priceIncrease);
  assert.equal(streamAfterFailure.priceIncrease.currentMonthlyCents, 1499);
  assert.equal(streamAfterFailure.priceIncrease.previousMonthlyCents, 1299);

  const paidAgain = await request(`/api/subscriptions/payments/${paymentId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "paid" })
  }, cookieA);
  assert.equal(paidAgain.response.status, 200);
  assert.equal(paidAgain.body.payment.status, "paid");

  const overdueUpdate = await request(`/api/subscriptions/${subscriptionId}`, {
    method: "PATCH",
    body: JSON.stringify({ nextRenewalDate: "2026-12-10" })
  }, cookieA);
  assert.equal(overdueUpdate.response.status, 200);

  const paymentExport = await request("/api/subscriptions/payments/export.csv", {}, cookieA);
  assert.equal(paymentExport.response.status, 200);
  assert.match(paymentExport.body, /subscription,amount,currency/);

  const dashboard = await request("/api/dashboard/summary", {}, cookieA);
  assert.equal(dashboard.response.status, 200);
  assert.equal(dashboard.body.statusCounts.active, 2);
  assert.equal(dashboard.body.statusCounts.trials, 1);
  assert.equal(dashboard.body.byCurrency.USD.monthlyCents, 3499);
  assert.equal(dashboard.body.byCurrency.USD.annualCents, 41988);
  assert.equal(dashboard.body.overdue.length, 1);
  assert.equal(dashboard.body.paymentHistory.length, 1);
  assert.ok(Array.isArray(dashboard.body.monthlySpendTrend.USD));

  const csvPreview = await request("/api/subscriptions/import/preview", {
    method: "POST",
    body: JSON.stringify({
      csvText: "name,amount,currency,billing_cycle,next_renewal_date,category\nCSV Integration,12.34,USD,monthly,2027-02-01,software"
    })
  }, cookieA);
  assert.equal(csvPreview.response.status, 200);
  assert.equal(csvPreview.body.validCount, 1);
  assert.equal(csvPreview.body.invalidCount, 0);

  const invalidCurrencyCsv = await request("/api/subscriptions/import/preview", {
    method: "POST",
    body: JSON.stringify({
      csvText: "name,amount,currency,billing_cycle,next_renewal_date\nBad currency,1,1$!,monthly,2027-02-01"
    })
  }, cookieA);
  assert.equal(invalidCurrencyCsv.response.status, 200);
  assert.equal(invalidCurrencyCsv.body.invalidCount, 1);

  const csvImport = await request("/api/subscriptions/import", {
    method: "POST",
    body: JSON.stringify({
      csvText: "name,amount,currency,billing_cycle,next_renewal_date,category\nCSV Integration,12.34,USD,monthly,2027-02-01,software"
    })
  }, cookieA);
  assert.equal(csvImport.response.status, 201);
  assert.equal(csvImport.body.importedCount, 1);

  const subscriptionExport = await request("/api/subscriptions/export.csv", {}, cookieA);
  assert.equal(subscriptionExport.response.status, 200);
  assert.match(subscriptionExport.body, /name,amount,currency/);

  const accountExport = await request("/api/export", {}, cookieA);
  assert.equal(accountExport.response.status, 200);
  assert.equal(accountExport.body.schemaVersion, 1);
  assert.equal(accountExport.body.user.email, emailA);

  const expiredTrial = await request("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      name: "Expired Integration Trial",
      category: "Software",
      amountCents: 3000,
      currency: "USD",
      billingCycle: "monthly",
      nextRenewalDate: "2026-12-14",
      trialEndsAt: "2026-12-14",
      remindDaysBefore: 2,
      isTrial: true,
      status: "active"
    })
  }, cookieA);
  assert.equal(expiredTrial.response.status, 201);

  const reminderDate = new Date();
  reminderDate.setUTCHours(0, 0, 0, 0);
  reminderDate.setUTCDate(reminderDate.getUTCDate() + 2);
  const missedReminderWindow = await request("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      name: "Reminder after a missed scheduler run",
      category: "Software",
      amountCents: 500,
      currency: "USD",
      billingCycle: "monthly",
      nextRenewalDate: reminderDate.toISOString().slice(0, 10),
      remindDaysBefore: 3,
      status: "active"
    })
  }, cookieA);
  assert.equal(missedReminderWindow.response.status, 201);

  const reminderRun = await request("/api/internal/run-reminders", {
    method: "POST",
    headers: { "x-cron-secret": process.env.CRON_SECRET ?? "" }
  });
  assert.equal(reminderRun.response.status, 200);
  assert.equal(reminderRun.body.ok, true);
  assert.equal(reminderRun.body.trialsConverted >= 1, true);

  const reminderNotifications = await request("/api/notifications", {}, cookieA);
  assert.equal(reminderNotifications.response.status, 200);
  assert.equal(reminderNotifications.body.notifications.some((item: any) => item.title === "Free trial ended"), true);
  assert.equal(reminderNotifications.body.notifications.some((item: any) => item.message.includes("Reminder after a missed scheduler run")), true);

  const deletedPayment = await request(`/api/subscriptions/payments/${paymentId}`, {
    method: "DELETE"
  }, cookieA);
  assert.equal(deletedPayment.response.status, 200);

  const listed = await request("/api/subscriptions", {}, cookieA);
  assert.equal(listed.response.status, 200);
  assert.equal(listed.body.subscriptions.length, 5);
  assert.ok(listed.body.subscriptions.some((item: any) => item.name === "Integration Stream Plus"));
  assert.ok(listed.body.subscriptions.some((item: any) => item.name === "Reminder after a missed scheduler run"));

  const noBodySubscription = await request("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      name: "No-body renewal",
      amountCents: 500,
      currency: "USD",
      billingCycle: "monthly",
      nextRenewalDate: "2027-01-20",
      remindDaysBefore: 3
    })
  }, cookieA);
  assert.equal(noBodySubscription.response.status, 201);
  const noBodyRenewal = await request(`/api/subscriptions/${noBodySubscription.body.subscription.id}/renew`, {
    method: "POST"
  }, cookieA);
  assert.equal(noBodyRenewal.response.status, 200);

  const bulkPaused = await request("/api/subscriptions/bulk", {
    method: "POST",
    body: JSON.stringify({ ids: [subscriptionId, trial.body.subscription.id], action: "pause" })
  }, cookieA);
  assert.equal(bulkPaused.response.status, 200);
  assert.equal(bulkPaused.body.updatedCount, 2);

  const registerB = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: emailB, password })
  });
  assert.equal(registerB.response.status, 201);
  assert.ok(registerB.sessionCookie);
  userBId = registerB.body.user.id;
  const cookieB = registerB.sessionCookie!;

  const crossUserPayment = await request(`/api/subscriptions/payments/${paymentId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "failed" })
  }, cookieB);
  assert.equal(crossUserPayment.response.status, 404);

  const crossUser = await request(`/api/subscriptions/${subscriptionId}`, {
    method: "PATCH",
    body: JSON.stringify({ name: "Unauthorized rename" })
  }, cookieB);
  assert.equal(crossUser.response.status, 404);

  const userBSubscriptions = await request("/api/subscriptions", {}, cookieB);
  assert.equal(userBSubscriptions.response.status, 200);
  assert.equal(userBSubscriptions.body.subscriptions.length, 0);

  const deleted = await request(`/api/subscriptions/${subscriptionId}`, { method: "DELETE" }, cookieA);
  assert.equal(deleted.response.status, 200);

  const logoutA = await request("/api/auth/logout", { method: "POST" }, cookieA);
  assert.equal(logoutA.response.status, 200);
  const revokedSession = await request("/api/auth/me", {}, cookieA);
  assert.equal(revokedSession.response.status, 401);
});
