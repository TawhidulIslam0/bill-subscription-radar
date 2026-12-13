import { useEffect, useMemo, useState } from "react";
import { Activity, Bell, CalendarDays, Check, ChevronDown, CircleDollarSign, Clock3, CreditCard, FileUp, LayoutDashboard, LogOut, Plus, Search, Settings2, ShieldCheck, Sparkles, Trash2, X } from "lucide-react";
import { api } from "./api";
import type { Subscription, User, Cycle, Status } from "./types";

const templates = [
  { name: "Netflix", category: "streaming", cycle: "monthly", amount: 15.49, currency: "USD" },
  { name: "Spotify", category: "music", cycle: "monthly", amount: 11.99, currency: "USD" },
  { name: "iCloud", category: "cloud", cycle: "monthly", amount: 2.99, currency: "USD" },
  { name: "Prime", category: "shopping", cycle: "annual", amount: 139, currency: "USD" },
  { name: "ChatGPT", category: "software", cycle: "monthly", amount: 20, currency: "USD" },
  { name: "Gym membership", category: "fitness", cycle: "monthly", amount: 45, currency: "USD" }
] as const;

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const daysLeft = (date: string) => Math.ceil((new Date(`${date}T00:00:00`).getTime() - new Date(`${today()}T00:00:00`).getTime()) / 86400000);
const money = (cents: number, currency: string) => new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);
const monthly = (s: Subscription) => Math.round(s.amountCents * (s.billingCycle === "weekly" ? 52 / 12 : s.billingCycle === "quarterly" ? 1 / 3 : s.billingCycle === "annual" ? 1 / 12 : 1));

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<Subscription[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [activeTab, setActiveTab] = useState("Overview");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [toast, setToast] = useState("");

  const refresh = async () => {
    const [list, stats] = await Promise.all([api.list(), api.summary()]);
    setItems(list.subscriptions); setSummary(stats);
  };
  useEffect(() => {
    api.me().then(async r => { setUser(r.user); await refresh(); }).catch(() => {}).finally(() => setLoading(false));
  }, []);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };
  const visible = useMemo(() => items.filter(s => `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase())), [items, search]);
  const active = items.filter(s => s.status === "active");
  const trialCount = active.filter(s => s.isTrial).length;
  const dueSoon = active.filter(s => daysLeft(s.nextRenewalDate) >= 0 && daysLeft(s.nextRenewalDate) <= 7);

  async function submitAuth(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const form = new FormData(e.currentTarget);
    try {
      const result = authMode === "login"
        ? await api.login(String(form.get("email")), String(form.get("password")))
        : await api.register({ email: String(form.get("email")), password: String(form.get("password")), defaultCurrency: String(form.get("currency") || "USD"), leadDaysDefault: 3 });
      setUser(result.user); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to authenticate."); }
  }
  async function logout() { await api.logout(); setUser(null); setItems([]); setSummary(null); }
  async function saveSubscription(payload: any) {
    try {
      if (editing) await api.update(editing.id, payload); else await api.create(payload);
      await refresh(); setShowForm(false); setEditing(null); notify(editing ? "Subscription updated" : "Subscription added");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save."); }
  }
  async function markPaid(s: Subscription) {
    try { await api.renew(s.id); await refresh(); notify(`${s.name} marked as paid`); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not record payment."); }
  }
  async function changeStatus(s: Subscription, status: Status) {
    try { await api.update(s.id, { status }); await refresh(); notify(`${s.name} updated`); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update."); }
  }
  async function deleteItem(s: Subscription) {
    if (!window.confirm(`Permanently delete ${s.name} and its payment history?`)) return;
    await api.remove(s.id); await refresh(); notify("Subscription deleted");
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
      <span className="eyebrow">WELCOME {authMode === "login" ? "BACK" : "ABOARD"}</span>
      <h2>{authMode === "login" ? "Sign in to Radar" : "Create your account"}</h2>
      <p className="muted">Keep your recurring spending organized and predictable.</p>
      <label>Email address<input name="email" type="email" placeholder="you@example.com" required /></label>
      <label>Password<input name="password" type="password" minLength={8} placeholder="At least 8 characters" required /></label>
      {authMode === "register" && <label>Default currency<select name="currency"><option>USD</option><option>CAD</option><option>EUR</option><option>GBP</option><option>AUD</option></select></label>}
      {error && <div className="error">{error}</div>}
      <button className="primary full">{authMode === "login" ? "Sign in" : "Create account"} <span>→</span></button>
      <p className="switch-auth">{authMode === "login" ? "New to Radar?" : "Already have an account?"} <button type="button" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setError(""); }}>{authMode === "login" ? "Create an account" : "Sign in"}</button></p>
      <div className="privacy-note"><ShieldCheck size={15} /> Your data stays yours. We never ask for bank credentials.</div>
    </form></section>
  </main>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Activity /></div><span>radar<span className="brand-dot">.</span></span></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>
        {[["Overview", LayoutDashboard], ["Subscriptions", CreditCard], ["Reminders", Bell], ["Activity", Activity]].map(([label, Icon]: any) =>
          <button key={label} className={`nav-item ${activeTab === label ? "selected" : ""}`} onClick={() => setActiveTab(label)}><Icon size={18} />{label}{label === "Reminders" && dueSoon.length > 0 && <b>{dueSoon.length}</b>}</button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="privacy-card"><ShieldCheck size={18} /><strong>Privacy first</strong><p>No bank linking. No transaction tracking. Just your data, your way.</p></div>
        <button className="profile" onClick={logout}><div className="avatar">{user.email[0].toUpperCase()}</div><span><strong>{user.email}</strong><small>Personal workspace</small></span><LogOut size={16} /></button>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="crumb-slash">/</span><strong>{activeTab}</strong></div><div className="top-actions"><span className="today-label"><CalendarDays size={15} /> {new Date().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span><button className="primary compact" onClick={() => { setEditing(null); setShowForm(true); }}><Plus size={17} /> Add bill</button></div></header>
      <div className="page-content">
        {error && <div className="error-banner">{error}<button onClick={() => setError("")}><X size={15}/></button></div>}
        {activeTab === "Overview" && <>
          <div className="page-heading"><div><span className="eyebrow">YOUR FINANCIAL SNAPSHOT</span><h1>Good to see you.</h1><p>Here's what's happening with your recurring expenses.</p></div><button className="secondary" onClick={() => setShowForm(true)}><Plus size={16}/> Add subscription</button></div>
          <div className="stat-grid">
            <Stat icon={<CircleDollarSign />} label="Monthly equivalent" value={summary ? Object.entries(summary.byCurrency).map(([c,v]: any) => money(v.monthlyCents,c)).join(" · ") || "$0.00" : "—"} hint="Across active subscriptions" />
            <Stat icon={<Activity />} label="Annual projection" value={summary ? Object.entries(summary.byCurrency).map(([c,v]: any) => money(v.annualCents,c)).join(" · ") || "$0.00" : "—"} hint="Estimated recurring spend" />
            <Stat icon={<CalendarDays />} label="Due in 7 days" value={String(dueSoon.length).padStart(2,"0")} hint="Upcoming renewals" />
            <Stat icon={<Sparkles />} label="Active free trials" value={String(trialCount).padStart(2,"0")} hint="Keep an eye on these" />
          </div>
          <div className="content-grid">
            <section className="panel upcoming-panel"><div className="panel-head"><div><h3>Coming up next</h3><p>Your next scheduled renewals</p></div><button className="text-button" onClick={() => setActiveTab("Subscriptions")}>View all →</button></div>
              {active.slice(0,5).length ? active.slice(0,5).map(s => <SubscriptionRow key={s.id} item={s} onPaid={markPaid} onEdit={x => {setEditing(x);setShowForm(true);}} />) : <Empty onAdd={() => setShowForm(true)} />}
            </section>
            <section className="panel spend-panel"><div className="panel-head"><div><h3>Spend by category</h3><p>Monthly equivalent</p></div><span className="panel-icon"><Activity size={17}/></span></div>
              {summary && Object.entries(summary.byCurrency).length ? Object.entries(summary.byCurrency).map(([currency, data]: any) => <div key={currency}><div className="currency-label">{currency}</div>{Object.entries(data.categories).sort((a:any,b:any)=>b[1]-a[1]).map(([cat,val]: any) => {
                const max = Math.max(...Object.values(data.categories) as number[]);
                return <div className="category-line" key={cat}><div><span>{cat}</span><strong>{money(val,currency)}</strong></div><div className="bar-track"><div className="bar-fill" style={{width:`${Math.max(3, val/max*100)}%`}}/></div></div>;
              })}</div>) : <div className="empty-small">Add a bill to see your category breakdown.</div>}
            </section>
          </div>
          <section className="panel trial-panel"><div className="trial-icon"><Clock3 /></div><div className="trial-copy"><strong>Don't let a free trial turn into a surprise charge.</strong><p>{trialCount ? `You have ${trialCount} active trial${trialCount===1?"":"s"} to keep on your radar.` : "Mark new subscriptions as trials and we'll keep their countdown visible."}</p></div><button className="secondary" onClick={() => setActiveTab("Subscriptions")}>Review trials</button></section>
        </>}
        {activeTab === "Subscriptions" && <><div className="page-heading"><div><span className="eyebrow">YOUR RECURRING COMMITMENTS</span><h1>Subscriptions & bills</h1><p>Every recurring charge, organized in one place.</p></div><button className="primary" onClick={() => {setEditing(null);setShowForm(true);}}><Plus size={16}/> Add bill</button></div>
          <div className="toolbar"><div className="search-box"><Search size={17}/><input placeholder="Search bills or categories…" value={search} onChange={e=>setSearch(e.target.value)}/></div><span className="result-count">{visible.length} items</span></div>
          <div className="subscription-list">{visible.map(s => <SubscriptionCard key={s.id} item={s} onPaid={markPaid} onEdit={x=>{setEditing(x);setShowForm(true);}} onDelete={deleteItem} onStatus={changeStatus}/>)}
            {!visible.length && <Empty onAdd={()=>setShowForm(true)}/>}</div>
        </>}
        {activeTab === "Reminders" && <><div className="page-heading"><div><span className="eyebrow">STAY ONE STEP AHEAD</span><h1>Renewal radar</h1><p>Upcoming charges and trial deadlines that deserve your attention.</p></div></div>
          <div className="reminder-list">{active.filter(s=>daysLeft(s.nextRenewalDate)<=30).map(s=><div className="reminder-row" key={s.id}><div className="reminder-date"><strong>{daysLeft(s.nextRenewalDate)}</strong><small>days</small></div><div className="reminder-info"><strong>{s.name}</strong><span>{s.isTrial?"Free trial ends":"Renews"} · {s.nextRenewalDate.slice(0,10)}</span></div><strong>{money(s.amountCents,s.currency)}</strong></div>)}
            {!active.some(s=>daysLeft(s.nextRenewalDate)<=30) && <Empty onAdd={()=>setShowForm(true)}/>}</div>
        </>}
        {activeTab === "Activity" && <><div className="page-heading"><div><span className="eyebrow">PAYMENT HISTORY</span><h1>Activity</h1><p>A record of payments you've marked as paid.</p></div></div>
          <div className="panel history-panel">{summary?.paymentHistory?.length ? summary.paymentHistory.map((p:any)=><div className="history-row" key={p.id}><div className="history-check"><Check size={16}/></div><div><strong>{p.subscription.name}</strong><small>{p.paidOn.slice(0,10)}</small></div><b>{money(p.paidAmountCents,p.subscription.currency)}</b></div>) : <div className="empty-small">No payments recorded yet. Use “Mark paid” on a bill to build your history.</div>}</div>
        </>}
      </div>
    </main>
    {showForm && <SubscriptionModal initial={editing} defaultCurrency={user.defaultCurrency} leadDays={user.leadDaysDefault} onClose={()=>{setShowForm(false);setEditing(null);}} onSave={saveSubscription}/>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>;
}

function Stat({icon,label,value,hint}:any){return <div className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span><span className="stat-hint">{hint}</span></div><label>{label}</label><strong>{value}</strong></div>}
function Empty({onAdd}:any){return <div className="empty-state"><div className="empty-illustration"><CreditCard/></div><strong>Nothing on the radar yet</strong><p>Add your first recurring bill to start tracking renewals.</p><button className="secondary" onClick={onAdd}><Plus size={15}/> Add your first bill</button></div>}
function SubscriptionRow({item,onPaid,onEdit}:any){return <div className="upcoming-row"><div className="service-avatar">{item.name.slice(0,1).toUpperCase()}</div><div className="service-meta"><strong>{item.name}{item.isTrial&&<span className="trial-tag">TRIAL · {daysLeft(item.trialEndsAt||item.nextRenewalDate)}D</span>}</strong><small>{item.category} · {item.billingCycle}</small></div><div className="service-date"><strong>{item.nextRenewalDate.slice(0,10)}</strong><small>{daysLeft(item.nextRenewalDate)} days left</small></div><strong className="service-price">{money(item.amountCents,item.currency)}</strong><button className="icon-button" title="Edit" onClick={()=>onEdit(item)}><Settings2 size={16}/></button></div>}
function SubscriptionCard({item,onPaid,onEdit,onDelete,onStatus}:any){const left=daysLeft(item.nextRenewalDate);return <article className="subscription-card"><div className="service-avatar large">{item.name.slice(0,1).toUpperCase()}</div><div className="subscription-main"><div className="subscription-title"><h3>{item.name}</h3>{item.isTrial&&<span className="trial-tag">FREE TRIAL · {daysLeft(item.trialEndsAt||item.nextRenewalDate)} DAYS LEFT</span>}<span className={`status-pill ${item.status}`}>{item.status}</span></div><p>{item.category} <span>·</span> {item.billingCycle} billing <span>·</span> Reminder {item.remindDaysBefore} days before</p><div className="subscription-date"><CalendarDays size={14}/> Next {item.isTrial?"trial deadline":"renewal"}: <strong>{item.nextRenewalDate.slice(0,10)}</strong> <span>({left<0?"overdue":`${left} days`})</span></div></div><div className="subscription-price"><strong>{money(item.amountCents,item.currency)}</strong><small>per {item.billingCycle.replace("annual","year").replace("monthly","month").replace("weekly","week").replace("quarterly","quarter")}</small></div><div className="card-actions">{item.status==="active"&&<button className="primary small" onClick={()=>onPaid(item)}><Check size={14}/> Mark paid</button>}<button className="icon-button" onClick={()=>onEdit(item)} title="Edit"><Settings2 size={17}/></button><button className="icon-button danger" onClick={()=>onDelete(item)} title="Delete"><Trash2 size={16}/></button><select aria-label="Change status" value={item.status} onChange={e=>onStatus(item,e.target.value)}><option value="active">Active</option><option value="paused">Paused</option><option value="canceled">Canceled</option></select></div></article>}
function SubscriptionModal({initial,defaultCurrency,leadDays,onClose,onSave}:any){
  const [trial,setTrial]=useState(Boolean(initial?.isTrial));
  const [cycle,setCycle]=useState<Cycle>(initial?.billingCycle||"monthly");
  const [template,setTemplate]=useState("");
  const [formError,setFormError]=useState("");
  const [name,setName]=useState(initial?.name||"");
  const [amount,setAmount]=useState(initial?(initial.amountCents/100).toFixed(2):"");
  const [currency,setCurrency]=useState(initial?.currency||defaultCurrency);
  const [category,setCategory]=useState(initial?.category||"other");
  const [renewal,setRenewal]=useState(initial?.nextRenewalDate?.slice(0,10)||addDays(30));
  const [trialEnd,setTrialEnd]=useState(initial?.trialEndsAt?.slice(0,10)||addDays(7));
  const [remind,setRemind]=useState(String(initial?.remindDaysBefore??leadDays));
  function applyTemplate(value:string){setTemplate(value);const t=templates.find(x=>x.name===value);if(t){setName(t.name);setCategory(t.category);setCycle(t.cycle as Cycle);setAmount(String(t.amount));setCurrency(t.currency);}}
  function toggleTrial(value:boolean){setTrial(value);if(value){setTrialEnd(addDays(7));setRenewal(addDays(7));setRemind("2");}}
  async function submit(e:React.FormEvent){e.preventDefault();setFormError("");const parsed=Number(amount);if(!name.trim()||!Number.isFinite(parsed)||parsed<0){setFormError("Enter a name and a valid amount.");return;}await onSave({name:name.trim(),category,amountCents:Math.round(parsed*100),currency,billingCycle:cycle,isTrial:trial,trialEndsAt:trial?trialEnd:null,nextRenewalDate:trial?trialEnd:renewal,remindDaysBefore:Number(remind),status:initial?.status||"active"});}
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><form className="modal" onSubmit={submit}><div className="modal-head"><div><span className="eyebrow">{initial?"UPDATE DETAILS":"QUICK ADD"}</span><h2>{initial?"Edit subscription":"Add a bill or subscription"}</h2></div><button type="button" className="icon-button" onClick={onClose}><X/></button></div>
    {!initial&&<label className="template-select"><Sparkles size={16}/><select value={template} onChange={e=>applyTemplate(e.target.value)}><option value="">Quick-add a popular service…</option>{templates.map(t=><option key={t.name}>{t.name}</option>)}</select></label>}
    <div className="form-grid"><label className="wide">Name<input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Netflix" required maxLength={100}/></label>
      <label>Amount<input type="number" step="0.01" min="0" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" required/></label>
      <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}>{["USD","CAD","EUR","GBP","AUD","JPY"].map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{["streaming","music","software","cloud","shopping","fitness","utilities","insurance","housing","education","other"].map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Billing cycle<select value={cycle} onChange={e=>setCycle(e.target.value as Cycle)}>{["weekly","monthly","quarterly","annual"].map(c=><option key={c}>{c}</option>)}</select></label>
      <label className="wide">Next renewal date<input type="date" value={renewal} onChange={e=>setRenewal(e.target.value)} required/></label>
      <label>Remind me<input type="number" min="0" max="60" value={remind} onChange={e=>setRemind(e.target.value)} required/></label>
      <div className="trial-toggle"><label><input type="checkbox" checked={trial} onChange={e=>toggleTrial(e.target.checked)}/> This is a free trial</label>{trial&&<span>48-hour early reminder</span>}</div>
      {trial&&<label className="wide">Trial ends on<input type="date" value={trialEnd} onChange={e=>{setTrialEnd(e.target.value);setRenewal(e.target.value);}} required/></label>}
    </div>
    {formError&&<div className="error">{formError}</div>}
    <div className="modal-footer"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">{initial?"Save changes":"Add to radar"} <span>→</span></button></div>
  </form></div>;
}
