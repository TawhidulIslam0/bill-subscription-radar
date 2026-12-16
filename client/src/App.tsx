import { useEffect, useMemo, useState } from "react";
import { Activity, Bell, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, Clock3, CreditCard, FileUp, LayoutDashboard, LogOut, Plus, Search, Settings2, ShieldCheck, Sparkles, Trash2, X } from "lucide-react";
import { api, ApiError, type ImportPreview } from "./api";
import type { Subscription, User, Cycle, Status, Payment, Notification, UserTemplate } from "./types";

const templates = [
  { name: "Netflix", category: "streaming", cycle: "monthly", amount: 15.49, currency: "USD" },
  { name: "Spotify", category: "music", cycle: "monthly", amount: 11.99, currency: "USD" },
  { name: "iCloud", category: "cloud", cycle: "monthly", amount: 2.99, currency: "USD" },
  { name: "Prime", category: "shopping", cycle: "annual", amount: 139, currency: "USD" },
  { name: "ChatGPT", category: "software", cycle: "monthly", amount: 20, currency: "USD" },
  { name: "Gym membership", category: "fitness", cycle: "monthly", amount: 45, currency: "USD" },
  { name: "YouTube Premium", category: "streaming", cycle: "monthly", amount: 13.99, currency: "USD" },
  { name: "Disney+", category: "streaming", cycle: "monthly", amount: 15.99, currency: "USD" },
  { name: "Dropbox", category: "cloud", cycle: "monthly", amount: 11.99, currency: "USD" },
  { name: "Adobe Creative Cloud", category: "software", cycle: "monthly", amount: 59.99, currency: "USD" },
  { name: "Microsoft 365", category: "software", cycle: "annual", amount: 99.99, currency: "USD" },
  { name: "Google One", category: "cloud", cycle: "monthly", amount: 9.99, currency: "USD" }
] as const;

