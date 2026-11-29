/* DapurPresisi mobile-first SPA */
const API = "";
const store = {
  get token() { return localStorage.getItem("dp_token") || ""; },
  set token(v) { localStorage.setItem("dp_token", v); },
  get kitchen() { return localStorage.getItem("dp_kitchen") || ""; },
  set kitchen(v) { localStorage.setItem("dp_kitchen", v); },
};

async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (store.token) headers["Authorization"] = "Bearer " + store.token;
  if (opts.body && !(opts.body instanceof FormData)) { headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(opts.body); }
  const res = await fetch(API + path, { ...opts, headers });
  if (res.status === 401) { logout(); throw new Error("Not authenticated"); }
  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) throw new Error((data && data.detail) ? (typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail)) : ("HTTP " + res.status));
  return data;
}

const $ = (sel) => document.querySelector(sel);
const view = () => $("#view");
const fmtRp = (n) => (store.kitchenCurrency || "Rp") + " " + Math.round(n || 0).toLocaleString();
async function downloadWithAuth(path, filename, mime) {
  const res = await fetch(API + path, { headers: { Authorization: "Bearer " + store.token } });
  if (!res.ok) { alert("Download failed: " + res.status); return; }
  const blob = await res.blob(); const url = URL.createObjectURL(new Blob([blob], { type: mime }));
  const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };
const today = () => new Date().toISOString().slice(0, 10);

function navTo(name) {
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("active", b.dataset.nav === name));
  ({ dashboard, plan, log, menu, orders, results, settings }[name] || dashboard)();
}

// ---------- Auth ----------
async function showLogin() {
  $("#nav").classList.add("hidden"); $("#logoutBtn").classList.add("hidden");
  view().innerHTML = `
    <h1>DapurPresisi</h1>
    <div class="card">
      <div class="muted">Kitchen production planning</div>
      <label>Kitchen name</label><input id="kitchen" placeholder="e.g. Warung Ibu" value="${store.kitchen || ""}" />
      <label>Email or phone</label><input id="ident" placeholder="you@example.com or 0812..." />
      <label>Password</label><input id="pass" type="password" placeholder="••••••" />
      <button class="btn" id="loginBtn">Login</button>
      <button class="btn secondary" id="regBtn">Register new kitchen</button>
      <div id="authMsg" class="warn hidden"></div>
    </div>`;
  $("#loginBtn").onclick = () => authAction("login");
  $("#regBtn").onclick = () => authAction("register");
}
async function authAction(kind) {
  const kitchen = $("#kitchen").value.trim(), ident = $("#ident").value.trim(), password = $("#pass").value;
  try {
    let res;
    if (kind === "register") {
      const body = { kitchen_name: kitchen, password, name: kitchen };
      if (ident.includes("@")) body.email = ident; else body.phone = ident;
      res = await api("/auth/register", { method: "POST", body });
    } else {
      const body = { kitchen_name: kitchen, password };
      if (ident.includes("@")) body.email = ident; else body.phone = ident;
      res = await api("/auth/login", { method: "POST", body });
    }
    store.token = res.access_token; store.kitchen = kitchen;
    await loadKitchen();
    $("#nav").classList.remove("hidden"); $("#logoutBtn").classList.remove("hidden");
    navTo("dashboard");
  } catch (e) { const m = $("#authMsg"); m.textContent = e.message; m.classList.remove("hidden"); }
}
async function loadKitchen() { try { const k = await api("/auth/kitchen"); store.kitchenCurrency = k.currency; } catch {} }
function logout() { store.token = ""; showLogin(); }

// ---------- Dashboard ----------
async function dashboard() {
  view().innerHTML = `<h1>Home</h1><div id="dash"><p class="muted">Loading…</p></div>`;
  let summary = {};
  try { summary = await api(`/results/summary?date_from=${daysAgo(6)}&date_to=${today()}`); } catch {}
  const planStatus = "pending"; // placeholder; plan screen computes live
  $("#dash").innerHTML = `
    <div class="row">
      <div class="stat"><div class="n">${planStatus}</div><div class="l">Plan for tomorrow</div></div>
      <div class="stat"><div class="n">${today()}</div><div class="l">Today</div></div>
    </div>
    <h2>This week</h2>
    <div class="row">
      <div class="stat"><div class="n">${((summary.leftover_pct || 0) * 100).toFixed(1)}%</div><div class="l">Leftover %</div></div>
      <div class="stat"><div class="n">${fmtRp(summary.estimated_cost_avoided || 0)}</div><div class="l">Cost avoided</div></div>
      <div class="stat"><div class="n">${summary.stockouts || 0}</div><div class="l">Stockouts</div></div>
    </div>
    <div class="two-btn" style="margin-top:16px">
      <button class="btn big" id="goPlan">Tomorrow's Plan</button>
      <button class="btn big secondary" id="goLog">Log Today</button>
    </div>`;
  $("#goPlan").onclick = () => navTo("plan");
  $("#goLog").onclick = () => navTo("log");
}
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

