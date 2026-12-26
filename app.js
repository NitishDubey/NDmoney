// The Books app: the mock-up's screens, filled from the finance server's API.
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const R = n => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
const L = n => { const a = Math.abs(n); return (n < 0 ? '−' : '') + '₹' + (a >= 1e5 ? (a / 1e5).toFixed(a >= 1e7 ? 0 : 1) + 'L' : Math.round(a).toLocaleString('en-IN')); };
const money = v => v === null || v === undefined ? '<span class="pending">pending</span>' : typeof v === 'number' ? R(v) : esc(v);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mname = m => MON[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
const dshort = d => +d.slice(8) + ' ' + MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
const TABS = [['overview', 'Overview'], ['transactions', 'Transactions'], ['income', 'Income statement'], ['balance', 'Balance sheet'], ['cashflow', 'Cash flow']];
// category -> [icon, colour] for the row dots (the mock-up's look)
const CAT = {
  'Salary': ['💼', '#3ddc97'], 'Freelance': ['💼', '#3ddc97'], 'Government Scheme': ['🏛️', '#3ddc97'], 'Interest': ['💰', '#3ddc97'],
  'Loan Interest': ['💰', '#3ddc97'], 'Agriculture': ['🌾', '#3ddc97'], 'Cashback': ['↩️', '#3ddc97'], 'Reimbursement': ['↩️', '#3ddc97'],
  'Food & Dining': ['🍽️', '#ff9f6b'], 'Groceries': ['🛒', '#3ddc97'], 'Shopping': ['🛍️', '#ff7ab6'], 'Personal Care': ['💇', '#ff7ab6'],
  'Travel': ['🚕', '#38bdf8'], 'Bill/Online Payment': ['💡', '#ffb547'], 'Utilities': ['💡', '#ffb547'], 'Rent': ['🏠', '#ffb547'],
  'General Insurance': ['🛡️', '#ffb547'], 'Medical': ['💊', '#ff6b7a'], 'Education': ['🎓', '#8b96ff'], 'Family Transfer': ['👪', '#b18cff'],
  'Gift': ['🎁', '#b18cff'], 'UPI Person': ['👤', '#8b96ff'], 'NEFT/IMPS': ['🏦', '#8b96ff'], 'Bank Transfer (Other)': ['🏦', '#8b96ff'],
  'ATM Cash': ['💵', '#9aa3b3'], 'Cash Deposit': ['💵', '#9aa3b3'], 'UPI Merchant': ['🏪', '#ff9f6b'], 'UPI Other': ['📲', '#9aa3b3'],
  'Card Swipe (Other)': ['💳', '#ff9f6b'], 'Bank Charges': ['🧾', '#9aa3b3'], 'Crypto': ['🪙', '#ffb547'], 'Investment': ['📈', '#ff7ab6'],
  'Insurance': ['🛡️', '#2dd4bf'], 'Loan Given': ['⏳', '#ffb547'], 'Loan Repayment': ['↩️', '#3ddc97'], 'Property Sale': ['🏡', '#a78bfa'],
  'Self Transfer': ['🔁', '#9aa3b3']};
const catIcon = c => CAT[c] || (String(c).startsWith('Misc') ? ['🧾', '#9aa3b3'] : ['•', '#9aa3b3']);
const nice = s => esc(s).replace(/\b\d{4}-\d\d-\d\d\b/g, dshort);   // 2026-11-08 -> 8 Nov 2026
const wide = () => matchMedia('(min-width: 1024px)').matches;

const S = {sum: null, book: 'total', tab: 'overview', fy: null, month: '', q: '', rows: [], count: 0, editing: null};

async function api(path, opt) {
  if (window.offlineApi) return window.offlineApi(path, opt);   // read-only snapshot: answers from the decrypted file
  const r = await fetch(path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.detail || j.error || ('HTTP ' + r.status));
  return j;
}

async function load() {
  S.sum = await api('/api/books');
  if (!S.fy) S.fy = S.sum.currentFY;
  $('hello').textContent = 'Data to ' + dshort(S.sum.dataEnd);
  $('cats').innerHTML = S.sum.categories.map(c => `<option value="${esc(c)}">`).join('');
  $('sheetBook').innerHTML = S.sum.books.filter(b => b.id !== 'total').map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('') +
    '<option value="none">No book (own-account move)</option>';
  render();
}

const book = id => S.sum.books.find(b => b.id === id);
const cardValue = o => (o.valueLabel ? `<small class="vl">${esc(o.valueLabel)}</small> ` : '') + (o.value !== null && o.value !== undefined ? L(o.value) : esc(o.valueText || '—'));

function wallet() {
  $('wallet').innerHTML = S.sum.books.map(b => `<div class="wcard ${b.id === S.book ? 'on' : ''} ${b.overview.sub2 ? 'two' : ''}" style="background:${b.grad}" data-book="${b.id}">
    <div class="k">${esc(b.icon)} ${esc(b.name)}</div><div class="v">${cardValue(b.overview)}</div><div class="s">${nice(b.overview.sub)}</div>${b.overview.sub2 ? `<div class="s s2">${esc(b.overview.sub2)}</div>` : ''}
    <span class="chip">${esc(b.overview.chip)}</span></div>`).join('');
  // keep the chosen card in view with the wallet's 16px inset (scrollIntoView ignored it)
  const w = $('wallet'), on = w.querySelector('.wcard.on');
  if (on && !wide() && (on.offsetLeft - 16 < w.scrollLeft || on.offsetLeft + on.offsetWidth + 16 > w.scrollLeft + w.clientWidth))
    w.scrollTo({left: Math.max(0, on.offsetLeft - 16), behavior: 'smooth'});
  $('tabs').innerHTML = TABS.map(([k, t]) => `<b class="${k === S.tab ? 'on' : ''}" data-tab="${k}">${t}</b>`).join('');
  const showPeriod = ['transactions', 'income', 'cashflow'].includes(S.tab) || (S.tab === 'overview' && wide());
  const months = S.sum.months.filter(m => fyOf(m + '-01') === S.fy);
  $('periods').innerHTML = !showPeriod ? '' :
    `<select id="fySel" aria-label="Financial year">${S.sum.fyKeys.map(f => `<option ${f === S.fy ? 'selected' : ''} value="${f}">FY ${f}</option>`).join('')}</select>
     <select id="mSel" aria-label="Month"><option value="">Whole year</option>${months.map(m => `<option ${m === S.month ? 'selected' : ''} value="${m}">${mname(m)}</option>`).join('')}</select>`;
}
const fyOf = d => { const y = +d.slice(0, 4), m = +d.slice(5, 7), s = m >= 4 ? y : y - 1; return s + '-' + String((s + 1) % 100).padStart(2, '0'); };
const periodQS = () => S.month ? `month=${S.month}` : `fy=${S.fy}`;
const periodLabel = () => S.month ? mname(S.month) : 'FY ' + S.fy;

function lines(groups) {
  let h = '';
  groups.forEach(([g, items]) => {
    h += `<div class="grp">${esc(g)}</div>`;
    if (!items.length) h += `<div class="line"><span class="l">Nothing in this period</span><span>—</span></div>`;
    items.forEach(([n, v]) => { h += `<div class="line"><span class="l">${nice(n)}</span><span class="${typeof v === 'number' && v < 0 ? 'neg' : ''}">${money(v)}</span></div>`; });
  });
  return h;
}

function txRow(r) {
  const [icon, col] = catIcon(r.category);
  const extra = [r.category, r.interest ? `incl. ₹${Math.round(r.interest).toLocaleString('en-IN')} interest` : '', r.categoryWas ? `was ${r.categoryWas}` : '']
    .filter(Boolean).map(esc).join(' · ');
  return `<div class="tx" ${r.rowId ? `data-row="${esc(r.rowId)}"` : ''}><div class="dot" style="background:color-mix(in srgb, ${col} 24%, var(--card2))">${icon}</div>
    <div class="m"><div class="n">${esc(r.name || '—')}</div>${r.sub ? `<div class="d raw">${esc(r.sub)}</div>` : ''}<div class="d">${dshort(r.date)} · ${extra}</div></div>
    <div class="a ${r.amount > 0 ? 'pos' : ''}">${r.amount > 0 ? '+' + R(r.amount) : R(r.amount)}</div></div>`;
}

function incomeCard(x, label) {
  const res = x.result;
  return `<div class="card"><div class="row"><div class="label">Income statement · ${label}</div><span class="pill ${res === null ? 'grey' : res < 0 ? 'red' : ''}">${res === null ? 'Pending' : res >= 0 ? (x.resultLabel === 'Saved' ? 'Saved' : 'Profit') : 'Loss'}</span></div>
    <div style="margin-top:10px">${lines(x.groups)}<div class="line total"><span class="l">${esc(x.resultLabel)}</span><span class="${res === null ? 'pending' : res < 0 ? 'neg' : 'pos'}">${res === null ? 'pending' : R(res)}</span></div></div>
    ${x.memo ? x.memo.map(([l, val]) => `<div class="notebox">${esc(l)}: ${money(val)}</div>`).join('') : ''}
    ${x.note ? `<div class="notebox">${esc(x.note)}</div>` : ''}</div>`;
}
function balanceCard(x) {
  return `<div class="card"><div class="label">Balance sheet · ${dshort(S.sum.dataEnd)}</div><div style="margin-top:10px">${lines(x.groups)}
    <div class="line total"><span class="l">${esc(x.worthLabel)}</span><span class="${x.worth === null ? '' : 'pos'}">${x.worth === null ? '—' : R(x.worth)}</span></div></div>
    ${x.everythingKnown ? `<div class="notebox">Everything with a rupee value, lent money and shares included: ${R(x.everythingKnown)}</div>` : ''}
    ${x.note ? `<div class="notebox">${esc(x.note)}</div>` : ''}</div>`;
}
function cashCard(x, label) {
  const max = Math.max(...x.flows.map(f => Math.abs(f[1])), 1);
  return `<div class="card"><div class="label">Cash flow · ${label}</div><div style="margin-top:8px">${x.flows.map(([t, val, c]) =>
    `<div class="flow"><div class="t">${esc(t)}</div><div class="bar"><span style="width:${Math.abs(val) / max * 100}%;background:${c}"></span></div><div class="v ${val < 0 ? 'neg' : val > 0 ? 'pos' : ''}">${L(val)}</div></div>`).join('')}
    <div class="line total"><span class="l">Net</span><span class="${x.net < 0 ? 'neg' : 'pos'}">${R(x.net)}</span></div></div></div>`;
}

let drawing = 0;
async function render() {
  const mine = ++drawing;   // a slower, older answer must not overwrite a newer tab
  wallet();
  const v = $('view');
  const b = book(S.book);
  let h = '';
  try {
    if (S.tab === 'overview') {
      const o = b.overview;
      h += `<div class="kpis">${o.kpis.map(([l, val, t]) => `<div class="kpi"><div class="l">${esc(l)}</div><div class="n">${t ? esc(t) : money(val)}</div></div>`).join('')}</div>`;
      if (o.split) {
        const s = o.split.reduce((a, x) => a + x[1], 0) || 1;
        h += `<div class="card"><div class="label">Where your money works</div><div class="split">${o.split.map(x => `<span style="width:${x[1] / s * 100}%;background:${x[2]}"></span>`).join('')}</div>
          <div class="legend">${o.split.map(x => `<span><i style="background:${x[2]}"></i>${esc(x[0])} ${L(x[1])}</span>`).join('')}</div>
          <div class="notebox">${esc(o.splitNote || '')}</div></div>`;
        h += `<div class="sec"><h2>Businesses</h2></div><div class="card" style="padding:6px 18px">${S.sum.books.filter(x => !['total', 'personal'].includes(x.id)).map(x =>
          `<div class="tx" data-book="${x.id}"><div class="dot" style="background:${x.grad}">${esc(x.icon)}</div><div class="m"><div class="n">${esc(x.name)}</div><div class="d">${nice(x.overview.sub)}</div></div>
           <div style="text-align:right"><div class="a">${cardValue(x.overview)}</div><span class="pill grey">${esc(x.overview.chip)}</span></div></div>`).join('')}</div>`;
        const nd = S.sum.needsDecision;
        if (nd.length) h += `<div class="sec"><h2>Worth a look</h2><span class="muted">${nd.length} rows</span></div><div class="card decide" style="padding:4px 18px">${nd.map(r =>
          `<div class="tx" data-row="${esc(r.row_id)}"><div class="dot" style="background:var(--card2)">⚠️</div><div class="m"><div class="n">${esc(r.name)}</div>
           <div class="d"><span class="flag">${esc(r.reason)}</span></div></div><div class="a">${R(r.amount)}</div></div>`).join('')}</div>`;
      }
      if (wide()) {   // desktop: the three statements side by side
        const [i, bsx, cf] = await Promise.all([api(`/api/books/${S.book}/income?${periodQS()}`), api(`/api/books/${S.book}/balance`),
          api(`/api/books/${S.book}/cashflow?${periodQS()}`)]);
        h += `<div class="trio">${incomeCard(i, periodLabel())}${balanceCard(bsx)}${cashCard(cf, periodLabel())}</div>`;
      }
      const t = await api(`/api/transactions?book=${S.book}&limit=${wide() ? 8 : 5}`);
      if (mine !== drawing) return;
      S.rows = t.rows;
      h += `<div class="sec"><h2>Recent</h2><a href="#" data-tab="transactions">See all</a></div><div class="card" style="padding:4px 18px">${t.rows.map(txRow).join('') || '<div class="muted" style="padding:12px 0">No rows yet</div>'}</div>`;
    } else if (S.tab === 'transactions') {
      const t = await api(`/api/transactions?book=${S.book}&${periodQS()}&limit=100${S.q ? '&q=' + encodeURIComponent(S.q) : ''}`);
      if (mine !== drawing) return;
      S.rows = t.rows; S.count = t.count;
      h += `<input class="search" id="q" type="search" placeholder="Search name, category, amount…" value="${esc(S.q)}">`;
      h += `<div class="card" style="padding:4px 18px" id="txList">${t.rows.map(txRow).join('') || '<div class="muted" style="padding:12px 0">Nothing found</div>'}</div>`;
      if (t.count > t.rows.length) h += `<button class="more" id="more">Show more (${t.count - t.rows.length} left)</button>`;
      h += `<div class="muted" style="padding:0 22px">${t.count} rows · ${periodLabel()}. Tap a row to change its category or move it to another book.</div>`;
    } else if (S.tab === 'income') {
      h += incomeCard(await api(`/api/books/${S.book}/income?${periodQS()}`), periodLabel());
    } else if (S.tab === 'balance') {
      h += balanceCard(await api(`/api/books/${S.book}/balance`));
    } else {
      h += cashCard(await api(`/api/books/${S.book}/cashflow?${periodQS()}`), periodLabel());
    }
  } catch (e) {
    h = `<div class="card"><div class="err">Couldn't load this: ${esc(e.message)}</div></div>`;
  }
  if (mine !== drawing) return;
  v.classList.remove('fade'); void v.offsetWidth; v.classList.add('fade');
  v.innerHTML = h;
  tabsEdge();
}
const toTop = () => { $('scroll').scrollTop = 0; $('fab').classList.remove('away'); };
function tabsEdge() {   // fade the edge only while more tabs are hidden that way
  const t = $('tabs');
  t.classList.toggle('more-right', t.scrollLeft + t.clientWidth < t.scrollWidth - 4);
  t.classList.toggle('more-left', t.scrollLeft > 4);
}
$('tabs').addEventListener('scroll', tabsEdge);
matchMedia('(min-width: 1024px)').addEventListener('change', () => S.sum && render());

// ----- editing a row -----
function openSheet(rowId) {
  const r = S.rows.find(x => x.rowId === rowId) || S.sum.needsDecision.map(n => ({rowId: n.row_id, name: n.name, date: n.date, amount: n.amount, category: n.category, book: n.book})).find(x => x.rowId === rowId);
  S.editing = {rowId, book: r ? r.book : null, category: r ? r.category : ''};
  $('sheetRow').textContent = r ? `${r.name} · ${dshort(r.date)} · ${R(r.amount)}` : rowId;
  $('sheetBook').value = r && r.book ? r.book : 'none';
  $('sheetCat').value = r ? r.category : '';
  $('sheetWhy').value = '';
  $('sheetErr').textContent = '';
  $('sheet').classList.add('on');
}
async function save(clear) {
  const e = S.editing, body = {rowId: e.rowId, reason: $('sheetWhy').value || undefined};
  if (clear) body.clear = 'both';
  else {
    if ($('sheetBook').value !== (e.book || 'none')) body.book = $('sheetBook').value;
    if ($('sheetCat').value.trim() && $('sheetCat').value.trim() !== e.category) body.category = $('sheetCat').value.trim();
    if (!body.book && !body.category) { $('sheet').classList.remove('on'); return; }
  }
  try {
    await api('/api/override', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Finance-App': '1'}, body: JSON.stringify(body)});
    $('sheet').classList.remove('on');
    await load();
  } catch (err) { $('sheetErr').textContent = err.message; }
}

// ----- events -----
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-book],[data-tab],[data-row]');
  if (!t) return;
  if (t.dataset.tab) { ev.preventDefault(); S.tab = t.dataset.tab; toTop(); render().then(() => { const b = $('tabs').querySelector('b.on'); if (b) $('tabs').scrollTo({left: Math.max(0, b.offsetLeft - 16), behavior: 'smooth'}); }); }
  else if (t.dataset.book) { S.book = t.dataset.book; S.tab = 'overview'; toTop(); render(); }
  else if (t.dataset.row) openSheet(t.dataset.row);
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'fySel') { S.fy = ev.target.value; S.month = ''; render(); }
  if (ev.target.id === 'mSel') { S.month = ev.target.value; render(); }
});
let qTimer;
document.addEventListener('input', ev => {
  if (ev.target.id !== 'q') return;
  S.q = ev.target.value;   // kept at once, so letters typed while it loads aren't lost
  clearTimeout(qTimer);
  qTimer = setTimeout(async () => { await render(); const q = $('q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 300);
});
document.addEventListener('click', async ev => {
  if (ev.target.id !== 'more') return;
  const t = await api(`/api/transactions?book=${S.book}&${periodQS()}&limit=100&offset=${S.rows.length}${S.q ? '&q=' + encodeURIComponent(S.q) : ''}`);
  S.rows = S.rows.concat(t.rows);
  $('txList').insertAdjacentHTML('beforeend', t.rows.map(txRow).join(''));
  const left = t.count - S.rows.length;
  if (left > 0) ev.target.textContent = `Show more (${left} left)`; else ev.target.remove();
});
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Escape') return;
  if ($('upSheet').classList.contains('on')) upClose(); else $('sheet').classList.remove('on');
});
// phone: the + button steps aside while scrolling down, so it doesn't sit on the amounts
let lastTop = 0;
$('scroll').addEventListener('scroll', () => {
  const y = $('scroll').scrollTop;
  if (Math.abs(y - lastTop) < 8) return;
  $('fab').classList.toggle('away', !wide() && y > lastTop && y > 40);
  lastTop = y;
});
$('sheetClose').onclick = () => $('sheet').classList.remove('on');
$('sheet').onclick = ev => { if (ev.target.id === 'sheet') $('sheet').classList.remove('on'); };
$('sheetSave').onclick = () => save(false);
$('sheetUndo').onclick = () => save(true);
$('theme').onclick = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light'; localStorage.setItem('theme', r.dataset.theme); };
$('reload').onclick = async () => {
  $('reload').classList.add('spin');
  try { await api('/api/reload', {method: 'POST', headers: {'X-Finance-App': '1'}}); await load(); } finally { $('reload').classList.remove('spin'); }
};
// ----- step 3: upload a statement -----
const U = {file: null, bank: '', preview: null, banks: [], timer: null};
const H = {'X-Finance-App': '1'};
function upOpen() { $('upSheet').classList.add('on'); upChoose(); }
function upClose() { if (U.preview && U.preview.token && !U.preview.added) api('/api/upload/cancel', {method: 'POST', headers: {...H, 'Content-Type': 'application/json'}, body: JSON.stringify({token: U.preview.token})}).catch(() => {}); U.preview = null; clearInterval(U.timer); $('upSheet').classList.remove('on'); }
async function upChoose(msg) {
  if (!U.banks.length) U.banks = (await api('/api/upload/banks')).banks;
  const st = await api('/api/upload/status');
  if (st.state === 'running') return upProgress();
  $('upBody').innerHTML = `
    <label class="drop" id="drop">📄 Drop an Excel statement here<br><span class="muted">or tap to pick from Files (.xls, .xlsx)</span><input type="file" id="upFile" accept=".xls,.xlsx"></label>
    <div id="upPicked" class="muted"></div>
    <label for="upBank" style="display:block;font-size:12px;font-weight:700;color:var(--sub);text-transform:uppercase;letter-spacing:.5px;margin:12px 0 6px">Bank</label>
    <select id="upBank" style="width:100%"><option value="">Work it out from the file name</option>${U.banks.map(b => `<option ${b === U.bank ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
    <div class="err" id="upErr">${esc(msg || '')}</div>
    <div class="muted" style="margin:14px 0">The server reads the file first and shows what's in it. Nothing is added until you say so. Passwords stay on the server.</div>
    <button class="btn" id="upCheck" ${U.file ? '' : 'disabled style="opacity:.5"'}>Check the file</button>`;
  if (U.file) $('upPicked').textContent = U.file.name;
}
function upPick(f) {
  if (!f) return;
  U.file = f; $('upPicked').textContent = f.name;
  const b = $('upCheck'); b.disabled = false; b.style.opacity = 1;
}
async function upCheck() {
  U.bank = $('upBank').value;
  $('upBody').innerHTML = `<div class="muted" style="margin:24px 0">Reading ${esc(U.file.name)}… (Excel opens it on the laptop; this takes a few seconds)</div>`;
  try {
    const r = await fetch('/api/upload/preview' + (U.bank ? '?bank=' + encodeURIComponent(U.bank) : ''),
      {method: 'POST', headers: {...H, 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(U.file.name)}, body: U.file});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.detail || ('HTTP ' + r.status));
    U.preview = j; U.bank = j.bank; upShowPreview();
  } catch (e) { upChoose(e.message); }
}
function upShowPreview() {
  const p = U.preview;
  let h = `<div class="card" style="margin:14px 0;box-shadow:none"><div class="label">${esc(p.bank)}${p.guessed ? ' · worked out from the name' : ''}</div>`;
  if (!p.ok) h += `<div class="err">${esc(p.error)}</div>`;
  else {
    h += `<div class="line"><span class="l">Rows</span><span>${p.rows}</span></div>
      <div class="line"><span class="l">New rows</span><span class="${p.newRows ? 'pos' : ''}">${p.newRows}</span></div>
      <div class="line"><span class="l">Dates</span><span>${dshort(p.first)} – ${dshort(p.last)}</span></div>
      <div class="line"><span class="l">Money in / out</span><span>${R(p.moneyIn)} / ${R(p.moneyOut)}</span></div>
      <div class="line"><span class="l">Balances add up</span><span class="${p.checkOk ? 'ok' : 'bad'}">${p.checkOk ? 'Yes' : esc(p.check)}</span></div>
      <div class="grp">Latest rows</div>${p.sample.map(x => `<div class="line"><span class="l">${dshort(x.date)} · ${esc(x.narr)}</span><span class="${x.amount > 0 ? 'pos' : ''}">${R(x.amount)}</span></div>`).join('')}`;
  }
  if (p.alreadyImported) h += `<div class="notebox">This exact file is already in your statements (${esc(p.alreadyImportedAs)}).</div>`;
  if (p.looksLike) h += `<div class="notebox bad">These rows match ${esc(p.looksLike)}, not ${esc(p.bank)}. Pick ${esc(p.looksLike)} and check again.</div>`;
  if (p.alsoImportedFor) h += `<div class="notebox">The same file was imported for ${esc(p.alsoImportedFor)} before.</div>`;
  if (p.ok && !p.newRows && !p.alreadyImported) h += `<div class="notebox">Every row is already in the database; adding it changes nothing.</div>`;
  h += `</div><div class="btns" style="display:flex;gap:10px"><button class="btn ghost" id="upBack" style="background:var(--card2);color:var(--text)">Choose another</button>
    ${p.canAdd ? `<button class="btn" id="upAdd">Add and refresh</button>` : ''}</div>`;
  if (p.canAdd) h += `<div class="muted" style="margin-top:10px">Adds the file to ${esc(p.bank)}'s statements folder and runs the usual refresh (about a minute). Both dashboards update too.</div>`;
  $('upBody').innerHTML = h;
}
async function upAdd() {
  try {
    await api('/api/upload/confirm', {method: 'POST', headers: {...H, 'Content-Type': 'application/json'}, body: JSON.stringify({token: U.preview.token})});
    U.preview.added = true; U.file = null; upProgress();
  } catch (e) { $('upBody').insertAdjacentHTML('beforeend', `<div class="err">${esc(e.message)}</div>`); }
}
function upProgress() {
  const draw = async () => {
    const st = await api('/api/upload/status');
    const steps = (st.steps || []).map(s => `<div class="line"><span class="l">${s.ok === null ? '⏳' : s.ok ? '✅' : '⚠️'} ${esc(s.name)}</span><span class="muted">${s.seconds ? s.seconds + 's' : ''}</span></div>`).join('');
    let h = `<div class="card steps" style="margin:14px 0;box-shadow:none"><div class="label">${esc(st.file || '')} → ${esc(st.bank || '')}</div>${steps || '<div class="muted" style="padding:10px 0">Starting…</div>'}</div>`;
    if (st.state === 'running') h += `<div class="muted">Refreshing… you can close this; it keeps going.</div>`;
    if (st.state === 'done') { h += `<div class="ok" style="font-weight:700">Done. Every screen now includes it.</div><button class="btn" id="upFinish" style="margin-top:14px">Show me</button>`; clearInterval(U.timer); }
    if (st.state === 'failed') { h += `<div class="err">The refresh stopped: ${esc(st.error)}. The file is filed; the next refresh will pick it up.</div>`; clearInterval(U.timer); }
    $('upBody').innerHTML = h;
  };
  clearInterval(U.timer); draw(); U.timer = setInterval(draw, 2000);
}
$('fab').onclick = upOpen;
$('upClose').onclick = upClose;
$('upSheet').addEventListener('click', ev => {
  if (ev.target.id === 'upSheet') upClose();
  if (ev.target.id === 'upCheck') upCheck();
  if (ev.target.id === 'upBack') { if (U.preview) api('/api/upload/cancel', {method: 'POST', headers: {...H, 'Content-Type': 'application/json'}, body: JSON.stringify({token: U.preview.token})}).catch(() => {}); U.preview = null; upChoose(); }
  if (ev.target.id === 'upAdd') upAdd();
  if (ev.target.id === 'upFinish') { upClose(); load(); }
});
$('upSheet').addEventListener('change', ev => { if (ev.target.id === 'upFile') upPick(ev.target.files[0]); });
$('upSheet').addEventListener('dragover', ev => { const d = ev.target.closest('#drop'); if (d) { ev.preventDefault(); d.classList.add('over'); } });
$('upSheet').addEventListener('dragleave', ev => { const d = ev.target.closest('#drop'); if (d) d.classList.remove('over'); });
$('upSheet').addEventListener('drop', ev => { const d = ev.target.closest('#drop'); if (d) { ev.preventDefault(); d.classList.remove('over'); upPick(ev.dataTransfer.files[0]); } });

if (localStorage.getItem('theme')) document.documentElement.dataset.theme = localStorage.getItem('theme');
if (!window.SNAPSHOT) load().catch(e => { $('view').innerHTML = `<div class="card"><div class="err">The server didn't answer: ${esc(e.message)}</div></div>`; });