const today = (timeZone = "UTC") => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date()).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const addDays = (n: number, timeZone = "UTC") => {
  const date = new Date(`${today(timeZone)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
};
const daysLeft = (date: string, timeZone = "UTC") =>
  Math.round((Date.parse(`${date.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today(timeZone)}T00:00:00Z`)) / 86400000);
const money = (cents: number, currency: string) => new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);
const monthly = (s: Subscription) => Math.round(s.amountCents * (s.billingCycle === "weekly" ? 52 / 12 : s.billingCycle === "quarterly" ? 1 / 3 : s.billingCycle === "annual" ? 1 / 12 : 1));

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<Subscription[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [userTemplates, setUserTemplates] = useState<UserTemplate[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register" | "forgot" | "reset">(() => new URLSearchParams(window.location.search).has("reset") ? "reset" : "login");
  const [authToken, setAuthToken] = useState(() => new URLSearchParams(window.location.search).get("reset") ?? "");
  const [authMessage, setAuthMessage] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateAmount, setTemplateAmount] = useState("");
  const [activeTab, setActiveTab] = useState("Overview");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [cycleFilter, setCycleFilter] = useState<Cycle | "all">("all");
  const [renewalFilter, setRenewalFilter] = useState<"all" | "overdue" | "7" | "14" | "30">("all");
  const [sortBy, setSortBy] = useState<"renewal" | "name" | "amount" | "category">("renewal");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<"pause" | "resume" | "cancel" | "delete">("pause");
  const [reminderWindow, setReminderWindow] = useState<7 | 14 | 30>(30);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [viewingSubscription, setViewingSubscription] = useState<Subscription | null>(null);
  const [toast, setToast] = useState("");
  const [settingsPassword, setSettingsPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [csvText, setCsvText] = useState("");
  const [csvPreview, setCsvPreview] = useState<ImportPreview | null>(null);
  const [csvColumnMap, setCsvColumnMap] = useState<Record<string, string>>({});
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  });
  const [selectedCalendarDay, setSelectedCalendarDay] = useState(today());

  useEffect(() => {
    if (!user) return;
    const currentDay = today(user.timeZone ?? "UTC");
    setSelectedCalendarDay(currentDay);
    setCalendarMonth(new Date(`${currentDay.slice(0, 7)}-01T00:00:00Z`));
  }, [user?.timeZone]);

  const refresh = async () => {
    const [list, stats, history, alerts, categoryResult, templateResult] = await Promise.all([
      api.list(), api.summary(), api.payments(), api.notifications(), api.categories(), api.templates()
    ]);
    setItems(list.subscriptions); setSummary(stats); setPayments(history.payments);
    setNotifications(alerts.notifications); setUnreadCount(alerts.unreadCount);
    setCategories(categoryResult.categories); setUserTemplates(templateResult.templates);
  };
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const verifyToken = query.get("verify");
    if (verifyToken) {
      api.verifyEmail(verifyToken).then(() => setAuthMessage("Email verified. You can sign in."))
        .catch(err => setError(err instanceof Error ? err.message : "Could not verify this email."));
      window.history.replaceState({}, "", window.location.pathname);
    }
    api.me().then(async r => { setUser(r.user); await refresh(); }).catch(err => {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : "Could not connect to the server.");
    }).finally(() => setLoading(false));
  }, []);
  const builtInCategories = ["streaming", "music", "software", "cloud", "shopping", "fitness", "utilities", "insurance", "housing", "education", "other"];
  const allCategories = Array.from(new Set([...builtInCategories, ...categories.map(category => category.name)])).sort();
  const allTemplates = [
    ...templates.map(template => ({
      name: template.name, category: template.category, cycle: template.cycle,
      amount: template.amount, currency: template.currency
    })),
    ...userTemplates.map(template => ({
      name: template.name, category: template.category, cycle: template.billingCycle,
      amount: template.amountCents / 100, currency: template.currency
    }))
  ];
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };
  const visible = useMemo(() => {
    const filtered = items.filter(s => {
      const days = daysLeft(s.nextRenewalDate, user?.timeZone);
      const matchesRenewal = renewalFilter === "all" ? true :
        renewalFilter === "overdue" ? days < 0 : days >= 0 && days <= Number(renewalFilter);
      return `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase()) &&
        (statusFilter === "all" || s.status === statusFilter) &&
        (categoryFilter === "all" || s.category === categoryFilter) &&
        (cycleFilter === "all" || s.billingCycle === cycleFilter) &&
        matchesRenewal;
    });
    return filtered.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "amount") return b.amountCents - a.amountCents;
      if (sortBy === "category") return a.category.localeCompare(b.category);
      return a.nextRenewalDate.localeCompare(b.nextRenewalDate);
    });
  }, [items, search, statusFilter, categoryFilter, cycleFilter, renewalFilter, sortBy, user?.timeZone]);
  const active = items.filter(s => s.status === "active");
  const trialCount = active.filter(s => s.isTrial).length;
  const dueSoon = active.filter(s => daysLeft(s.nextRenewalDate, user?.timeZone) >= 0 && daysLeft(s.nextRenewalDate, user?.timeZone) <= 7);
  const inactiveByCurrency = items.filter(s => s.status !== "active").reduce<Record<string, number>>((totals, item) => {
    totals[item.currency] = (totals[item.currency] ?? 0) + monthly(item);
    return totals;
  }, {});
  const monthStartOffset = (calendarMonth.getUTCDay() + 6) % 7;
  const calendarDays = Array.from({ length: 42 }, (_, index) =>
    new Date(Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth(), index - monthStartOffset + 1)));
  const calendarEvents = active.filter(item => item.nextRenewalDate.slice(0, 10) === selectedCalendarDay);

  async function submitAuth(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    if (busy) return;
    setBusy("auth");
    const form = new FormData(e.currentTarget);
    try {
      if (authMode === "forgot") {
        const result = await api.forgotPassword(String(form.get("email")));
        setAuthMessage(result.message);
        return;
      }
      if (authMode === "reset") {
        const result = await api.resetPassword(authToken, String(form.get("password")));
        setAuthMode("login"); setAuthToken(""); setAuthMessage(result.message);
        window.history.replaceState({}, "", window.location.pathname);
        return;
      }
      if (authMode === "login") {
        await api.login(String(form.get("email")), String(form.get("password")));
      } else {
        await api.register({ email: String(form.get("email")), password: String(form.get("password")), defaultCurrency: String(form.get("currency") || "USD"), leadDaysDefault: 3 });
      }
      const profile = await api.me();
      setUser(profile.user);
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to authenticate."); }
    finally { setBusy(""); }
  }
  async function logout() { await api.logout(); setUser(null); setItems([]); setPayments([]); setSummary(null); }
  async function saveSubscription(payload: any) {
    if (busy) return;
    setBusy("subscription");
    try {
      if (editing) await api.update(editing.id, payload); else await api.create(payload);
      await refresh(); setShowForm(false); setEditing(null); notify(editing ? "Subscription updated" : "Subscription added");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save."); }
    finally { setBusy(""); }
  }
  async function markPaid(s: Subscription) {
    if (busy) return;
    setBusy(`paid:${s.id}`);
    try { await api.renew(s.id); await refresh(); notify(`${s.name} marked as paid`); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not record payment."); }
    finally { setBusy(""); }
  }
  async function changeStatus(s: Subscription, status: Status) {
    try { await api.update(s.id, { status }); await refresh(); notify(`${s.name} updated`); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update."); }
  }
  async function deleteItem(s: Subscription) {
    if (!window.confirm(`Permanently delete ${s.name} and its payment history?`)) return;
    try { await api.remove(s.id); await refresh(); notify("Subscription deleted"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not delete subscription."); }
  }
  async function saveSettings(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const form = new FormData(e.currentTarget);
    try {
      const result = await api.updateProfile({
        email: String(form.get("email")),
        defaultCurrency: String(form.get("defaultCurrency")),
        leadDaysDefault: Number(form.get("leadDaysDefault")),
        timeZone: String(form.get("timeZone")),
        theme: String(form.get("theme")) as "light" | "dark",
        emailNotifications: form.get("emailNotifications") === "on",
        renewalNotifications: form.get("renewalNotifications") === "on",
        trialNotifications: form.get("trialNotifications") === "on",
        overdueNotifications: form.get("overdueNotifications") === "on",
        inAppNotifications: form.get("inAppNotifications") === "on",
        ...(newPassword ? { password: newPassword, currentPassword: settingsPassword } :
          settingsPassword ? { currentPassword: settingsPassword } : {})
      });
      setUser(result.user);
      setSettingsPassword("");
      setNewPassword("");
      notify("Account settings saved");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save account settings."); }
  }
  async function deleteAccount() {
    if (!window.confirm("Permanently delete your account and all subscriptions and payment history? This cannot be undone.")) return;
    try {
      await api.deleteAccount(settingsPassword);
      setUser(null); setItems([]); setSummary(null); setSettingsPassword("");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not delete the account."); }
  }
  async function previewCsv(file?: File) {
    if (!file) return;
    setError("");
    try {
      const contents = await file.text();
      const preview = await api.previewImport(contents);
      setCsvText(contents);
      setCsvPreview(preview);
      setCsvColumnMap({});
    } catch (err) { setError(err instanceof Error ? err.message : "Could not preview this CSV."); }
  }
  async function refreshCsvPreview() {
    try { setCsvPreview(await api.previewImport(csvText, csvColumnMap)); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not preview this CSV."); }
  }
  async function importCsv() {
    if (!csvText) return;
    setError("");
    try {
      const result = await api.importCsv(csvText, csvColumnMap);
      await refresh();
      setCsvPreview(null);
      setCsvText("");
      notify(`Imported ${result.importedCount}; skipped ${result.skippedCount}`);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not import CSV."); }
  }
  async function exportSubscriptions() {
    try { await api.exportSubscriptions(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not export subscriptions."); }
  }
  async function exportPayments() {
    try { await api.exportPayments(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not export payments."); }
  }
  async function exportAccount() {
    try { await api.exportAccount(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not export account data."); }
  }
  async function uploadReceipt(payment: Payment, file?: File) {
    if (!file) return;
    try {
      await api.uploadReceipt(payment.id, file);
      await refresh();
      notify("Receipt attached");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not upload receipt."); }
  }
  async function downloadReceipt(payment: Payment) {
    if (!payment.receipt) return;
    try { await api.downloadReceipt(payment.id, payment.receipt.fileName); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not download receipt."); }
  }
  async function deleteReceipt(payment: Payment) {
    if (!payment.receipt || !window.confirm("Remove this receipt?")) return;
    try { await api.removeReceipt(payment.id); await refresh(); notify("Receipt removed"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not remove receipt."); }
  }
  function toggleSubscriptionSelection(id: string, checked: boolean) {
    setSelectedIds(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id));
  }
  async function runBulkAction() {
    if (!selectedIds.length) return;
    if (bulkAction === "delete" && !window.confirm(`Permanently delete ${selectedIds.length} subscriptions and their history?`)) return;
    try {
      const result = await api.bulkSubscriptions(selectedIds, bulkAction);
      setSelectedIds([]);
      await refresh();
      notify(`${result.updatedCount} subscription${result.updatedCount === 1 ? "" : "s"} updated`);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update subscriptions."); }
  }
  async function addCategory(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try { await api.createCategory(newCategory); setNewCategory(""); await refresh(); notify("Category added"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not add category."); }
  }
  async function renameCategory(category: { id: string; name: string }) {
    const name = window.prompt("Rename category", category.name)?.trim();
    if (!name || name === category.name) return;
    try { await api.updateCategory(category.id, name); await refresh(); notify("Category updated"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update category."); }
  }
  async function deleteCategory(category: { id: string; name: string }) {
    if (!window.confirm(`Delete category "${category.name}"?`)) return;
    try { await api.deleteCategory(category.id); await refresh(); notify("Category deleted"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not delete category."); }
  }
  async function addTemplate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      await api.createTemplate({
        name: templateName.trim(), category: String(form.get("category")),
        amountCents: Math.round(Number(templateAmount) * 100), currency: String(form.get("currency")),
        billingCycle: String(form.get("billingCycle")) as Cycle, isTrial: false,
        remindDaysBefore: Number(form.get("remindDaysBefore"))
      });
      setTemplateName(""); setTemplateAmount(""); await refresh(); notify("Template saved");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save template."); }
  }
  async function deleteTemplate(template: UserTemplate) {
    try { await api.deleteTemplate(template.id); await refresh(); notify("Template deleted"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not delete template."); }
  }
  async function markNotificationRead(notification: Notification) {
    try {
      await api.markNotificationRead(notification.id);
      setNotifications(current => current.map(item => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount(count => Math.max(0, count - (notification.readAt ? 0 : 1)));
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update notification."); }
  }
  async function markAllNotificationsRead() {
    try {
      await api.markAllNotificationsRead();
      const now = new Date().toISOString();
      setNotifications(current => current.map(item => ({ ...item, readAt: item.readAt ?? now })));
      setUnreadCount(0);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update notifications."); }
  }
  async function savePayment(id: string, changes: { paidAmountCents: number; paidOn: string; note: string | null; status: "paid" | "failed" }) {
    setBusy("payment");
    try {
      await api.updatePayment(id, changes);
      await refresh();
      setEditingPayment(null);
      notify("Payment updated");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update payment."); }
    finally { setBusy(""); }
  }
  async function deletePayment(payment: Payment) {
    if (!window.confirm("Delete this payment record? The subscription renewal date will not be changed.")) return;
    try { await api.removePayment(payment.id); await refresh(); notify("Payment deleted"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not delete payment."); }
  }
  function moveCalendarMonth(amount: number) {
    const nextMonth = new Date(Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth() + amount, 1));
    setCalendarMonth(nextMonth);
    setSelectedCalendarDay(nextMonth.toISOString().slice(0, 10));
  }

  if (loading) return <div className="loading-screen"><div className="brand-mark"><Activity /></div><p>Warming up your radar…</p></div>;
  if (!user) return <main className="auth-shell">
    <section className="auth-art">
      <div className="brand"><div className="brand-mark"><Activity /></div><span>radar<span className="brand-dot">.</span></span></div>
      <div className="art-copy"><span className="eyebrow">YOUR MONEY, IN FOCUS</span><h1>Know what's<br />coming <em>before</em><br />it hits.</h1><p>A calmer way to stay ahead of every subscription, bill, and free-trial deadline.</p>
        <div className="art-proof"><ShieldCheck size={18} /> Private by design. No bank connections. Ever.</div>
      </div>
      <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
    </section>
    <section className="auth-panel"><form className="auth-card" onSubmit={submitAuth}>
      <span className="eyebrow">{authMode === "login" ? "WELCOME BACK" : authMode === "register" ? "WELCOME ABOARD" : "ACCOUNT RECOVERY"}</span>
      <h2>{authMode === "login" ? "Sign in to Radar" : authMode === "register" ? "Create your account" : authMode === "forgot" ? "Reset your password" : "Choose a new password"}</h2>
      <p className="muted">Keep your recurring spending organized and predictable.</p>
      {authMode !== "reset" && <label>Email address<input name="email" type="email" placeholder="you@example.com" required /></label>}
      {authMode !== "forgot" && <label>Password<input name="password" type="password" minLength={8} maxLength={128} placeholder="At least 8 characters" required /></label>}
      {authMode === "register" && <label>Default currency<select name="currency"><option>USD</option><option>CAD</option><option>EUR</option><option>GBP</option><option>AUD</option></select></label>}
      {authMessage && <div className="success-message">{authMessage}</div>}
      {error && <div className="error">{error}</div>}
      <button className="primary full" disabled={busy === "auth"}>{busy === "auth" ? "Please wait…" : authMode === "login" ? "Sign in" : authMode === "register" ? "Create account" : authMode === "forgot" ? "Send reset link" : "Reset password"} <span>→</span></button>
      {authMode === "login" && <p className="switch-auth"><button type="button" onClick={() => { setAuthMode("forgot"); setError(""); setAuthMessage(""); }}>Forgot password?</button></p>}
      <p className="switch-auth">{authMode === "login" ? "New to Radar?" : "Already have an account?"} <button type="button" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setError(""); setAuthMessage(""); }}>{authMode === "login" ? "Create an account" : "Sign in"}</button></p>
      <div className="privacy-note"><ShieldCheck size={15} /> Your data stays yours. We never ask for bank credentials.</div>
    </form></section>
  </main>;

  return <div className={`app-shell theme-${user.theme ?? "light"}`}>
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Activity /></div><span>radar<span className="brand-dot">.</span></span></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>
        {[["Overview", LayoutDashboard], ["Subscriptions", CreditCard], ["Calendar", CalendarDays], ["Reminders", Bell], ["Notifications", Bell], ["Activity", Activity], ["Settings", Settings2]].map(([label, Icon]: any) =>
          <button key={label} className={`nav-item ${activeTab === label ? "selected" : ""}`} onClick={() => setActiveTab(label)}><Icon size={18} />{label}{label === "Reminders" && dueSoon.length > 0 && <b>{dueSoon.length}</b>}{label === "Notifications" && unreadCount > 0 && <b>{unreadCount}</b>}</button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="privacy-card"><ShieldCheck size={18} /><strong>Privacy first</strong><p>No bank linking. No transaction tracking. Just your data, your way.</p></div>
        <button className="profile" onClick={logout}><div className="avatar">{user.email[0].toUpperCase()}</div><span><strong>{user.email}</strong><small>Personal workspace</small></span><LogOut size={16} /></button>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="crumb-slash">/</span><strong>{activeTab}</strong></div><div className="top-actions"><span className="today-label"><CalendarDays size={15} /> {new Date().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: user.timeZone ?? "UTC" })}</span><button className="primary compact" onClick={() => { setEditing(null); setShowForm(true); }}><Plus size={17} /> Add bill</button></div></header>
      <div className="page-content">
        {!user.emailVerifiedAt && <div className="verification-banner">Verify your email address to make account recovery possible.<button className="text-button" onClick={async()=>{try{const result=await api.resendVerification();notify(result.message);}catch(err){setError(err instanceof Error?err.message:"Could not resend verification email.");}}}>Resend verification email</button></div>}
        {error && <div className="error-banner">{error}<button onClick={() => setError("")}><X size={15}/></button></div>}
        {activeTab === "Overview" && <>
          <div className="page-heading"><div><span className="eyebrow">YOUR FINANCIAL SNAPSHOT</span><h1>Good to see you.</h1><p>Here's what's happening with your recurring expenses.</p></div><button className="secondary" onClick={() => setShowForm(true)}><Plus size={16}/> Add subscription</button></div>
          <div className="stat-grid">
            <Stat icon={<CircleDollarSign />} label="Monthly equivalent" value={summary ? Object.entries(summary.byCurrency).map(([c,v]: any) => money(v.monthlyCents,c)).join(" · ") || "$0.00" : "—"} hint="Across active subscriptions" />
            <Stat icon={<Activity />} label="Annual projection" value={summary ? Object.entries(summary.byCurrency).map(([c,v]: any) => money(v.annualCents,c)).join(" · ") || "$0.00" : "—"} hint="Estimated recurring spend" />
            <Stat icon={<CalendarDays />} label="Due in 7 days" value={String(dueSoon.length).padStart(2,"0")} hint="Upcoming renewals" />
            <Stat icon={<Sparkles />} label="Active free trials" value={String(trialCount).padStart(2,"0")} hint="Keep an eye on these" />
            <Stat icon={<CreditCard />} label="Active subscriptions" value={String(summary?.statusCounts?.active ?? active.length).padStart(2,"0")} hint="Currently tracking" />
            <Stat icon={<Clock3 />} label="Paused subscriptions" value={String(summary?.statusCounts?.paused ?? 0).padStart(2,"0")} hint="Temporarily on hold" />
            <Stat icon={<X />} label="Canceled subscriptions" value={String(summary?.statusCounts?.canceled ?? 0).padStart(2,"0")} hint="No longer renewing" />
            <Stat icon={<CalendarDays />} label="Overdue renewals" value={String(summary?.overdue?.length ?? 0).padStart(2,"0")} hint="Past scheduled date" />
          </div>
          <div className="content-grid">
            <section className="panel upcoming-panel"><div className="panel-head"><div><h3>Coming up next</h3><p>Your next scheduled renewals</p></div><button className="text-button" onClick={() => setActiveTab("Subscriptions")}>View all →</button></div>
              {active.slice(0,5).length ? active.slice(0,5).map(s => <SubscriptionRow key={s.id} item={s} timeZone={user.timeZone ?? "UTC"} onPaid={markPaid} onEdit={(x: Subscription) => {setEditing(x);setShowForm(true);}} />) : <Empty onAdd={() => setShowForm(true)} />}
            </section>
            <section className="panel spend-panel"><div className="panel-head"><div><h3>Spend by category</h3><p>Monthly equivalent</p></div><span className="panel-icon"><Activity size={17}/></span></div>
              {summary && Object.entries(summary.byCurrency).length ? Object.entries(summary.byCurrency).map(([currency, data]: any) => <div key={currency}><div className="currency-label">{currency}</div>{Object.entries(data.categories).sort((a:any,b:any)=>b[1]-a[1]).map(([cat,val]: any) => {
                const max = Math.max(...Object.values(data.categories) as number[]);
                return <div className="category-line" key={cat}><div><span>{cat}</span><strong>{money(val,currency)}</strong></div><div className="bar-track"><div className="bar-fill" style={{width:`${Math.max(3, val/max*100)}%`}}/></div></div>;
              })}</div>) : <div className="empty-small">Add a bill to see your category breakdown.</div>}
            </section>
          </div>
          <section className="panel trend-panel"><div className="panel-head"><div><h3>Payment history trend</h3><p>Recorded paid amounts over the last six months</p></div><span className="panel-icon"><Activity size={17}/></span></div>
            {summary&&Object.keys(summary.monthlySpendTrend??{}).length?Object.entries(summary.monthlySpendTrend).map(([currency,months]:any)=><div className="trend-currency" key={currency}><strong>{currency}</strong><div className="trend-bars">{months.map((month:any)=>{const max=Math.max(1,...months.map((entry:any)=>entry.amountCents));return <div className="trend-month" key={month.month}><strong>{money(month.amountCents,currency)}</strong><span className="trend-track"><i style={{height:`${Math.max(3,month.amountCents/max*100)}%`}}/></span><small>{month.label}</small></div>;})}</div></div>):<div className="empty-small">Record payments to build a month-by-month spending trend.</div>}
          </section>
          <section className="panel trial-panel"><div className="trial-icon"><Clock3 /></div><div className="trial-copy"><strong>Don't let a free trial turn into a surprise charge.</strong><p>{trialCount ? `You have ${trialCount} active trial${trialCount===1?"":"s"} to keep on your radar.` : "Mark new subscriptions as trials and we'll keep their countdown visible."}</p></div><button className="secondary" onClick={() => setActiveTab("Subscriptions")}>Review trials</button></section>
          <section className="panel savings-panel"><div className="panel-head"><div><h3>Paused and canceled spend</h3><p>Estimated monthly cost no longer scheduled to renew</p></div><span className="panel-icon"><CircleDollarSign size={17}/></span></div>
            {Object.keys(inactiveByCurrency).length ? Object.entries(inactiveByCurrency).map(([currency, amount])=><div className="savings-line" key={currency}><span>{currency}</span><strong>{money(amount,currency)} / month</strong></div>) : <div className="empty-small">Pause or cancel a subscription to see its estimated monthly cost here.</div>}
          </section>
        </>}
        {activeTab === "Subscriptions" && <><div className="page-heading"><div><span className="eyebrow">YOUR RECURRING COMMITMENTS</span><h1>Subscriptions & bills</h1><p>Every recurring charge, organized in one place.</p></div><button className="primary" onClick={() => {setEditing(null);setShowForm(true);}}><Plus size={16}/> Add bill</button></div>
          <div className="toolbar">
            <div className="search-box"><Search size={17}/><input placeholder="Search bills or categories…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
            <label className="secondary file-button"><FileUp size={15}/> Preview CSV<input type="file" accept=".csv,text/csv" onChange={event=>void previewCsv(event.currentTarget.files?.[0])}/></label>
            <button type="button" className="secondary" onClick={()=>void exportSubscriptions()}>Export CSV</button>
            <label className="list-filter">Status<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value as Status | "all")}><option value="all">All</option><option value="active">Active</option><option value="paused">Paused</option><option value="canceled">Canceled</option></select></label>
            <label className="list-filter">Category<select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="all">All</option>{Array.from(new Set([...allCategories,...items.map(item=>item.category)])).sort().map(category=><option key={category}>{category}</option>)}</select></label>
            <label className="list-filter">Cycle<select value={cycleFilter} onChange={e=>setCycleFilter(e.target.value as Cycle | "all")}><option value="all">All</option>{["weekly","monthly","quarterly","annual"].map(cycle=><option key={cycle}>{cycle}</option>)}</select></label>
            <label className="list-filter">Renewal<select value={renewalFilter} onChange={e=>setRenewalFilter(e.target.value as typeof renewalFilter)}><option value="all">Any date</option><option value="overdue">Overdue</option><option value="7">Next 7 days</option><option value="14">Next 14 days</option><option value="30">Next 30 days</option></select></label>
            <label className="list-filter">Sort<select value={sortBy} onChange={e=>setSortBy(e.target.value as typeof sortBy)}><option value="renewal">Renewal date</option><option value="name">Name</option><option value="amount">Amount</option><option value="category">Category</option></select></label>
            <label className="selection-toggle"><input type="checkbox" checked={visible.length>0&&visible.every(item=>selectedIds.includes(item.id))} onChange={event=>setSelectedIds(event.target.checked?Array.from(new Set([...selectedIds,...visible.map(item=>item.id)])):selectedIds.filter(id=>!visible.some(item=>item.id===id)))} />Select visible</label>
            {selectedIds.length>0&&<div className="bulk-actions"><select aria-label="Bulk action" value={bulkAction} onChange={event=>setBulkAction(event.target.value as typeof bulkAction)}><option value="pause">Pause</option><option value="resume">Resume</option><option value="cancel">Cancel</option><option value="delete">Delete</option></select><button className="secondary" onClick={()=>void runBulkAction()}>Apply to {selectedIds.length}</button></div>}
            <span className="result-count">{visible.length} items</span>
          </div>
          {csvPreview && <section className="panel csv-preview"><div className="panel-head"><div><h3>Import preview</h3><p>{csvPreview.validCount} valid · {csvPreview.duplicateCount} duplicates · {csvPreview.invalidCount} invalid</p></div><button className="icon-button" onClick={()=>{setCsvPreview(null);setCsvText("");setCsvColumnMap({});}} aria-label="Close preview"><X size={16}/></button></div>
            <div className="csv-column-map">{([["name","Name"],["amount","Amount"],["currency","Currency"],["billingCycle","Billing cycle"],["nextRenewalDate","Renewal date"],["category","Category"]] as const).map(([field,label])=><label key={field}>{label}<select value={csvColumnMap[field]??""} onChange={event=>setCsvColumnMap(current=>{const next={...current};if(event.target.value)next[field]=event.target.value;else delete next[field];return next;})}><option value="">Auto-detect</option>{csvPreview.headers.map(header=><option key={header}>{header}</option>)}</select></label>)}</div>
            <button type="button" className="secondary" onClick={()=>void refreshCsvPreview()}>Update preview</button>
            <div className="csv-preview-rows">{csvPreview.rows.slice(0,8).map(row=><div key={row.line} className="csv-preview-row"><strong>Row {row.line}</strong><span>{row.record?.name ?? row.errors.join("; ")}</span><b>{!row.valid?"Invalid":row.duplicate?"Duplicate":"Ready"}</b></div>)}</div>
            {csvPreview.rows.length>8&&<p className="muted">Showing the first 8 rows of {csvPreview.rows.length}.</p>}
            <div className="modal-footer"><button className="secondary" onClick={()=>{setCsvPreview(null);setCsvText("");setCsvColumnMap({});}}>Cancel</button><button className="primary" onClick={()=>void importCsv()} disabled={!csvPreview.validCount||csvPreview.validCount===csvPreview.duplicateCount}>Import valid rows</button></div>
          </section>}
          <div className="subscription-list">{visible.map(s => <SubscriptionCard key={s.id} item={s} timeZone={user.timeZone ?? "UTC"} selected={selectedIds.includes(s.id)} busy={busy===`paid:${s.id}`} onSelect={toggleSubscriptionSelection} onPaid={markPaid} onEdit={(x: Subscription)=>{setEditing(x);setShowForm(true);}} onDetails={setViewingSubscription} onDelete={deleteItem} onStatus={changeStatus}/>)}
            {!visible.length && <Empty onAdd={()=>setShowForm(true)}/>}</div>
        </>}
        {activeTab === "Calendar" && <><div className="page-heading"><div><span className="eyebrow">RENEWAL SCHEDULE</span><h1>Subscription calendar</h1><p>Upcoming active renewals by date.</p></div></div>
          <section className="panel calendar-panel">
            <div className="calendar-heading"><button className="icon-button" aria-label="Previous month" onClick={()=>moveCalendarMonth(-1)}><ChevronLeft size={17}/></button><h2>{calendarMonth.toLocaleDateString(undefined,{month:"long",year:"numeric",timeZone:"UTC"})}</h2><button className="icon-button" aria-label="Next month" onClick={()=>moveCalendarMonth(1)}><ChevronRight size={17}/></button></div>
            <div className="calendar-grid">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day=><strong className="calendar-weekday" key={day}>{day}</strong>)}
              {calendarDays.map(day=>{const key=day.toISOString().slice(0,10);const due=active.filter(item=>item.nextRenewalDate.slice(0,10)===key);return <button key={key} className={`calendar-cell ${day.getUTCMonth()===calendarMonth.getUTCMonth()?"":"outside-month"} ${selectedCalendarDay===key?"selected":""}`} onClick={()=>setSelectedCalendarDay(key)}><strong>{day.getUTCDate()}</strong>{due.length>0&&<span>{due.length} due</span>}</button>;})}
            </div>
            <div className="calendar-events"><h3>{new Date(`${selectedCalendarDay}T00:00:00Z`).toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",timeZone:"UTC"})}</h3>
              {calendarEvents.length ? calendarEvents.map(item=><div className="calendar-event" key={item.id}><strong>{item.name}</strong><span>{money(item.amountCents,item.currency)} · {item.billingCycle}</span><button className="text-button" onClick={()=>setViewingSubscription(item)}>Details</button></div>) : <div className="empty-small">No active renewals scheduled for this date.</div>}
            </div>
          </section>
        </>}
        {activeTab === "Reminders" && <><div className="page-heading"><div><span className="eyebrow">STAY ONE STEP AHEAD</span><h1>Renewal radar</h1><p>Upcoming charges and trial deadlines that deserve your attention.</p></div></div>
          <div className="reminder-window">{([7,14,30] as const).map(days=><button key={days} className={reminderWindow===days?"selected":""} onClick={()=>setReminderWindow(days)}>{days} days</button>)}</div>
          <div className="reminder-list">{active.filter(s=>daysLeft(s.nextRenewalDate,user.timeZone)>=0&&daysLeft(s.nextRenewalDate,user.timeZone)<=reminderWindow).map(s=><div className="reminder-row" key={s.id}><div className="reminder-date"><strong>{daysLeft(s.nextRenewalDate,user.timeZone)}</strong><small>days</small></div><div className="reminder-info"><strong>{s.name}</strong><span>{s.isTrial?"Free trial ends":"Renews"} · {s.nextRenewalDate.slice(0,10)}</span></div><strong>{money(s.amountCents,s.currency)}</strong></div>)}
            {!active.some(s=>daysLeft(s.nextRenewalDate,user.timeZone)>=0&&daysLeft(s.nextRenewalDate,user.timeZone)<=reminderWindow) && <Empty onAdd={()=>setShowForm(true)}/>}</div>
        </>}
        {activeTab === "Activity" && <><div className="page-heading"><div><span className="eyebrow">PAYMENT HISTORY</span><h1>Activity</h1><p>A record of payments you've marked as paid.</p></div><button className="secondary" onClick={()=>void exportPayments()}>Export payments CSV</button></div>
          <div className="panel history-panel">{payments.length ? payments.map(payment=><div className="history-row" key={payment.id}><div className={`history-check ${payment.status==="failed"?"failed":""}`}>{payment.status==="failed"?<X size={16}/>:<Check size={16}/>}</div><div><strong>{payment.subscription?.name ?? "Subscription"} · {payment.status??"paid"}</strong><small>{payment.paidOn.slice(0,10)}{payment.note?` · ${payment.note}`:""}{payment.receipt?.extractedJson?.merchant?` · OCR: ${payment.receipt.extractedJson.merchant}`:""}</small></div><b>{money(payment.paidAmountCents,payment.subscription?.currency ?? user.defaultCurrency)}</b>{payment.receipt?<><button className="secondary receipt-action" title={payment.receipt.extractedJson?.confidence ? `Download ${payment.receipt.fileName} · OCR confidence ${payment.receipt.extractedJson.confidence}%` : `Download ${payment.receipt.fileName}`} onClick={()=>void downloadReceipt(payment)}>Receipt</button><button className="icon-button danger" title="Remove receipt" onClick={()=>void deleteReceipt(payment)}><X size={15}/></button></>:<label className="secondary file-button receipt-action">Attach receipt<input type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={event=>{void uploadReceipt(payment,event.currentTarget.files?.[0]);event.currentTarget.value="";}}/></label>}<button className="icon-button" title="Edit payment" onClick={()=>setEditingPayment(payment)}><Settings2 size={15}/></button><button className="icon-button danger" title="Delete payment" onClick={()=>void deletePayment(payment)}><Trash2 size={15}/></button></div>) : <div className="empty-small">No payments recorded yet. Use “Mark paid” on a bill to build your history.</div>}</div>
        </>}
        {activeTab === "Notifications" && <><div className="page-heading"><div><span className="eyebrow">STAY INFORMED</span><h1>Notifications</h1><p>Renewal reminders and important account updates.</p></div>{unreadCount>0&&<button className="secondary" onClick={()=>void markAllNotificationsRead()}>Mark all read</button>}</div>
          <section className="panel notification-list">{notifications.length?notifications.map(notification=><article className={`notification-row ${notification.readAt?"read":"unread"}`} key={notification.id}><span className="notification-dot"/><div><strong>{notification.title}</strong><p>{notification.message}</p><small>{new Date(notification.createdAt).toLocaleString()}</small></div>{!notification.readAt&&<button className="text-button" onClick={()=>void markNotificationRead(notification)}>Mark read</button>}</article>):<div className="empty-small">No notifications yet. Upcoming reminders will appear here.</div>}</section>
        </>}
        {activeTab === "Settings" && <><div className="page-heading"><div><span className="eyebrow">YOUR ACCOUNT</span><h1>Account settings</h1><p>Update your profile and reminder defaults.</p></div></div>
          <section className="panel settings-panel"><form onSubmit={saveSettings}>
            <label>Email address<input name="email" type="email" defaultValue={user.email} required maxLength={254}/></label>
            <label>Default currency<select name="defaultCurrency" defaultValue={user.defaultCurrency}>{["USD","CAD","EUR","GBP","AUD","JPY"].map(currency=><option key={currency}>{currency}</option>)}</select></label>
            <label>Default reminder lead time (days)<input name="leadDaysDefault" type="number" min="0" max="30" defaultValue={user.leadDaysDefault} required/></label>
            <label>Timezone<input name="timeZone" defaultValue={user.timeZone ?? "UTC"} placeholder="America/New_York" required/></label>
            <label>Theme<select name="theme" defaultValue={user.theme ?? "light"}><option value="light">Light</option><option value="dark">Dark</option></select></label>
            <div className="settings-toggles">{([["emailNotifications","Email notifications"],["renewalNotifications","Renewal reminders"],["trialNotifications","Trial reminders"],["overdueNotifications","Overdue alerts"],["inAppNotifications","In-app notifications"]] as const).map(([field,label])=><label key={field}><input type="checkbox" name={field} defaultChecked={user[field] ?? true}/>{label}</label>)}</div>
            <label>New password (optional)<input name="newPassword" type="password" minLength={8} maxLength={128} autoComplete="new-password" placeholder="Leave blank to keep your password" value={newPassword} onChange={event=>setNewPassword(event.target.value)}/></label>
            <label>Current password<input type="password" value={settingsPassword} onChange={event=>setSettingsPassword(event.target.value)} autoComplete="current-password" placeholder="Required to change email/password or delete account"/></label>
            <button className="primary" type="submit">Save settings</button>
          </form>
          <div className="account-danger"><div><strong>Delete account</strong><p>Permanently remove your account, subscriptions, and payment history.</p></div><button className="secondary" type="button" onClick={deleteAccount}>Delete account</button></div></section>
          <section className="panel collection-settings"><div className="panel-head"><div><h3>Categories</h3><p>Organize subscriptions with your own labels.</p></div></div>
            <form className="inline-create" onSubmit={addCategory}><input value={newCategory} onChange={event=>setNewCategory(event.target.value)} maxLength={40} placeholder="New category" required/><button className="secondary">Add category</button></form>
            <div className="collection-list">{categories.map(category=><div key={category.id}><span>{category.name}</span><button className="text-button" onClick={()=>void renameCategory(category)}>Rename</button><button className="text-button danger-text" onClick={()=>void deleteCategory(category)}>Delete</button></div>)}</div>
          </section>
          <section className="panel collection-settings"><div className="panel-head"><div><h3>Saved templates</h3><p>Quickly add recurring subscriptions from a reusable template.</p></div></div>
            <form className="template-create" onSubmit={addTemplate}><input aria-label="Template name" value={templateName} onChange={event=>setTemplateName(event.target.value)} maxLength={100} placeholder="Template name" required/><input aria-label="Template amount" type="number" min="0" step="0.01" value={templateAmount} onChange={event=>setTemplateAmount(event.target.value)} placeholder="Amount" required/><select name="category">{allCategories.map(category=><option key={category}>{category}</option>)}</select><select name="currency">{["USD","CAD","EUR","GBP","AUD","JPY"].map(currency=><option key={currency}>{currency}</option>)}</select><select name="billingCycle">{["weekly","monthly","quarterly","annual"].map(cycle=><option key={cycle}>{cycle}</option>)}</select><input name="remindDaysBefore" type="number" min="0" max="60" defaultValue="3" aria-label="Reminder lead days"/><button className="secondary">Save template</button></form>
            <div className="collection-list">{userTemplates.map(template=><div key={template.id}><span>{template.name} · {money(template.amountCents,template.currency)} / {template.billingCycle}</span><button className="text-button danger-text" onClick={()=>void deleteTemplate(template)}>Delete</button></div>)}</div>
          </section>
          <section className="panel collection-settings"><div className="panel-head"><div><h3>Your data</h3><p>Download a copy of your profile, subscriptions, payment history, receipts, and notifications.</p></div></div><button className="secondary" onClick={()=>void exportAccount()}>Export all account data</button></section>
        </>}
      </div>
    </main>
    {showForm && <SubscriptionModal initial={editing} defaultCurrency={user.defaultCurrency} leadDays={user.leadDaysDefault} timeZone={user.timeZone ?? "UTC"} categories={allCategories} templates={allTemplates} saving={busy==="subscription"} onClose={()=>{setShowForm(false);setEditing(null);}} onSave={saveSubscription}/>}
    {editingPayment && <PaymentEditModal payment={editingPayment} saving={busy==="payment"} onClose={()=>setEditingPayment(null)} onSave={savePayment}/>}
    {viewingSubscription && <SubscriptionDetails item={viewingSubscription} onClose={()=>setViewingSubscription(null)} onEdit={item=>{setViewingSubscription(null);setEditing(item);setShowForm(true);}}/>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>;
}

function Stat({icon,label,value,hint}:any){return <div className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span><span className="stat-hint">{hint}</span></div><label>{label}</label><strong>{value}</strong></div>}
function Empty({onAdd}:any){return <div className="empty-state"><div className="empty-illustration"><CreditCard/></div><strong>Nothing on the radar yet</strong><p>Add your first recurring bill to start tracking renewals.</p><button className="secondary" onClick={onAdd}><Plus size={15}/> Add your first bill</button></div>}
function SubscriptionRow({item,timeZone,onPaid,onEdit}:any){return <div className="upcoming-row"><div className="service-avatar">{item.name.slice(0,1).toUpperCase()}</div><div className="service-meta"><strong>{item.name}{item.isTrial&&<span className="trial-tag">TRIAL · {daysLeft(item.trialEndsAt||item.nextRenewalDate,timeZone)}D</span>}</strong><small>{item.category} · {item.billingCycle}</small></div><div className="service-date"><strong>{item.nextRenewalDate.slice(0,10)}</strong><small>{daysLeft(item.nextRenewalDate,timeZone)} days left</small></div><strong className="service-price">{money(item.amountCents,item.currency)}</strong><button className="icon-button" title="Edit" onClick={()=>onEdit(item)}><Settings2 size={16}/></button></div>}
function SubscriptionCard({item,timeZone,selected,busy,onSelect,onPaid,onEdit,onDetails,onDelete,onStatus}:any){const left=daysLeft(item.nextRenewalDate,timeZone);return <article className="subscription-card"><input className="subscription-select" aria-label={`Select ${item.name}`} type="checkbox" checked={selected} onChange={event=>onSelect(item.id,event.target.checked)}/><div className="service-avatar large">{item.name.slice(0,1).toUpperCase()}</div><div className="subscription-main"><div className="subscription-title"><h3>{item.name}</h3>{item.isTrial&&<span className="trial-tag">FREE TRIAL · {daysLeft(item.trialEndsAt||item.nextRenewalDate,timeZone)} DAYS LEFT</span>}<span className={`status-pill ${item.status}`}>{item.status}</span>{item.paymentStatus&&<span className={`status-pill payment-${item.paymentStatus}`}>{item.paymentStatus}</span>}{item.priceIncrease&&<span className="status-pill price-increase">↑ {item.priceIncrease.increasePercent}% price</span>}</div><p>{item.category} <span>·</span> {item.billingCycle} billing <span>·</span> Reminder {item.remindDaysBefore} days before</p><div className="subscription-date"><CalendarDays size={14}/> Next {item.isTrial?"trial deadline":"renewal"}: <strong>{item.nextRenewalDate.slice(0,10)}</strong> <span>({left<0?"overdue":`${left} days`})</span></div></div><div className="subscription-price"><strong>{money(item.amountCents,item.currency)}</strong><small>per {item.billingCycle.replace("annual","year").replace("monthly","month").replace("weekly","week").replace("quarterly","quarter")}</small></div><div className="card-actions"><button className="text-button" onClick={()=>onDetails(item)}>Details</button>{item.status==="active"&&<button className="primary small" disabled={busy} onClick={()=>onPaid(item)}><Check size={14}/> {busy?"Recording…":"Mark paid"}</button>}<button className="icon-button" onClick={()=>onEdit(item)} title="Edit"><Settings2 size={17}/></button><button className="icon-button danger" onClick={()=>onDelete(item)} title="Delete"><Trash2 size={16}/></button><select aria-label="Change status" value={item.status} onChange={e=>onStatus(item,e.target.value)}><option value="active">Active</option><option value="paused">Paused</option><option value="canceled">Canceled</option></select></div></article>}
function SubscriptionModal({initial,defaultCurrency,leadDays,timeZone,categories,templates:templateOptions,saving,onClose,onSave}:{
  initial: Subscription | null;
  defaultCurrency: string;
  leadDays: number;
  timeZone: string;
  categories: string[];
  templates: Array<{ name: string; category: string; cycle: Cycle; amount: number; currency: string }>;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}){
  const [trial,setTrial]=useState(Boolean(initial?.isTrial));
  const [cycle,setCycle]=useState<Cycle>(initial?.billingCycle||"monthly");
  const [template,setTemplate]=useState("");
  const [formError,setFormError]=useState("");
  const [name,setName]=useState(initial?.name||"");
  const [amount,setAmount]=useState(initial?(initial.amountCents/100).toFixed(2):"");
  const [currency,setCurrency]=useState(initial?.currency||defaultCurrency);
  const [category,setCategory]=useState(initial?.category||"other");
  const [renewal,setRenewal]=useState(initial?.nextRenewalDate?.slice(0,10)||addDays(30,timeZone));
  const [trialEnd,setTrialEnd]=useState(initial?.trialEndsAt?.slice(0,10)||addDays(7,timeZone));
  const [remind,setRemind]=useState(String(initial?.remindDaysBefore??leadDays));
  const [notes,setNotes]=useState(initial?.notes??"");
  const [cancellationUrl,setCancellationUrl]=useState(initial?.cancellationUrl??"");
  function applyTemplate(value:string){setTemplate(value);const t=templateOptions.find(option=>option.name===value);if(t){setName(t.name);setCategory(t.category);setCycle(t.cycle);setAmount(String(t.amount));setCurrency(t.currency);}}
  function toggleTrial(value:boolean){setTrial(value);if(value){setTrialEnd(addDays(7,timeZone));setRenewal(addDays(7,timeZone));setRemind("2");}}
  async function submit(e:React.FormEvent){e.preventDefault();setFormError("");const parsed=Number(amount);const remindDays=Number(remind);if(!name.trim()||name.trim().length>100||!Number.isFinite(parsed)||parsed<0||parsed>1000000){setFormError("Enter a name and an amount between 0 and 1,000,000.");return;}if(!Number.isInteger(remindDays)||remindDays<0||remindDays>60){setFormError("Reminder lead time must be between 0 and 60 days.");return;}if(cancellationUrl){try{new URL(cancellationUrl);}catch{setFormError("Enter a valid cancellation URL.");return;}}if(trial&&trialEnd>renewal){setFormError("Trial end and renewal date must match.");return;}await onSave({name:name.trim(),category,amountCents:Math.round(parsed*100),currency,billingCycle:cycle,isTrial:trial,trialEndsAt:trial?trialEnd:null,nextRenewalDate:trial?trialEnd:renewal,remindDaysBefore:remindDays,status:initial?.status||"active",notes:notes.trim()||null,cancellationUrl:cancellationUrl.trim()||null});}
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><form className="modal" onSubmit={submit}><div className="modal-head"><div><span className="eyebrow">{initial?"UPDATE DETAILS":"QUICK ADD"}</span><h2>{initial?"Edit subscription":"Add a bill or subscription"}</h2></div><button type="button" className="icon-button" onClick={onClose}><X/></button></div>
    {!initial&&<label className="template-select"><Sparkles size={16}/><select value={template} onChange={e=>applyTemplate(e.target.value)}><option value="">Quick-add a popular service…</option>{templateOptions.map(option=><option key={option.name}>{option.name}</option>)}</select></label>}
    <div className="form-grid"><label className="wide">Name<input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Netflix" required maxLength={100}/></label>
      <label>Amount<input type="number" step="0.01" min="0" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" required/></label>
      <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}>{["USD","CAD","EUR","GBP","AUD","JPY"].map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{Array.from(new Set([...categories,category])).map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Billing cycle<select value={cycle} onChange={e=>setCycle(e.target.value as Cycle)}>{["weekly","monthly","quarterly","annual"].map(c=><option key={c}>{c}</option>)}</select></label>
      <label className="wide">Next renewal date<input type="date" value={renewal} onChange={e=>setRenewal(e.target.value)} required/></label>
      <label>Remind me<input type="number" min="0" max="60" value={remind} onChange={e=>setRemind(e.target.value)} required/></label>
      <label className="wide">Cancellation link<input type="url" value={cancellationUrl} onChange={e=>setCancellationUrl(e.target.value)} placeholder="https://provider.example/cancel"/></label>
      <label className="wide">Notes<textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={5000} rows={3} placeholder="Optional details about this subscription"/></label>
      <div className="trial-toggle"><label><input type="checkbox" checked={trial} onChange={e=>toggleTrial(e.target.checked)}/> This is a free trial</label>{trial&&<span>48-hour early reminder</span>}</div>
      {trial&&<label className="wide">Trial ends on<input type="date" value={trialEnd} onChange={e=>{setTrialEnd(e.target.value);setRenewal(e.target.value);}} required/></label>}
    </div>
    {formError&&<div className="error">{formError}</div>}
    <div className="modal-footer"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={saving}>{saving?"Saving…":initial?"Save changes":"Add to radar"} <span>→</span></button></div>
  </form></div>;
}

function PaymentEditModal({payment,saving,onClose,onSave}:{
  payment: Payment;
  saving: boolean;
  onClose: () => void;
  onSave: (id: string, changes: { paidAmountCents: number; paidOn: string; note: string | null; status: "paid" | "failed" }) => Promise<void>;
}) {
  const [amount, setAmount] = useState((payment.paidAmountCents / 100).toFixed(2));
  const [paidOn, setPaidOn] = useState(payment.paidOn.slice(0, 10));
  const [note, setNote] = useState(payment.note ?? "");
  const [status, setStatus] = useState<"paid" | "failed">(payment.status ?? "paid");
  const [formError, setFormError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0) {
      setFormError("Enter a valid payment amount.");
      return;
    }
    await onSave(payment.id, {
      paidAmountCents: Math.round(value * 100),
      paidOn,
      note: note.trim() || null,
      status
    });
  }

  return <div className="modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <form className="modal" onSubmit={submit}>
      <div className="modal-head"><div><span className="eyebrow">PAYMENT HISTORY</span><h2>Edit payment</h2></div><button type="button" className="icon-button" onClick={onClose}><X/></button></div>
      <div className="form-grid">
        <label>Amount<input type="number" min="0" step="0.01" value={amount} onChange={event=>setAmount(event.target.value)} required/></label>
        <label>Paid on<input type="date" value={paidOn} onChange={event=>setPaidOn(event.target.value)} required/></label>
        <label>Status<select value={status} onChange={event=>setStatus(event.target.value as "paid" | "failed")}><option value="paid">Paid</option><option value="failed">Failed</option></select></label>
        <label className="wide">Note<input value={note} onChange={event=>setNote(event.target.value)} maxLength={500}/></label>
      </div>
      {formError&&<div className="error">{formError}</div>}
      <div className="modal-footer"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={saving}>{saving?"Saving…":"Save payment"}</button></div>
    </form>
  </div>;
}

function SubscriptionDetails({item,onClose,onEdit}:{
  item: Subscription;
  onClose: () => void;
  onEdit: (item: Subscription) => void;
}) {
  return <div className="modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="modal details-modal">
      <div className="modal-head"><div><span className="eyebrow">SUBSCRIPTION DETAILS</span><h2>{item.name}</h2></div><button type="button" className="icon-button" onClick={onClose}><X/></button></div>
      <div className="details-grid">
        <div><span>Category</span><strong>{item.category}</strong></div>
        <div><span>Status</span><strong>{item.status}</strong></div>
        <div><span>Amount</span><strong>{money(item.amountCents,item.currency)} / {item.billingCycle}</strong></div>
        <div><span>Monthly equivalent</span><strong>{money(monthly(item),item.currency)}</strong></div>
        <div><span>Next renewal</span><strong>{item.nextRenewalDate.slice(0,10)}</strong></div>
        <div><span>Reminder</span><strong>{item.remindDaysBefore} days before</strong></div>
        {item.paymentStatus&&<div><span>Payment status</span><strong>{item.paymentStatus}</strong></div>}
        {item.priceIncrease&&<div><span>Recent price change</span><strong>{money(item.priceIncrease.previousMonthlyCents,item.priceIncrease.currency)} → {money(item.priceIncrease.currentMonthlyCents,item.priceIncrease.currency)} / month (+{item.priceIncrease.increasePercent}%)</strong></div>}
        {item.cancellationUrl&&<div className="wide"><span>Cancellation link</span><a href={item.cancellationUrl} target="_blank" rel="noreferrer">Open provider cancellation page</a></div>}
        {item.notes&&<div className="wide"><span>Notes</span><strong>{item.notes}</strong></div>}
        {item.isTrial&&<div><span>Trial ends</span><strong>{item.trialEndsAt?.slice(0,10)??item.nextRenewalDate.slice(0,10)}</strong></div>}
      </div>
      {item.priceHistory&&item.priceHistory.length>0&&<><h3 className="details-history-title">Price history</h3>{item.priceHistory.map(change=><div className="details-payment" key={change.id}><span>{new Date(change.recordedAt).toLocaleDateString()} · {change.billingCycle}</span><strong>{money(change.amountCents,change.currency)}</strong></div>)}</>}
      <h3 className="details-history-title">Recent payments</h3>
      {item.paymentLogs?.length ? item.paymentLogs.map(payment=><div className="details-payment" key={payment.id}><span>{payment.paidOn.slice(0,10)}</span><strong>{money(payment.paidAmountCents,item.currency)}</strong></div>) : <div className="empty-small">No payments recorded for this subscription yet.</div>}
      <div className="modal-footer"><button className="secondary" onClick={onClose}>Close</button><button className="primary" onClick={()=>onEdit(item)}>Edit subscription</button></div>
    </section>
  </div>;
}