// ---------- Menu ----------
async function menu() {
  view().innerHTML = `<h1>Menu</h1><div id="list"></div>
    <div class="card"><h2>Add dish</h2>
      <label>Name</label><input id="mName" />
      <label>Recipe / ingredients</label><textarea id="mRecipe" rows="2"></textarea>
      <div class="grid2"><div><label>Cost per portion</label><input id="mCost" type="number" value="0" /></div>
      <div><label>Minimum batch</label><input id="mBatch" type="number" value="1" min="1" /></div></div>
      <label class="toggle"><input type="checkbox" id="mTrends" style="width:auto" /> Track search/social trends for this dish</label>
      <label>Trend keyword (optional)</label><input id="mKw" placeholder="defaults to dish name" />
      <button class="btn" id="addDish">Add dish</button>
    </div>`;
  $("#addDish").onclick = async () => {
    await api("/menu", { method: "POST", body: { name: $("#mName").value, recipe: $("#mRecipe").value,
      cost_per_portion: +$("#mCost").value || 0, min_batch: +$("#mBatch").value || 1,
      track_trends: $("#mTrends").checked, trend_keyword: $("#mKw").value || null } });
    menu();
  };
  const items = await api("/menu");
  $("#list").innerHTML = items.map(m => `
    <div class="card"><div class="kv"><b>${m.name}</b><span class="muted">${fmtRp(m.cost_per_portion)} · batch ${m.min_batch}</span></div>
      <div class="muted small">${m.recipe || ""}</div>
      ${m.track_trends ? `<div class="badge ml">trends: ${m.trend_keyword || m.name}</div>` : ""}
      <button class="btn secondary small" data-del="${m.id}">Remove</button></div>`).join("") || `<p class="muted">No dishes yet.</p>`;
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { await api("/menu/" + b.dataset.del, { method: "DELETE" }); menu(); });
}

// ---------- Orders ----------
async function orders() {
  const items = await api("/menu");
  view().innerHTML = `<h1>Confirmed orders</h1>
    <div class="card">
      <label>Date</label><input id="oDate" type="date" value="${tomorrow()}" />
      <label>Dish</label><select id="oItem">${items.map(m => `<option value="${m.id}">${m.name}</option>`).join("")}</select>
      <label>Quantity</label><input id="oQty" type="number" value="1" min="0" />
      <label>Customer (optional)</label><input id="oCust" />
      <label>Note (optional)</label><input id="oNote" />
      <button class="btn" id="addOrder">Add order</button>
    </div>
    <h2>Totals for date</h2><div id="totals"></div>`;
  const refreshTotals = async () => {
    const d = $("#oDate").value; const t = await api("/orders/totals?date=" + d);
    $("#totals").innerHTML = t.map(x => `<div class="kv"><span>${x.menu_item_name}</span><b>${x.total_qty}</b></div>`).join("") || `<p class="muted">None.</p>`;
  };
  $("#oDate").onchange = refreshTotals; refreshTotals();
  $("#addOrder").onclick = async () => {
    await api("/orders", { method: "POST", body: { menu_item_id: +$("#oItem").value, date: $("#oDate").value, qty: +$("#oQty").value || 0, customer: $("#oCust").value || null, note: $("#oNote").value || null } });
    refreshTotals();
  };
}

// ---------- Tomorrow's Plan ----------
async function plan() {
  view().innerHTML = `<h1>Tomorrow's Plan</h1>
    <div class="card"><label>Date</label><input id="pDate" type="date" value="${tomorrow()}" /></div>
    <div id="cards"><p class="muted">Loading…</p></div>
    <button class="btn big" id="approve">Approve Plan</button>`;
  const load = async () => {
    const d = $("#pDate").value;
    const p = await api("/plan/" + d);
    window._plan = p;
    $("#cards").innerHTML = p.cards.map(c => `
      <div class="card" data-item="${c.menu_item_id}">
        <div class="kv"><b>${c.menu_item_name}</b><span class="badge ${c.confidence}">${c.confidence}</span></div>
        <div class="kv"><span class="muted">Confirmed orders</span><span>${c.confirmed_orders}</span></div>
        <div class="kv"><span class="muted">Estimated extra demand</span><span>${c.estimated_extra}</span></div>
        <div class="kv"><span class="muted">Buffer</span><span>${c.buffer_qty}</span></div>
        <div class="kv"><span class="muted">Recommended</span><b>${c.recommended}</b></div>
        ${c.trend_velocity != null ? `<div class="kv"><span class="muted">Trend velocity</span><span>${c.trend_velocity}x</span></div>` : ""}
        <div class="stepper">
          <button data-step="-1">−</button><input class="qty" type="number" value="${c.recommended}" /><button data-step="1">+</button>
        </div>
        <div class="muted small">Reason: ${c.reason} <span class="badge ${c.engine === 'ml' ? 'ml' : ''}">${c.engine}</span></div>
        <button class="btn secondary small" data-save="${c.menu_item_id}">Save edit</button>
      </div>`).join("") || `<p class="muted">No active dishes.</p>`;
    document.querySelectorAll(".stepper button").forEach(b => b.onclick = () => { const inp = b.parentElement.querySelector(".qty"); inp.value = Math.max(0, (+inp.value || 0) + (+b.dataset.step)); });
    document.querySelectorAll("[data-save]").forEach(b => b.onclick = async () => {
      const card = b.closest(".card"); const qty = +card.querySelector(".qty").value || 0;
      const reason = await askReason();
      await api("/plan/override", { method: "POST", body: { menu_item_id: +b.dataset.save, final_qty: qty, reason, date: $("#pDate").value } });
      b.textContent = "Saved ✓";
    });
  };
  $("#pDate").onchange = load; await load();
  $("#approve").onclick = async () => { await api("/plan/" + $("#pDate").value + "/approve", { method: "POST" }); alert("Plan approved"); };
}
function askReason() {
  const r = prompt("Reason? event / rain / promo / other", "other");
  return ["event", "rain", "promo", "other"].includes(r) ? r : "other";
}

// ---------- Log Today ----------
async function log() {
  const items = await api("/menu");
  view().innerHTML = `<h1>Log Today</h1>
    <div class="card"><label>Date</label><input id="lDate" type="date" value="${today()}" /></div>
    <div id="rows"></div><div id="warn"></div><button class="btn big" id="submitLog">Submit</button>`;
  $("#rows").innerHTML = items.map(m => `
    <div class="card" data-item="${m.id}"><b>${m.name}</b>
      <div class="grid2">
        <div><label>Produced</label><input class="p" type="number" value="0" min="0" /></div>
        <div><label>Sold</label><input class="s" type="number" value="0" min="0" /></div>
        <div><label>Leftover</label><input class="l" type="number" value="0" min="0" /></div>
        <div class="toggle"><input type="checkbox" class="so" style="width:auto" /><label style="margin:0">Sold out?</label></div>
      </div>
      <label>Sold out at</label><input class="sot" type="time" />
    </div>`).join("") || `<p class="muted">Add dishes first.</p>`;
  $("#submitLog").onclick = async () => {
    const entries = [...document.querySelectorAll("#rows .card")].map(c => ({
      menu_item_id: +c.dataset.item, produced: +c.querySelector(".p").value || 0, sold: +c.querySelector(".s").value || 0,
      leftover: +c.querySelector(".l").value || 0, sold_out_flag: c.querySelector(".so").checked, sold_out_time: c.querySelector(".sot").value || null,
    }));
    const res = await api("/logs", { method: "POST", body: { date: $("#lDate").value, entries } });
    $("#warn").innerHTML = (res.warnings || []).map(w => `<div class="warn">${w.message}</div>`).join("") || `<div class="warn" style="background:#e6f4ea;color:var(--green-d)">Saved ${res.saved} — Sold + Leftover matches Produced.</div>`;
  };
}

// ---------- Results ----------
async function results() {
  view().innerHTML = `<h1>Results</h1><div id="r"><p class="muted">Loading…</p></div>`;
  const from = daysAgo(6), to = today();
  const [sum, ts, dishes] = await Promise.all([
    api(`/results/summary?date_from=${from}&date_to=${to}`),
    api(`/results/leftover-timeseries?date_from=${daysAgo(30)}&date_to=${to}`),
    api(`/results/by-dish?date_from=${from}&date_to=${to}`),
  ]);
  const maxpct = Math.max(0.01, ...ts.map(t => t.leftover_pct));
  $("#r").innerHTML = `
    <div class="row">
      <div class="stat"><div class="n">${(sum.leftover_pct * 100).toFixed(1)}%</div><div class="l">Leftover %</div></div>
      <div class="stat"><div class="n">${fmtRp(sum.estimated_cost_avoided)}</div><div class="l">Cost avoided</div></div>
      <div class="stat"><div class="n">${sum.stockouts}</div><div class="l">Stockouts</div></div>
      <div class="stat"><div class="n">${(sum.completeness_pct * 100).toFixed(0)}%</div><div class="l">Complete logs</div></div>
    </div>
    <h2>Leftover % over time</h2><div class="card">${ts.map(t => `<div class="kv"><span class="muted small">${t.date}</span><div class="bar" style="flex:1"><span style="width:${(t.leftover_pct / maxpct * 100).toFixed(0)}%"></span></div><b>${(t.leftover_pct * 100).toFixed(0)}%</b></div>`).join("") || `<p class="muted">No data.</p>`}</div>
    <h2>Most overproduced</h2><div class="card"><table><tr><th>Dish</th><th>Leftover</th><th>%</th></tr>${dishes.map(d => `<tr><td>${d.menu_item_name}</td><td>${d.total_leftover}</td><td>${(d.leftover_pct * 100).toFixed(0)}%</td></tr>`).join("") || `<tr><td colspan=3 class=muted>No data.</td></tr>`}</table></div>
    <button class="btn secondary" id="exportCsv">Export weekly CSV</button>
    <button class="btn secondary" id="exportPdf">Export weekly PDF</button>`;
  $("#exportCsv").onclick = () => downloadWithAuth(`/results/export.csv?date_from=${from}&date_to=${to}`, "dapurpresisi_weekly.csv", "text/csv");
  $("#exportPdf").onclick = () => downloadWithAuth(`/results/export.pdf?date_from=${from}&date_to=${to}`, "dapurpresisi_weekly.pdf", "application/pdf");
}

// ---------- Settings ----------
async function settings() {
  const k = await api("/kitchen");
  view().innerHTML = `<h1>Settings</h1>
    <div class="card"><h2>Kitchen</h2>
      <label>Buffer percentage</label><input id="sBuffer" type="number" step="0.01" min="0" max="1" value="${k.buffer_pct}" />
      <label>Operating days (0=Mon … 6=Sun, comma)</label><input id="sDays" value="${k.operating_days}" />
      <label>Currency</label><input id="sCur" value="${k.currency}" />
      <button class="btn" id="saveSettings">Save</button>
    </div>
    <div class="card"><h2>CSV import</h2>
      <p class="muted small">menu.csv · daily-logs.csv · orders.csv</p>
      <input type="file" id="csvFile" accept=".csv" />
      <select id="csvKind"><option value="menu">Menu</option><option value="daily-logs">Daily logs</option><option value="orders">Orders</option></select>
      <button class="btn secondary" id="csvImport">Import CSV</button><div id="csvMsg"></div>
    </div>
    <div class="card"><h2>Machine learning</h2><div id="mlStatus" class="muted small">…</div>
      <button class="btn secondary" id="trainMl">Retrain ML</button></div>
    <div class="card"><h2>Trends</h2><button class="btn secondary" id="refreshTrends">Scrape trends now</button><div id="trendMsg" class="muted small"></div></div>`;
  $("#saveSettings").onclick = async () => { await api("/kitchen", { method: "PATCH", body: { buffer_pct: +$("#sBuffer").value, operating_days: $("#sDays").value, currency: $("#sCur").value } }); store.kitchenCurrency = $("#sCur").value; };
  $("#csvImport").onclick = async () => {
    const f = $("#csvFile").files[0]; if (!f) return;
    const fd = new FormData(); fd.append("file", f);
    try { const r = await api("/imports/" + $("#csvKind").value, { method: "POST", body: fd }); $("#csvMsg").innerHTML = `<div class="warn" style="background:#e6f4ea;color:var(--green-d)">Imported ${r.imported}, skipped ${r.skipped}</div>`; }
    catch (e) { $("#csvMsg").innerHTML = `<div class="warn">${e.message}</div>`; }
  };
  $("#trainMl").onclick = async () => { const s = await api("/ml/train", { method: "POST" }); $("#mlStatus").textContent = JSON.stringify(s.metrics || s, null, 1); };
  $("#refreshTrends").onclick = async () => { $("#trendMsg").textContent = "Scraping…"; const r = await api("/trends/refresh", { method: "POST" }); $("#trendMsg").textContent = `Refreshed ${r.results.length} source(s) for ${r.items} dish(es).`; };
  try { const s = await api("/ml/status"); $("#mlStatus").textContent = `engine=${s.engine_in_use} active=${s.active} samples=${s.n_samples} version=${s.version ?? "-"}`; } catch {}
}

// ---------- boot ----------
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => navTo(b.dataset.nav));
$("#logoutBtn").onclick = logout;
(async () => {
  if (store.token) { await loadKitchen(); $("#nav").classList.remove("hidden"); $("#logoutBtn").classList.remove("hidden"); navTo("dashboard"); }
  else showLogin();
})();
