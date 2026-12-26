// Money: app design v2 (26 Dec 2026). iPhone-style screens filled from the finance server's API.
// Home · Books · Activity · Add along the bottom; a book slides in with "‹ Home"; Summary · Activity · Statements inside.
// The same page runs as the read-only copy (snapshot.js answers the API calls from the decrypted file).
'use strict';
const $ = id => document.getElementById(id);
const esc0 = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// on screen, long digit runs (account numbers in raw bank text) keep only their last 4 digits
const esc = s => esc0(String(s ?? '').replace(/\d{9,}/g, m => '••' + m.slice(-4)));
const RO = () => !!window.SNAPSHOT;
const MASK = '<span class="hidden-amt">•••••</span>';
const S = {
  sum: null, root: 'home', book: null, from: 'home', sec: 'summary', st: 'income', fy: null, month: '',
  act: {q: '', month: false, big: false, income: false, book: 'total'}, bact: null,
  rows: [], hide: localStorage.getItem('hideAmounts') === '1',
  dismissed: JSON.parse(localStorage.getItem('dismissedNudges') || '[]'), editing: null,
  rep: {sec: 'statements', st: 'income', fy: null, cfy: null, tfy: null}, reports: null, sources: null,
};
const SOURCES = '@sources';   // the pushed screen that isn't a book
// money: full (₹37,67,694) and short (₹37.7L); both respect "hide amounts"
const R = n => S.hide ? MASK : (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
const L = n => { if (S.hide) return MASK; const a = Math.abs(n); return (n < 0 ? '−' : '') + '₹' + (a >= 1e5 ? (a / 1e5).toFixed(a >= 1e7 ? 0 : 1) + 'L' : Math.round(a).toLocaleString('en-IN')); };
const Rplain = n => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');   // for text fields
const maskText = t => S.hide && /[$₹]\s?\d/.test(String(t)) ? MASK : esc(t);   // "$3,253" hides too; "54%" doesn't
const money = v => v === null || v === undefined ? '<span class="pending">pending</span>' : typeof v === 'number' ? R(v) : maskText(v);
const signed = n => n > 0 ? (S.hide ? MASK : '+' + R(n)) : R(n);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mname = m => MON[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
const dshort = d => +d.slice(8, 10) + ' ' + MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
const dm = d => +d.slice(8, 10) + ' ' + MON[+d.slice(5, 7) - 1] + (S.sum && d.slice(0, 4) !== S.sum.dataEnd.slice(0, 4) ? ' ' + d.slice(0, 4) : '');   // year only when it isn't this one
const when = iso => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.getDate() + ' ' + MON[d.getMonth()] + ', ' + d.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit'}); };
const nice = s => esc(s).replace(/\b\d{4}-\d\d-\d\d\b/g, dshort);   // 2026-11-08 -> 8 Nov 2026
const wide = () => matchMedia('(min-width: 1024px)').matches;
const fyOf = d => { const y = +d.slice(0, 4), m = +d.slice(5, 7), s = m >= 4 ? y : y - 1; return s + '-' + String((s + 1) % 100).padStart(2, '0'); };
const periodQS = () => S.month ? `month=${S.month}` : `fy=${S.fy}`;
const periodLabel = () => S.month ? mname(S.month) : 'FY ' + S.fy;

// ONE shared list of each book's colour and labels; every screen (Home, sidebar, sheets, Reports) reads it
const BOOK_UI = {
  total: {color: '#5e5ce6', hero: 'Everything you own', note: 'All books together. Each business adds its own profit; land sales are shown on their own line, not as savings.'},
  personal: {color: '#0a84ff', hero: 'Cash & savings', part: 'Cash & savings',
    note: 'Personal counts only your own cash and spending. Money moved into a business (crypto, lending, shares) is “capital in”, not spending.',
    explain: 'The latest balance each bank printed, plus your Post Office deposits. This is your net worth by your own rule. “Everything you own” on Home also adds money people owe you and your shares.'},
  p2p: {color: '#30d158', hero: 'Still owed to you', part: 'Lent to people',
    explain: 'Money you lent, minus the principal people have paid back. Interest received is profit, so it isn’t counted here.'},
  equity: {color: '#ff375f', hero: 'Shares worth', part: 'Shares', explain: 'The market value of your shares, from the Zerodha holdings file.'},
  crypto: {color: '#ff9f0a', hero: 'On Binance', note: 'There is no rupee price for crypto yet, so it stays out of net worth and out of “Everything you own”.',
    explain: 'Your Binance balance in dollars. With no rupee price yet, it is kept out of net worth and out of “Everything you own”.'},
  property: {color: '#bf5af2', hero: 'Sold for', note: 'Profit waits for the land cost: the value on 1 Apr 2001 plus improvements.',
    explain: 'The money received for land sold. It is already in your bank balances, so it isn’t added to “Everything you own” again. Profit needs the cost basis.'},
  insurance: {color: '#40c8e0', hero: 'Payouts received', note: 'Premiums were paid to the LIC agent outside the bank, so profit waits for those amounts.',
    explain: 'Money paid out to you by LIC. The policies’ own value isn’t recorded, and premiums are missing from the bank data.'},
};
const ui = (id, k) => (BOOK_UI[id] || {})[k];
const COL = Object.fromEntries(Object.entries(BOOK_UI).map(([k, v]) => [k, v.color]));
const ORDER = ['personal', 'p2p', 'equity', 'crypto', 'property', 'insurance'];
const PART_BOOK = ['personal', 'p2p', 'equity'];   // the three parts of "Everything you own", in the server's order
const CAT = {
  'Salary': '💼', 'Freelance': '💼', 'Government Scheme': '🏛️', 'Interest': '💰', 'Loan Interest': '💰', 'Agriculture': '🌾', 'Cashback': '↩️',
  'Reimbursement': '↩️', 'Food & Dining': '🍽️', 'Groceries': '🛒', 'Shopping': '🛍️', 'Personal Care': '💇', 'Travel': '🚕', 'Bill/Online Payment': '💡',
  'Utilities': '💡', 'Rent': '🏠', 'General Insurance': '🛡️', 'Medical': '💊', 'Education': '🎓', 'Family Transfer': '👪', 'Gift': '🎁', 'UPI Person': '👤',
  'NEFT/IMPS': '🏦', 'Bank Transfer (Other)': '🏦', 'ATM Cash': '💵', 'Cash Deposit': '💵', 'UPI Merchant': '🏪', 'UPI Other': '📲', 'Card Swipe (Other)': '💳',
  'Bank Charges': '🧾', 'Crypto': '🪙', 'Investment': '📈', 'Insurance': '🛡️', 'Loan Given': '⏳', 'Loan Repayment': '↩️', 'Property Sale': '🏡', 'Self Transfer': '🔁'};
const catIcon = c => CAT[c] || (String(c).startsWith('Misc') ? '🧾' : '•');

const ICON = {
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.3-.5 4.6-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>',
  back: '<svg viewBox="0 0 13 21"><path d="M11 2L3 10.5 11 19"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  add: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};

async function api(path, opt) {
  if (window.offlineApi) return window.offlineApi(path, opt);   // read-only copy: answers from the decrypted file
  const r = await fetch(path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.detail || j.error || ('HTTP ' + r.status));
  return j;
}

// ---------- data helpers ----------
const book = id => S.sum.books.find(b => b.id === id);
function homeOf() {   // the server sends this; older read-only copies don't, so work it out from what they have
  if (S.sum.home) return {...S.sum.home, parts: S.sum.home.parts.map((p, i) => [ui(PART_BOOK[i], 'part') || p[0], p[1], COL[PART_BOOK[i]] || p[2]])};
  const m = S.sum.metrics, eq = book('equity'), sh = eq && eq.overview.value || 0;
  return {everything: m.netWorth + m.moneyLentOut + sh, netWorth: m.netWorth, savedThisYear: null,
    parts: [['Cash & savings', m.netWorth, '#0a84ff'], ['Lent to people', m.moneyLentOut, '#30d158'], ['Shares', sh, '#ff375f']], detail: [], leftOut: []};
}
function heroNum(b, short) {
  const f = short ? L : R;
  if (b.id === 'total') return f(homeOf().everything);
  const o = b.overview;
  if (b.kind === 'insurance') { const k = (o.kpis || []).find(x => /payouts back/i.test(x[0])); return k && k[1] !== null ? f(k[1]) : '—'; }
  return o.value !== null && o.value !== undefined ? f(o.value) : maskText(o.valueText || '—');
}
function heroLine(b) {
  if (b.id === 'total') return `Net worth by your rule (banks + Post Office): ${L(homeOf().netWorth)}`;
  const o = b.overview;
  return nice([b.id === 'personal' ? 'Banks + Post Office' : o.sub, o.chip].filter(Boolean).join(' · '));
}
const failBox = (what, e) => `<div class="group state"><div class="empty err">Couldn’t load ${what}. ${esc(e && e.message ? e.message : '')}</div>
  <button type="button" class="state-btn" data-act="retry">Try again</button></div>`;
const emptyBox = (text, btn) => `<div class="group state"><div class="empty">${text}</div>${btn || ''}</div>`;
const nudges = () => (S.sum.nudges || []).filter(n => !S.dismissed.includes(n.id));

// rows for Activity. The read-only copy can't filter by size or direction, so that is done here.
async function fetchRows(f, offset = 0, limit = 60) {
  const qs = new URLSearchParams({book: f.book || 'total'});
  if (f.month) qs.set('month', S.sum.currentMonth);
  if (f.q) qs.set('q', f.q);
  if (!RO()) {
    if (f.big) qs.set('min', '10000');
    if (f.income) qs.set('dir', 'in');
    if (f.sort) { qs.set('sort', f.sort); qs.set('desc', f.desc ? 'true' : 'false'); }
    qs.set('limit', limit); qs.set('offset', offset);
    return api('/api/transactions?' + qs);
  }
  let all = [], off = 0, t;
  do { qs.set('limit', 5000); qs.set('offset', off); t = await api('/api/transactions?' + qs); all = all.concat(t.rows); off += 5000; } while (off < t.count);
  if (f.big) all = all.filter(r => Math.abs(r.amount) >= 10000);
  if (f.income) all = all.filter(r => r.amount > 0);
  if (f.sort) {
    const k = {date: r => r.date, name: r => (r.name || '').toLowerCase(), category: r => (r.category || '').toLowerCase(), book: r => r.book || '', amount: r => r.amount}[f.sort];
    all = all.map((r, i) => [r, i]).sort((a, b) => { const x = k(a[0]), y = k(b[0]); return (x < y ? -1 : x > y ? 1 : a[1] - b[1]) * (f.desc && x !== y ? -1 : 1); }).map(p => p[0]);
  }
  return {count: all.length, offset, rows: all.slice(offset, offset + limit)};
}

// ---------- pieces ----------
function navBar({back, title} = {}) {
  const n = nudges().length;
  return `<div class="nav">${back ? `<button class="back" type="button" data-back>${ICON.back}${esc(back)}</button>` : '<span></span>'}
    <span class="mid">${esc(title || '')}</span>
    <span class="nav-r">${wide() ? `<button type="button" class="tsearch" data-act="find" aria-label="Search books, rows and reports (Ctrl+K)">${ICON.search}<span>Search</span><kbd>Ctrl K</kbd></button>` : ''}<button class="icon" type="button" data-act="hide" aria-label="${S.hide ? 'Show amounts' : 'Hide amounts'}" title="${S.hide ? 'Show amounts' : 'Hide amounts'}">${S.hide ? ICON.eyeOff : ICON.eye}</button>
    ${RO() ? '' : `<button class="icon" type="button" data-act="bell" aria-label="Things that need you${n ? ` (${n})` : ''}" title="Things that need you">${ICON.bell}${n ? '<span class="dot"></span>' : ''}</button>`}${wide() && !RO() ? `<button class="icon" type="button" data-go="add" aria-label="Add a statement" title="Add a statement">${ICON.add}</button>` : ''}</span></div>`;
}
function bookCell(b, opts = {}) {
  return `<button type="button" class="cell ${opts.on ? 'on' : ''}" data-book="${b.id}"><div class="ic" style="background:${COL[b.id] || '#8e8e93'}">${esc(b.icon)}</div>
    <div class="m"><div class="t">${b.id === 'total' ? (opts.short ? 'All books' : 'All books together') : esc(b.name)}</div><div class="s">${esc(ui(b.id, 'hero') || b.overview.sub)}</div></div>
    <div class="v">${heroNum(b, true)}</div><span class="chev">›</span></button>`;
}
function txCell(r) {
  const meta = [dm(r.date), r.category, r.interest ? `incl. ₹${Math.round(r.interest).toLocaleString('en-IN')} interest` : '', r.categoryWas ? `was ${r.categoryWas}` : '']
    .filter(Boolean).map(esc).join(' · ');
  const editable = r.rowId && !RO();
  return `<div class="cell" ${editable ? `data-row="${esc0(r.rowId)}" role="button" tabindex="0"` : ''}><div class="ic" style="background:var(--fill)">${catIcon(r.category)}</div>
    <div class="m"><div class="t">${esc(r.name || '—')}</div><div class="s">${meta}</div>${r.sub ? `<div class="s raw">${esc(r.sub)}</div>` : ''}</div>
    <div class="v ${r.amount > 0 ? 'pos' : ''}">${signed(r.amount)}</div></div>`;
}
const COLS = [['date', 'Date'], ['name', 'Name'], ['category', 'Category'], ['book', 'Book'], ['amount', 'Amount']];
function txTable(rows, A, global) {
  const cols = global ? COLS : COLS.filter(c => c[0] !== 'book'), sort = A.sort || 'date', desc = A.sort ? !!A.desc : true;
  const names = Object.fromEntries(S.sum.books.map(b => [b.id, b.name]));
  const cell = (r, k) => k === 'date' ? `<td class="d">${dshort(r.date)}</td>`
    : k === 'name' ? `<td class="n"><div class="t">${esc(r.name || '—')}</div>${r.sub ? `<div class="s raw">${esc(r.sub)}</div>` : ''}</td>`
    : k === 'category' ? `<td>${catIcon(r.category)} ${esc(r.category)}${r.categoryWas ? `<div class="s">was ${esc(r.categoryWas)}</div>` : ''}</td>`
    : k === 'book' ? `<td><i class="bdot" style="background:${COL[r.book] || '#8e8e93'}"></i>${esc(names[r.book] || r.book || '')}</td>`
    : `<td class="a ${r.amount > 0 ? 'pos' : ''}">${signed(r.amount)}</td>`;
  return `<div class="tablewrap"><table class="tx"><thead><tr>${cols.map(([k, t]) => `<th class="${k === 'amount' ? 'a' : ''}" aria-sort="${k === sort ? (desc ? 'descending' : 'ascending') : 'none'}">
      <button type="button" data-sort="${k}" data-scope="${global ? 'root' : 'book'}">${t}<span class="arr">${k === sort ? (desc ? '▾' : '▴') : ''}</span></button></th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr ${r.rowId && !RO() ? `data-row="${esc0(r.rowId)}" tabindex="0" title="Change its category or book"` : ''}>${cols.map(([k]) => cell(r, k)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const stmtCell = (n, v, cls = '') => `<div class="cell plain ${cls}"><div class="m"><div class="t">${nice(n)}</div></div><div class="v ${typeof v === 'number' && v < 0 ? 'neg' : ''}">${money(v)}</div></div>`;
function sparkline(tr) {
  const p = (tr && tr.points) || [];
  if (p.length < 2) return `<div class="spark-empty">Trend appears after a few refreshes${tr && tr.have !== undefined ? ` (${tr.have} of ${tr.need} so far)` : ''}</div>`;
  const vs = p.map(x => x[1]), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1, W = 358, H = 64;
  const pts = p.map((x, i) => [i / (p.length - 1) * W, H - 6 - (x[1] - lo) / span * (H - 14)]);
  const d = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
  const c = vs[vs.length - 1] >= vs[0] ? 'var(--green)' : 'var(--red)';
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Everything you own, ${dshort(p[0][0])} to ${dshort(p[p.length - 1][0])}">
    <defs><linearGradient id="sg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".3"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d} L${W} ${H} L0 ${H}Z" fill="url(#sg)"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
function changedLine() {
  const c = S.sum.changed;
  if (!c) return `<span class="delta">Changes show here from the next refresh</span>`;
  const up = c.change > 0, down = c.change < 0;
  const txt = c.change ? `${up ? '↑' : '↓'} ${S.hide ? MASK : Rplain(Math.abs(c.change))} since last refresh (${dm(c.sinceDate)})` : `No change since last refresh (${dm(c.sinceDate)})`;
  return c.books.length ? `<button type="button" class="delta ${up ? 'up' : down ? 'down' : ''}" data-act="changed">${txt} <span class="chev">›</span></button>`
    : `<span class="delta ${up ? 'up' : down ? 'down' : ''}">${txt}</span>`;
}

// ---------- root screens: Home, Books, Activity ----------
let rootTok = 0, bookTok = 0, listTok = 0;
function renderRoot() {
  const tok = ++rootTok, el = $('scrRoot');
  let h;
  if (S.root === 'reports') h = reportsScreen();
  else if (S.root === 'activity') h = activityScreen();
  else h = homeScreen();
  if (tok !== rootTok) return;
  el.innerHTML = h;
  if (S.root === 'activity') fillList('rootList', S.act, true);
  if (S.root === 'reports') fillReports(tok);
  syncTabs();
}
function homeScreen() {
  const s = S.sum, hm = homeOf(), my = s.metrics.byScope.personal, total = hm.parts.reduce((a, p) => a + (p[1] || 0), 0) || 1;
  const pct = my.usualSpend ? Math.round(my.spentThisMonth / my.usualSpend * 100) : null;
  const C = 150.8, off = C * (1 - Math.min(1, my.usualSpend ? my.spentThisMonth / my.usualSpend : 0));
  const nd = s.needsDecision || [];
  return `${navBar({title: 'Home'})}<div class="largetitle">Home</div>
  <div class="caption">${RO() ? `${esc($('copyNote').textContent || 'Read-only copy')} · ` : s.loadedAt ? `<button type="button" class="link" data-act="sources">Updated ${esc(when(s.loadedAt))} · data to ${dshort(s.dataEnd)} ›</button>` : `data to ${dshort(s.dataEnd)}`}${RO() ? '' : ' · <button type="button" data-act="reload">Refresh</button>'}</div>
  <div class="home-grid"><div>
    <div class="hero"><div class="lbl">Everything you own</div>
      <button type="button" class="num" data-explain="total" aria-label="What this counts">${R(hm.everything)}<span class="i">i</span></button>
      ${changedLine()}
      ${hm.savedThisYear !== null && hm.savedThisYear !== undefined ? `<span class="delta">Saved ${L(hm.savedThisYear)} this financial year</span>` : ''}</div>
    ${sparkline(s.trend)}
  </div><div>
    <div class="section">Where it is</div>
    <div class="group pad-card"><div class="splitbar">${hm.parts.map(p => `<span style="width:${(p[1] || 0) / total * 100}%;background:${p[2]}"></span>`).join('')}</div>
    <div class="legend">${hm.parts.map(p => `<span><i style="background:${p[2]}"></i>${esc(p[0])} ${L(p[1] || 0)}</span>`).join('')}</div>
    <div class="explain">Net worth by your rule (banks + Post Office) is ${L(hm.netWorth)}. Crypto isn’t added: there’s no rupee price yet.</div></div>
    <div class="section">This month</div>
    <div class="group"><div class="ringrow">
      <svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true"><circle cx="29" cy="29" r="24" stroke="var(--card2)" stroke-width="7" fill="none"/>
        <circle cx="29" cy="29" r="24" stroke="${pct > 100 ? 'var(--orange)' : 'var(--green)'}" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${off}" transform="rotate(-90 29 29)"/></svg>
      <div><div class="big">${R(my.spentThisMonth)} spent</div><div class="muted" style="font-size:.7647rem;margin-top:2px">${pct === null ? 'No usual month yet' :
        `${pct}% of your usual ${R(my.usualSpend)} · ${pct > 100 ? 'over your usual' : 'on track'}`}</div></div></div></div>
  </div></div>
  <div class="section">Books</div>
  <div class="group">${ORDER.map(book).filter(Boolean).map(b => bookCell(b)).join('')}${bookCell(book('total'))}</div>
  ${nd.length && !RO() ? `<div class="section">Needs a look</div><div class="group"><button type="button" class="cell" data-act="needs"><div class="ic" style="background:var(--orange)">!</div>
    <div class="m"><div class="t">${nd.length} row${nd.length > 1 ? 's' : ''} to check</div><div class="s">${esc(nd.map(r => r.name).slice(0, 3).join(', '))}</div></div><span class="chev">›</span></button></div>` : ''}`;
}
function actHead(A, global) {
  const chip = (k, label) => `<button type="button" class="chip ${A[k] ? 'on' : ''}" data-chip="${k}">${label}</button>`;
  const bookChips = global ? ['total', ...ORDER].map(id => book(id)).filter(Boolean).map(b =>
    `<button type="button" class="chip ${A.book === b.id ? 'on' : ''}" data-bookchip="${b.id}">${b.id === 'total' ? 'All books' : esc(b.name)}</button>`).join('') : '';
  return `<input class="search" type="search" id="q" data-scope="${global ? 'root' : 'book'}" placeholder="Search name, category, amount" value="${esc0(A.q)}" aria-label="Search">
    <div class="chips">${chip('month', 'This month')}${chip('big', 'Over ₹10,000')}${chip('income', 'Income')}${bookChips}</div>`;
}
function activityScreen() {
  return `${navBar({title: 'Activity'})}<div class="largetitle">Activity</div>
  <div class="caption">${S.sum.loadedAt ? `Updated ${esc(when(S.sum.loadedAt))} · ` : ''}data to ${dshort(S.sum.dataEnd)}</div>
  ${actHead(S.act, true)}<div id="rootList"><div class="group skel"></div></div>`;
}
async function fillList(id, A, global, more) {
  const tok = ++listTok, box = $(id);
  if (!box) return;
  const f = {...A, book: global ? A.book : S.book};
  try {
    const t = await fetchRows(f, more ? S.rows.length : 0);
    if (tok !== listTok || !$(id)) return;
    S.rows = more ? S.rows.concat(t.rows) : t.rows;
    const filters = [A.month ? mname(S.sum.currentMonth) : 'All dates', A.big ? 'over ₹10,000' : '', A.income ? 'money in' : '', A.q ? `“${esc(A.q)}”` : ''].filter(Boolean).join(' · ');
    $(id).innerHTML = (S.rows.length ? `<div class="section"><span>${t.count.toLocaleString('en-IN')} rows</span></div>${wide() ? txTable(S.rows, A, global) : `<div class="group">${S.rows.map(txCell).join('')}</div>`}`
      : `<div class="section"></div>` + emptyBox('Nothing matches these filters.', `<button type="button" class="state-btn" data-act="clearfilters" data-scope="${global ? 'root' : 'book'}">Clear filters</button>`))
      + (t.count > S.rows.length ? `<button type="button" class="more" data-more="${id}">Show more (${(t.count - S.rows.length).toLocaleString('en-IN')} left)</button>` : '')
      + `<div class="countline">${filters}${RO() ? '' : ' · tap a row to change its category or book'}</div>`;
  } catch (e) { if ($(id)) $(id).innerHTML = failBox('these rows', e); }
}

// ---------- a book ----------
function openBook(id, from) {
  S.book = id; S.from = from || S.root; S.sec = 'summary'; S.st = 'income';
  S.bact = {q: '', month: false, big: false, income: false};
  const bk = $('scrBook'), rt = $('scrRoot');
  renderBook();
  bk.scrollTop = 0;
  bk.classList.add('moving'); bk.removeAttribute('aria-hidden');
  requestAnimationFrame(() => { bk.classList.remove('right'); rt.classList.add('left'); });
  renderSide();
}
function closeBook() {
  const bk = $('scrBook'), rt = $('scrRoot');
  if (!S.book) return;
  S.book = null;
  bk.classList.add('right'); rt.classList.remove('left'); bk.setAttribute('aria-hidden', 'true');
  setTimeout(() => { if (!S.book) bk.classList.remove('moving'); }, 420);
  renderSide();
}
const ROOTNAME = {home: 'Home', activity: 'Activity', reports: 'Reports'};
async function renderBook() {
  const tok = ++bookTok, b = book(S.book), el = $('scrBook');
  if (S.book === SOURCES) return renderSources(tok);
  if (!b) return;
  let h = `${navBar({back: ROOTNAME[S.from] || 'Home', title: b.id === 'total' ? 'All books' : b.name})}
  <div class="largetitle"><span class="bi">${esc(b.icon)}</span>${b.id === 'total' ? 'All books' : esc(b.name)}</div>
  <div class="hero" style="padding-top:4px"><div class="lbl">${esc(ui(b.id, 'hero') || '')}</div>
    <button type="button" class="num" data-explain="${b.id}" aria-label="What this counts">${heroNum(b)}<span class="i">i</span></button>
    <span class="delta">${heroLine(b)}</span></div>
  <div class="seg" role="tablist">${[['summary', 'Summary'], ['activity', 'Activity'], ['statements', 'Statements']].map(([k, t]) =>
    `<button type="button" role="tab" aria-selected="${k === S.sec}" class="${k === S.sec ? 'on' : ''}" data-sec="${k}">${t}</button>`).join('')}</div><div class="fadein">`;
  try {
    if (S.sec === 'summary') {
      const o = b.overview;
      h += `<div class="section">At a glance</div><div class="tiles">${(o.kpis || []).map(([l, v, t]) =>
        `<div class="tile"><div class="l">${nice(l.replace(/\b(\d{4})-(\d\d)\b(?!-)/, (m) => mname(m)))}</div><div class="n">${t ? (/pending/i.test(t) ? `<span class="pending">${esc(t)}</span>` : maskText(t)) : money(v)}</div></div>`).join('')}</div>`;
      if (b.id === 'total') {
        const hm = homeOf(), tot = hm.parts.reduce((a, p) => a + (p[1] || 0), 0) || 1;
        h += `<div class="splitbar">${hm.parts.map(p => `<span style="width:${(p[1] || 0) / tot * 100}%;background:${p[2]}"></span>`).join('')}</div>
          <div class="legend">${hm.parts.map(p => `<span><i style="background:${p[2]}"></i>${esc(p[0])} ${L(p[1] || 0)}</span>`).join('')}</div>`;
      }
      if (ui(b.id, 'note') || ui(b.kind, 'note')) h += `<div class="explain">${esc(ui(b.id, 'note') || ui(b.kind, 'note'))}</div>`;
      const t = await fetchRows({book: b.id}, 0, wide() ? 8 : 5);
      if (tok !== bookTok) return;
      S.rows = t.rows;
      h += `<div class="section"><span>Recent</span><button type="button" data-sec="activity">See all</button></div>
        ${t.rows.length ? `<div class="group">${t.rows.map(txCell).join('')}</div>` : emptyBox('No rows in this book yet.', RO() ? '' : '<button type="button" class="state-btn" data-go="add">Add a statement</button>')}`;
    } else if (S.sec === 'activity') {
      h += actHead(S.bact, false) + '<div id="bookList"><div class="group skel"></div></div>';
    } else {
      h += await statements(b, tok);
      if (tok !== bookTok) return;
    }
  } catch (e) { h += failBox('this book', e); }
  if (tok !== bookTok) return;
  el.innerHTML = h + '</div>';
  if (S.sec === 'activity') fillList('bookList', S.bact, false);
}
function periodsHTML() {
  const months = S.sum.months.filter(m => fyOf(m + '-01') === S.fy);
  return `<div class="periods"><select id="fySel" aria-label="Financial year">${S.sum.fyKeys.map(f => `<option ${f === S.fy ? 'selected' : ''} value="${f}">FY ${f}</option>`).join('')}</select>
    <select id="mSel" aria-label="Month"><option value="">Whole year</option>${months.map(m => `<option ${m === S.month ? 'selected' : ''} value="${m}">${mname(m)}</option>`).join('')}</select></div>`;
}
async function statements(b, tok) {
  const W = wide();
  if (W) {
    const [i, bs, cf] = await Promise.all([api(`/api/books/${b.id}/income?${periodQS()}`), api(`/api/books/${b.id}/balance`), api(`/api/books/${b.id}/cashflow?${periodQS()}`)]);
    if (tok !== bookTok) return '';
    return periodsHTML() + `<div class="trio"><div class="trio-col"><div class="section">Income · ${periodLabel()}</div>${incomeHTML(i)}</div>
      <div class="trio-col"><div class="section">Balance · ${dshort(S.sum.dataEnd)}</div>${balanceHTML(bs)}</div>
      <div class="trio-col"><div class="section">Cash flow · ${periodLabel()}</div>${cashHTML(cf)}</div></div>`;
  }
  let h = `<div class="seg" style="margin-top:16px">${[['income', 'Income'], ['balance', 'Balance'], ['cashflow', 'Cash flow']].map(([k, t]) =>
    `<button type="button" class="${k === S.st ? 'on' : ''}" data-st="${k}">${t}</button>`).join('')}</div>`;
  if (S.st !== 'balance') h += periodsHTML();
  if (S.st === 'income') h += incomeHTML(await api(`/api/books/${b.id}/income?${periodQS()}`));
  else if (S.st === 'balance') h += `<div class="section">As of ${dshort(S.sum.dataEnd)}</div>` + balanceHTML(await api(`/api/books/${b.id}/balance`));
  else h += cashHTML(await api(`/api/books/${b.id}/cashflow?${periodQS()}`));
  return h;
}
function incomeHTML(x) {
  let h = '';
  x.groups.forEach(([g, items], n) => {
    h += `<div class="section">${esc(g)}</div><div class="group stmt">${items.length ? items.map(([l, v]) => stmtCell(l, v)).join('') : '<div class="empty">Nothing in this period</div>'}</div>`;
  });
  const res = x.result;
  h += `<div class="group stmt" style="margin-top:14px"><div class="cell plain total"><div class="m"><div class="t">${esc(x.resultLabel)}</div></div>
    <div class="v ${res === null ? 'pending' : res < 0 ? 'neg' : 'pos'}">${res === null ? 'pending' : R(res)}</div></div></div>`;
  (x.memo || []).forEach(([l, v]) => { h += `<div class="stmt-note">${nice(l)}: ${money(v)}</div>`; });
  if (x.note) h += `<div class="stmt-note">${nice(x.note)}</div>`;
  return h;
}
function balanceHTML(x) {
  let h = '';
  x.groups.forEach(([g, items]) => { h += `<div class="section">${esc(g)}</div><div class="group stmt">${items.map(([l, v]) => stmtCell(l, v)).join('')}</div>`; });
  h += `<div class="group stmt" style="margin-top:14px"><div class="cell plain total"><div class="m"><div class="t">${esc(x.worthLabel)}</div></div><div class="v">${x.worth === null ? '—' : R(x.worth)}</div></div></div>`;
  if (x.everythingKnown) h += `<div class="stmt-note">Everything with a rupee value, lent money and shares included: ${R(x.everythingKnown)}</div>`;
  if (x.note) h += `<div class="stmt-note">${nice(x.note)}</div>`;
  return h;
}
function cashHTML(x) {
  const mx = Math.max(...x.flows.map(f => Math.abs(f[1])), 1);
  return `<div class="section">Money moving</div><div class="group">${x.flows.map(([t, v, c]) => `<div class="cell plain"><div class="m"><div class="t" style="font-size:.8824rem">${esc(t)}</div>
    <div class="flowbar"><span style="width:${Math.abs(v) / mx * 100}%;background:${v < 0 ? 'var(--red)' : c || 'var(--green)'}"></span></div></div>
    <div class="v ${v < 0 ? 'neg' : v > 0 ? 'pos' : ''}" style="font-size:.8824rem">${L(v)}</div></div>`).join('')}</div>
    <div class="group stmt" style="margin-top:14px"><div class="cell plain total"><div class="m"><div class="t">Net</div></div><div class="v ${x.net < 0 ? 'neg' : 'pos'}">${R(x.net)}</div></div></div>`;
}

// ---------- desktop sidebar, tab bar ----------
function renderSide() {
  if (!S.sum) return;
  const on = id => S.book === id;
  $('sideList').innerHTML = `<div class="group">
    <button type="button" class="cell ${!S.book && S.root === 'home' ? 'on' : ''}" data-go="home"><div class="ic" style="background:#5e5ce6">⌂</div><div class="m"><div class="t">Home</div></div><div class="v">${L(homeOf().everything)}</div></button>
    <button type="button" class="cell ${!S.book && S.root === 'activity' ? 'on' : ''}" data-go="activity"><div class="ic" style="background:#8e8e93">☰</div><div class="m"><div class="t">Activity</div></div></button>
    <button type="button" class="cell ${(!S.book && S.root === 'reports') || S.book === SOURCES ? 'on' : ''}" data-go="reports"><div class="ic" style="background:#30b0c7">▤</div><div class="m"><div class="t">Reports</div></div></button></div>
    <div class="section">Books</div><div class="group">${ORDER.map(book).filter(Boolean).map(b => bookCell(b, {on: on(b.id)})).join('')}${bookCell(book('total'), {on: on('total'), short: true})}</div>`;
}
function syncTabs() { document.querySelectorAll('#tabbar [data-go]').forEach(t => t.classList.toggle('on', t.dataset.go === S.root)); }
function go(where) {
  if (where === 'add') return upOpen();
  closeBook();
  if (S.root !== where) { S.root = where; renderRoot(); $('scrRoot').scrollTop = 0; } else $('scrRoot').scrollTo({top: 0, behavior: 'smooth'});
  syncTabs(); renderSide();
}

// ---------- sheets: explain, what changed, bell, needs a look ----------
function openX(title, html, size) {
  $('xTitle').textContent = title; $('xBody').innerHTML = html; $('xSheet').classList.toggle('wide', size === 'wide');
  $('xSheet').classList.add('on'); $('xClose').focus({preventScroll: true});
}
const closeX = () => $('xSheet').classList.remove('on');
async function explain(id) {
  const hm = homeOf();
  if (id === 'total') {
    openX('Everything you own', `<p>Your cash and savings, plus money people still owe you, plus your shares at market value.</p>
      <div class="section">What adds up to ${R(hm.everything)}</div><div class="group plain stmt">${(hm.detail.length ? hm.detail : hm.parts.map(p => [p[0], p[1]])).map(([l, v]) => stmtCell(l, v)).join('')}
        <div class="cell plain total"><div class="m"><div class="t">Everything you own</div></div><div class="v">${R(hm.everything)}</div></div></div>
      ${hm.leftOut.length ? `<div class="section">Left out</div><div class="group plain">${hm.leftOut.map(t => `<div class="cell plain"><div class="m"><div class="t" style="font-size:.8824rem;white-space:normal">${esc(t)}</div></div></div>`).join('')}</div>` : ''}
      <div class="section">Why Personal shows less</div><p>Personal is only cash and savings (banks + Post Office): ${R(hm.netWorth)}. That is also your net worth by your own rule. “Everything you own” adds money lent and shares on top.</p>${seeRows('total')}`);
    return;
  }
  const b = book(id);
  openX(ui(id, 'hero') || b.name, `<p>${esc(ui(id, 'explain') || ui(b.kind, 'explain') || '')}</p><div id="xParts"><div class="group skel" style="min-height:80px"></div></div>${seeRows(id)}`);
  try {
    const x = await api(`/api/books/${id}/balance`);
    if (!$('xParts')) return;
    $('xParts').innerHTML = x.groups.map(([g, items]) => `<div class="section">${esc(g)}</div><div class="group plain stmt">${items.map(([l, v]) => stmtCell(l, v)).join('')}</div>`).join('')
      + (x.worth !== null ? `<div class="group plain stmt" style="margin-top:14px"><div class="cell plain total"><div class="m"><div class="t">${esc(x.worthLabel)}</div></div><div class="v">${R(x.worth)}</div></div></div>` : '')
      + (x.note ? `<div class="explain">${nice(x.note)}</div>` : '');
  } catch (e) { if ($('xParts')) $('xParts').innerHTML = failBox('the parts', e); }
}
function changedSheet() {
  const c = S.sum.changed;
  if (!c) return;
  openX('What changed', `<p>Since the last refresh (data to ${dshort(c.sinceDate)}), everything you own ${c.change > 0 ? 'went up by' : c.change < 0 ? 'went down by' : 'stayed at the same total, with'} ${c.change ? R(Math.abs(c.change)) : 'these moves'}.</p>
    <div class="section">Books that moved most</div><div class="group">${c.books.map(m => `<button type="button" class="cell" data-book="${m.id}"><div class="ic" style="background:${COL[m.id] || '#8e8e93'}">${esc((book(m.id) || {}).icon || '•')}</div>
      <div class="m"><div class="t">${esc(m.name)}</div><div class="s">${L(m.from)} → ${L(m.to)}</div></div><div class="v ${m.change > 0 ? 'pos' : 'neg'}">${signed(m.change)}</div><span class="chev">›</span></button>`).join('')}</div>`);
}
function bellSheet() {
  const n = nudges();
  openX('Things that need you', n.length ? `<div class="group">${n.map(x => `<div class="nudge" data-nudge="${esc0(x.id)}"><div class="m">${esc(x.text)}<div class="detail" hidden>${esc(x.action.detail || '')}</div></div>
      <button type="button" class="act" data-nact="${esc0(x.id)}">${esc(x.action.label)}</button><button type="button" class="x" data-dismiss="${esc0(x.id)}" aria-label="Dismiss">×</button></div>`).join('')}</div>
    <div class="explain">These show only in the app; nothing is sent to your phone. Dismissed items come back only if something new happens.</div>`
    : `<p class="muted">Nothing needs you right now.</p>`);
}
function needsSheet() {
  const nd = S.sum.needsDecision || [];
  openX('Needs a look', `<p>Rows the rules couldn’t place with confidence. Tap one to move it to a book or change its category.</p>
    <div class="section"></div><div class="group">${nd.map(r => `<div class="cell" data-row="${esc0(r.row_id)}" role="button" tabindex="0"><div class="ic" style="background:var(--orange)">!</div>
      <div class="m"><div class="t">${esc(r.name)}</div><div class="s flag">${esc(r.reason)}</div></div><div class="v">${R(r.amount)}</div></div>`).join('')}</div>`);
}
function doNudge(id) {
  const x = (S.sum.nudges || []).find(n => n.id === id);
  if (!x) return;
  const a = x.action;
  if (a.kind === 'needs') return needsSheet();
  if (a.kind === 'book') { closeX(); return openBook(a.book, S.root); }
  if (a.kind === 'sources') { closeX(); return openSources(); }
  if (a.kind === 'search') { closeX(); S.act = {q: a.q, month: false, big: false, income: false, book: 'total'}; S.root = '';  return go('activity'); }
  const d = document.querySelector(`[data-nudge="${CSS.escape(id)}"] .detail`);
  if (d) d.hidden = !d.hidden;
}
function dismiss(id) {
  S.dismissed = [...new Set([...S.dismissed, id])].slice(-50);
  localStorage.setItem('dismissedNudges', JSON.stringify(S.dismissed));
  bellSheet(); redrawNav();
}
function redrawNav() {   // the bell dot and eye icon, without reloading the screens
  document.querySelectorAll('.screen .nav').forEach(n => {
    const back = n.querySelector('.back'), mid = n.querySelector('.mid');
    const t = document.createElement('div');
    t.innerHTML = navBar({back: back ? back.textContent : '', title: mid ? mid.textContent : ''});
    n.querySelector('.nav-r').replaceWith(t.firstElementChild.querySelector('.nav-r'));
  });
}

// ---------- Reports: all books for a year, this year vs last, tax ----------
async function reportsData() {
  if (!S.reports) S.reports = await api('/api/reports');
  return S.reports;
}
function reportsScreen() {
  const ck = S.sum.checks, R0 = S.rep;
  const checkLine = !ck ? `<div class="cell plain"><div class="ic" style="background:var(--fill)">✓</div><div class="m"><div class="t">Checks</div><div class="s">Statement checks aren’t available here</div></div></div>`
    : `<button type="button" class="cell" data-act="sources"><div class="ic" style="background:${ck.off.length ? 'var(--orange)' : 'var(--green)'}">${ck.off.length ? '!' : '✓'}</div>
       <div class="m"><div class="t">Checks</div><div class="s">${ck.off.length ? `${ck.off.length} of ${ck.files} statement files don’t add up` : `All ${ck.files} statement files add up`}</div></div><span class="chev">›</span></button>`;
  return `${navBar({title: 'Reports'})}<div class="largetitle">Reports</div>
  <div class="caption">All books together · data to ${dshort(S.sum.dataEnd)}</div>
  <div class="group">${checkLine}
    <button type="button" class="cell" data-act="sources"><div class="ic" style="background:#8e8e93">ⓘ</div><div class="m"><div class="t">Data sources</div><div class="s">Which statements and files these numbers come from</div></div><span class="chev">›</span></button>
    <button type="button" class="cell" data-act="export"><div class="ic" style="background:var(--btn)">⇩</div><div class="m"><div class="t">Export</div><div class="s">Download transactions as a CSV file</div></div><span class="chev">›</span></button></div>
  <div class="seg" role="tablist" style="margin-top:22px">${[['statements', 'Statements'], ['compare', 'Year vs year'], ['tax', 'Tax']].map(([k, t]) =>
    `<button type="button" role="tab" aria-selected="${k === R0.sec}" class="${k === R0.sec ? 'on' : ''}" data-rsec="${k}">${t}</button>`).join('')}</div>
  <div id="repBody" class="fadein"><div class="group skel"></div></div>`;
}
function fySelect(keys, cur, label) {
  return `<div class="periods one"><select id="rfySel" aria-label="${label || 'Financial year'}">${keys.map(f => `<option ${f === cur ? 'selected' : ''} value="${f}">FY ${f}</option>`).join('')}</select></div>`;
}
async function fillReports(tok) {
  const box = () => $('repBody'), R0 = S.rep;
  try {
    let h;
    if (R0.sec === 'statements') {
      const q = `fy=${R0.fy}`;
      const bal = '<div class="stmt-note">The balance sheet shows the latest balances; balances at each year end aren’t worked out yet.</div>';
      if (wide()) {
        const [i, bs, cf] = await Promise.all([api(`/api/books/total/income?${q}`), api('/api/books/total/balance'), api(`/api/books/total/cashflow?${q}`)]);
        if (tok !== rootTok) return;
        h = fySelect(S.sum.fyKeys, R0.fy) + `<div class="trio"><div class="trio-col"><div class="section">Income statement · FY ${R0.fy}</div>${incomeHTML(i)}</div>
          <div class="trio-col"><div class="section">Balance sheet · ${dshort(S.sum.dataEnd)}</div>${balanceHTML(bs)}${bal}</div>
          <div class="trio-col"><div class="section">Cash flow · FY ${R0.fy}</div>${cashHTML(cf)}</div></div>`;
      } else {
        h = `<div class="seg" style="margin-top:16px">${[['income', 'Income'], ['balance', 'Balance'], ['cashflow', 'Cash flow']].map(([k, t]) =>
          `<button type="button" class="${k === R0.st ? 'on' : ''}" data-rst="${k}">${t}</button>`).join('')}</div>`;
        if (R0.st === 'balance') h += `<div class="section">As of ${dshort(S.sum.dataEnd)}</div>` + balanceHTML(await api('/api/books/total/balance')) + bal;
        else h += fySelect(S.sum.fyKeys, R0.fy) + (R0.st === 'income' ? incomeHTML(await api(`/api/books/total/income?${q}`)) : cashHTML(await api(`/api/books/total/cashflow?${q}`)));
      }
    } else if (R0.sec === 'compare') {
      const r = await reportsData(), keys = Object.keys(r.compare || {});
      if (!keys.length) h = emptyBox('No years to compare yet.');
      else {
        const c = r.compare[R0.cfy] || r.compare[keys[0]];
        const val = (l, v) => v === null || v === undefined ? '<span class="muted">—</span>' : l.unit === '%' ? v + '%' : R(v);
        const chg = l => l.change === null || l.change === undefined ? '' : l.change === 0 ? '<span class="muted">no change</span>'
          : `<span class="${l.good === true ? 'pos' : l.good === false ? 'neg' : 'muted'}">${l.change > 0 ? '↑' : '↓'} ${l.unit === '%' ? Math.abs(l.change) + ' pts' : (S.hide ? MASK : Rplain(Math.abs(l.change)))}</span>`;
        h = fySelect(keys, c.fy) + `<div class="section">FY ${c.fy} vs FY ${c.prevFy}</div>
          <div class="caption" style="margin-top:-2px">${c.partial ? `${dshort(c.from)} – ${dshort(c.to)} in both years, so the months match` : 'Whole years, 1 Apr – 31 Mar'}</div>
          <div class="group stmt cmp wrap">${c.lines.map(l => `<div class="cell plain"><div class="m"><div class="t">${esc(l.label)}</div>
            <div class="s">${c.hasPrev ? `FY ${c.prevFy}: ${val(l, l.before)}` : 'No data for the year before'}</div></div>
            <div class="v"><div>${val(l, l.now)}</div><div class="s">${chg(l)}</div></div></div>`).join('')}</div>
          ${c.prevStartsLate ? `<div class="stmt-note">Your data for FY ${c.prevFy} starts on ${dshort(c.prevStartsLate)}, so that year looks smaller.</div>` : ''}
          <div class="stmt-note">${esc(c.note)}</div>`;
      }
    } else {
      const r = await reportsData(), t = r.tax;
      if (!t) h = emptyBox('Tax summary is coming next. It needs today’s dashboard refresh file, which isn’t here.');
      else {
        const keys = t.rows.map(x => x.fy), x = t.rows.find(y => y.fy === (R0.tfy || keys[0])) || t.rows[0];
        const match = (a, b) => a === null || b === null ? '' : Math.abs(a - b) <= Math.max(10, Math.abs(b) * 0.01) ? '<span class="pos">✓ matches</span>'
          : `<span class="pending">differs by ${S.hide ? MASK : Rplain(Math.abs(a - b))}</span>`;
        const sh = x.shares, cr = x.crypto, big = t.bigCredits.filter(b => b.fy === x.fy);
        h = fySelect(keys, x.fy) + `<div class="section">Income by head</div><div class="group stmt wrap">${x.heads.map(hd => `<div class="cell plain"><div class="m"><div class="t">${esc(hd.label)}</div>
            ${hd.dept !== null ? `<div class="s">Tax department (26AS/AIS): ${money(hd.dept)} · ${match(hd.bank, hd.dept)}</div>` : ''}</div><div class="v">${money(hd.bank)}</div></div>`).join('')}</div>
          ${x.flag ? `<div class="stmt-note">${esc(x.flag)}</div>` : ''}
          <div class="section">Tax paid</div><div class="group stmt">${x.tds ? stmtCell('TDS' + (x.tds.source ? ` (${x.tds.source})` : ''), x.tds.amount) : stmtCell('TDS', 'not in the tax files yet')}</div>
          <div class="section">Shares (Zerodha tax P&L${sh.quarters ? `, ${sh.quarters} of 4 quarters` : ''})</div><div class="group stmt">
            ${stmtCell('Short-term gains', sh.shortTerm)}${stmtCell('Long-term gains', sh.longTerm)}${stmtCell('Intraday', sh.intraday)}${stmtCell('F&O', sh.fno)}
            <div class="cell plain total"><div class="m"><div class="t">Total</div></div><div class="v">${money(sh.total)}</div></div></div>
          <div class="section">Crypto</div><div class="group stmt">
            ${stmtCell('Binance result (USD)', cr.binanceNetUsd === null ? null : (S.hide ? '$•••' : '$' + cr.binanceNetUsd.toLocaleString('en-IN')))}
            ${stmtCell('Moved into crypto', cr.movedIn)}${stmtCell('Taken out of crypto', cr.movedOut)}</div>
          ${big.length ? `<div class="section">Big credits to explain</div><div class="group">${big.map(b => `<div class="cell plain"><div class="m"><div class="t">${esc(b.name)}</div><div class="s">${dshort(b.date)} · ${esc(b.category)}</div></div><div class="v">${R(b.amount)}</div></div>`).join('')}</div>` : ''}
          ${x.notes.map(n => `<div class="stmt-note">${nice(n)}</div>`).join('')}
          <div class="stmt-note">From today’s dashboard refresh${t.made ? ` (${esc(when(t.made))})` : ''}. Read-only: a helper for filing, not a tax computation.</div>`;
      }
    }
    if (tok !== rootTok || !box()) return;
    box().innerHTML = h;
  } catch (e) { if (tok === rootTok && box()) box().innerHTML = failBox('this report', e); }
}

// ---------- Data sources: what the numbers are built on ----------
function openSources() {
  if (wide()) { openX('Data sources', '<div id="srcBody"></div>', 'wide'); return renderSources(++bookTok, $('srcBody')); }
  if (S.book === SOURCES) return;
  if (S.book) { S.book = null; }
  S.from = S.root;
  openBook(SOURCES, S.root);
}
async function renderSources(tok, panel) {
  const el = panel || $('scrBook');
  let h = panel ? '<p>What every number here is built on. Read-only.</p>' : `${navBar({back: ROOTNAME[S.from] || 'Home', title: 'Data sources'})}<div class="largetitle">Data sources</div>
    <div class="caption">What every number here is built on. Read-only.</div>`;
  el.innerHTML = h + '<div class="group skel"></div>';
  try {
    if (!S.sources) {
      if (RO()) throw new Error('This read-only copy was made before data sources were added.');
      S.sources = await api('/api/sources');
    }
    if (tok !== bookTok) return;
    const x = S.sources, T = x.totals, recent = (() => { const d = new Date(S.sum.dataEnd); d.setMonth(d.getMonth() - 12); return d.toISOString().slice(0, 7); })();
    h += `<div class="section">Summary</div><div class="group stmt">
      ${stmtCell('Bank rows read', T.rows.toLocaleString('en-IN'))}${stmtCell('Data up to', dshort(T.dataEnd))}
      ${stmtCell('Rows waiting for your decision', String(T.needs))}${stmtCell('Rows with no category', `${T.uncategorized} (${T.uncategorizedThisYear} this year)`)}
      ${stmtCell('Last refresh', T.loadedAt ? when(T.loadedAt) : (RO() ? $('copyNote').textContent : '—'))}${stmtCell('App version', T.version)}</div>`;
    if (!x.importsReadable) h += `<div class="stmt-note">The statement list in finance.db couldn’t be read, so files aren’t shown.</div>`;
    x.banks.forEach(b => {
      const gapsRecent = b.gaps.filter(g => monthKey(g) >= recent), gapsOld = b.gaps.length - gapsRecent.length;
      h += `<div class="section"><span>${esc(b.bank)}</span><span class="${b.addsUp ? 'pos' : 'pending'}">${b.addsUp ? '✓ adds up' : '! check'}</span></div><div class="group wrap">
        <div class="cell plain"><div class="m"><div class="t">Latest balance ${b.balance === null ? '' : money(b.balance)}</div>
          <div class="s">${b.balanceAsOf ? `as printed on ${dshort(b.balanceAsOf)}` : 'no balance printed'} · last row ${b.latest ? dshort(b.latest) : '—'} · ${b.rows.toLocaleString('en-IN')} rows</div></div></div>
        ${b.off.length ? `<div class="cell plain"><div class="m"><div class="t pending">Doesn’t add up</div><div class="s">${b.off.map(esc).join(', ')}</div></div></div>` : ''}
        ${gapsRecent.length ? `<div class="cell plain"><div class="m"><div class="t pending">No rows in ${gapsRecent.map(esc).join(', ')}</div><div class="s">A missing statement, or simply no use that month</div></div></div>` : ''}
        ${gapsOld ? `<div class="cell plain"><div class="m"><div class="s">${gapsOld} older quiet stretch${gapsOld > 1 ? 'es' : ''}: ${b.gaps.filter(g => monthKey(g) < recent).slice(0, 4).map(esc).join(', ')}${gapsOld > 4 ? '…' : ''}</div></div></div>` : ''}
        ${b.files.map(f => `<div class="cell plain"><div class="ic" style="background:var(--fill)">${f.upload ? '📲' : '📄'}</div><div class="m"><div class="t" style="white-space:normal;font-size:.8824rem">${esc(f.name)}</div>
          <div class="s">${f.from ? `${dshort(f.from)} – ${dshort(f.to)}` : 'no dates'} · ${f.rows} rows · ${f.use === 'used' ? 'used' : f.use === 'partly' ? 'partly used' : f.use === 'unused' ? 'not needed (covered by another file)' : esc(f.use || '')}${f.upload ? ' · added in the app' : ''}${f.imported ? ` · read ${esc(when(f.imported.replace(' ', 'T')))}` : ''}</div>
          ${f.ok ? '' : `<div class="s pending">${esc(f.check || 'doesn’t add up')}</div>`}</div><div class="v">${f.ok ? '<span class="pos">✓</span>' : '<span class="pending">!</span>'}</div></div>`).join('')}</div>`;
    });
    h += `<div class="section">Other sources</div><div class="group stmt">${x.other.map(o => `<div class="cell plain"><div class="m"><div class="t">${esc(o.name)}</div><div class="s">${esc(o.what)}</div></div>
      <div class="v" style="font-weight:400;font-size:.8824rem">${o.date ? `${o.changed ? 'changed ' : ''}${o.date.length > 10 ? esc(when(o.date)) : dshort(o.date)}` : '<span class="muted">not found</span>'}</div></div>`).join('')}</div>
      <div class="stmt-note">Statements stay on the laptop; finance.db is only read, never written by this app.</div>`;
    if (tok !== bookTok) return;
    el.innerHTML = h;
  } catch (e) { if (tok === bookTok) el.innerHTML = h + failBox('data sources', e); }
}
const monthKey = g => { const m = /([A-Z][a-z]{2}) (\d{4})$/.exec(g); return m ? m[2] + '-' + String(MON.indexOf(m[1]) + 1).padStart(2, '0') : ''; };

// ---------- "See the rows" behind a number ----------
const seeRows = id => `<button type="button" class="btn ghost see-rows" data-act="seerows" data-id="${id}">See the rows</button>`;
function seeRowsGo(id) {
  if (id === 'total') { S.act = {q: '', month: false, big: false, income: false, book: 'total'}; S.root = ''; return go('activity'); }
  if (S.book !== id) openBook(id, S.book ? S.from : S.root);
  S.sec = 'activity'; renderBook();
}

// ---------- search: jump to any book, row or report (Ctrl+K) ----------
const PLACES = () => [
  ['go:home', '⌂', 'Home', 'Everything you own'], ['go:activity', '☰', 'Activity', 'Every row, all books'],
  ['rep:statements', '▤', 'Statements', 'Reports · income, balance, cash flow'], ['rep:compare', '⇅', 'Year vs year', 'Reports · this year against last'],
  ['rep:tax', '₹', 'Tax', 'Reports · income by head, TDS'], ['sources', 'ⓘ', 'Data sources', 'Statements and files behind the numbers'],
  ['sources', '✓', 'Checks', 'Do all statement files add up'], ['export', '⇩', 'Export', 'Download a CSV'],
  ...(RO() ? [] : [['go:add', '＋', 'Add a statement', 'Upload an Excel statement']]),
  ...S.sum.books.map(b => [`book:${b.id}`, b.icon, b.id === 'total' ? 'All books' : b.name, ui(b.id, 'hero') || 'Book']),
];
function openFind() {
  openX('Search', `<input class="search find" type="search" id="findQ" placeholder="Books, reports, or a name, category or amount" aria-label="Search" autocomplete="off">
    <div id="findRes" role="listbox"></div><div class="countline">↑ ↓ to move · Enter to open · Esc to close</div>`);
  $('findQ').focus(); findFill();
}
let findTok = 0;
async function findFill() {
  const q = ($('findQ') || {}).value || '', ql = q.trim().toLowerCase(), tok = ++findTok;
  const item = (key, ic, t, s, col) => `<button type="button" class="cell" role="option" data-find="${esc0(key)}"><div class="ic" style="background:${col || 'var(--fill)'}">${esc(ic)}</div>
    <div class="m"><div class="t">${esc(t)}</div><div class="s">${esc(s)}</div></div><span class="chev">›</span></button>`;
  const places = PLACES().filter(p => !ql || (p[2] + ' ' + p[3]).toLowerCase().includes(ql)).slice(0, ql ? 6 : 20);
  let h = places.length ? `<div class="section">${ql ? 'Go to' : 'Places'}</div><div class="group">${places.map(p => item(p[0], p[1], p[2], p[3], p[0].startsWith('book:') ? COL[p[0].slice(5)] : null)).join('')}</div>` : '';
  $('findRes').innerHTML = h + (ql.length >= 2 ? '<div class="section">Rows</div><div class="group skel" style="min-height:60px"></div>' : '');
  if (ql.length < 2) return;
  try {
    const t = await fetchRows({q, book: 'total'}, 0, 8);
    if (tok !== findTok || !$('findRes')) return;
    S.found = t.rows;
    $('findRes').innerHTML = h + `<div class="section"><span>Rows</span><span>${t.count.toLocaleString('en-IN')}</span></div>` + (t.rows.length ? `<div class="group">${t.rows.map((r, i) =>
      `<button type="button" class="cell" role="option" data-find="row:${i}"><div class="ic" style="background:var(--fill)">${catIcon(r.category)}</div>
       <div class="m"><div class="t">${esc(r.name || '—')}</div><div class="s">${dm(r.date)} · ${esc(r.category)}</div></div><div class="v ${r.amount > 0 ? 'pos' : ''}">${signed(r.amount)}</div></button>`).join('')}</div>
       ${t.count > t.rows.length ? `<button type="button" class="more" data-find="all:${esc0(q)}">See all ${t.count.toLocaleString('en-IN')} in Activity</button>` : ''}` : emptyBox('No rows match.'));
  } catch (e) { if (tok === findTok && $('findRes')) $('findRes').innerHTML = h + failBox('rows', e); }
}
function findGo(key, el) {
  const [kind, val] = [key.slice(0, key.indexOf(':') < 0 ? key.length : key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  closeX();
  if (kind === 'go') return go(val);
  if (kind === 'book') return openBook(val, S.root);
  if (kind === 'rep') { S.rep.sec = val; S.root = ''; return go('reports'); }
  if (kind === 'sources') return openSources();
  if (kind === 'export') return exportSheet();
  if (kind === 'all') { S.act = {q: val, month: false, big: false, income: false, book: 'total'}; S.root = ''; return go('activity'); }
  if (kind === 'row') {
    const r = S.found[+val];
    if (r.rowId && !RO()) { S.rows = [r, ...S.rows]; return openSheet(r.rowId); }
    S.act = {q: r.name, month: false, big: false, income: false, book: 'total'}; S.root = ''; return go('activity');
  }
}

// ---------- Export a CSV ----------
function exportSheet() {
  openX('Export', `<p>Every transaction for the year you pick, all books together, as a CSV file for Excel or Numbers.</p>
    <label for="exFy">Which rows</label><select id="exFy"><option value="">All years</option>${S.sum.fyKeys.map(f => `<option value="${f}">FY ${f}</option>`).join('')}</select>
    <div class="err" id="exErr"></div>
    <button class="btn" type="button" data-act="download" style="margin-top:16px;width:100%">Download CSV</button>
    <p class="muted" style="margin-top:12px">The file is made here on this device; nothing is sent anywhere.</p>`);
}
async function downloadCSV(btn) {
  const fy = $('exFy').value, label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Preparing…'; $('exErr').textContent = '';
  try {
    let all = [], off = 0, t;
    do {
      const qs = new URLSearchParams({book: 'total', limit: 5000, offset: off}); if (fy) qs.set('fy', fy);
      t = await api('/api/transactions?' + qs); all = all.concat(t.rows); off += 5000;
    } while (off < t.count);
    const names = Object.fromEntries(S.sum.books.map(b => [b.id, b.name]));
    const cell = v => { if (typeof v === 'number') return String(v); const x = String(v ?? ''); return /[",\n\r]/.test(x) || /^[=+\-@]/.test(x) ? '"' + (/^[=+\-@]/.test(x) && isNaN(+x) ? "'" : '') + x.replace(/"/g, '""') + '"' : x; };
    const lines = [['Date', 'Book', 'Account', 'Name', 'Category', 'Amount', 'Direction'].join(',')].concat(
      all.map(r => [r.date, names[r.book] || r.book || '', r.account || '', r.name || '', r.category || '', r.amount, r.amount >= 0 ? 'in' : 'out'].map(cell).join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], {type: 'text/csv;charset=utf-8'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `Money transactions ${fy ? 'FY ' + fy : 'all years'}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    btn.textContent = `Downloaded ${all.length.toLocaleString('en-IN')} rows`;
  } catch (e) { $('exErr').textContent = 'Couldn’t make the file: ' + e.message; btn.textContent = label; }
  btn.disabled = false;
}

// ---------- privacy: hide amounts after 5 minutes idle, and when the app comes back ----------
const IDLE_MS = 5 * 60 * 1000;
let idleTimer;
function autoHide() { if (!S.hide && S.sum) { S.hide = true; localStorage.setItem('hideAmounts', '1'); drawAll(); } }
function poke() { clearTimeout(idleTimer); idleTimer = setTimeout(autoHide, IDLE_MS); }
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(e => document.addEventListener(e, poke, {passive: true, capture: true}));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autoHide(); else poke(); });
poke();
async function retry(btn) {
  btn.disabled = true; btn.textContent = 'Trying…';
  try { S.reports = S.sum && S.sum.reports || null; if (!RO()) S.sources = null; await load(); }
  catch (e) { btn.disabled = false; btn.textContent = 'Try again'; }
}

// ---------- loading and drawing ----------
async function load() {
  S.sum = await api('/api/books');
  S.reports = S.sum.reports || null; S.sources = S.sum.sources || null;   // the read-only copy carries both
  if (!S.fy) S.fy = S.sum.currentFY;
  if (!S.rep.fy) S.rep.fy = S.rep.cfy = S.sum.currentFY;
  $('cats').innerHTML = (S.sum.categories || []).map(c => `<option value="${esc(c)}">`).join('');
  $('sheetBook').innerHTML = S.sum.books.filter(b => b.id !== 'total').map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('') +
    '<option value="none">No book (own-account move)</option>';
  drawAll();
}
function drawAll() {
  renderSide(); renderRoot();
  if (S.book) renderBook();
}

// ---------- row editing (kept from step 2) ----------
function openSheet(rowId) {
  if (RO()) return;
  const r = S.rows.find(x => x.rowId === rowId) || (S.sum.needsDecision || []).map(n => ({rowId: n.row_id, name: n.name, date: n.date, amount: n.amount, category: n.category, book: n.book})).find(x => x.rowId === rowId);
  S.editing = {rowId, book: r ? r.book : null, category: r ? r.category : ''};
  $('sheetRow').textContent = r ? `${String(r.name || '').replace(/\d{9,}/g, m => '••' + m.slice(-4))} · ${dshort(r.date)} · ${S.hide ? '•••••' : Rplain(r.amount)}` : rowId;
  $('sheetBook').value = r && r.book ? r.book : 'none';
  $('sheetCat').value = r ? r.category : '';
  $('sheetWhy').value = '';
  $('sheetErr').textContent = '';
  closeX();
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

// ---------- events ----------
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-sort],[data-find],[data-book],[data-back],[data-sec],[data-st],[data-rsec],[data-rst],[data-go],[data-row],[data-act],[data-explain],[data-chip],[data-bookchip],[data-more],[data-nact],[data-dismiss]');
  if (!t) return;
  const d = t.dataset;
  if (d.dismiss) return dismiss(d.dismiss);
  if (d.find) return findGo(d.find, t);
  if (d.sort) {
    const g = d.scope === 'root', A = g ? S.act : S.bact, cur = A.sort || 'date', curDesc = A.sort ? !!A.desc : true;
    A.desc = d.sort === cur ? !curDesc : (d.sort === 'date' || d.sort === 'amount');
    A.sort = d.sort;
    return fillList(g ? 'rootList' : 'bookList', A, g);
  }
  if (d.nact) return doNudge(d.nact);
  if (d.explain) return explain(d.explain);
  if (d.book) { closeX(); if (S.book && S.book !== d.book) { S.book = null; } return S.book === d.book ? null : openBook(d.book, S.book ? S.from : S.root); }
  if ('back' in d) return closeBook();
  if (d.sec) { S.sec = d.sec; $('scrBook').scrollTo({top: 0}); return renderBook(); }
  if (d.st) { S.st = d.st; return renderBook(); }
  if (d.rsec) { S.rep.sec = d.rsec; return renderRoot(); }
  if (d.rst) { S.rep.st = d.rst; return renderRoot(); }
  if (d.go) return go(d.go);
  if (d.row) return openSheet(d.row);
  if (d.more) { const g = d.more === 'rootList'; return fillList(d.more, g ? S.act : S.bact, g, true); }
  if (d.chip || d.bookchip) {
    const g = !S.book || !t.closest('#scrBook'), A = g ? S.act : S.bact;
    if (d.chip) A[d.chip] = !A[d.chip]; else A.book = d.bookchip;
    t.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.chip ? !!A[c.dataset.chip] : c.dataset.bookchip === A.book));
    return fillList(g ? 'rootList' : 'bookList', A, g);
  }
  const a = d.act;
  if (a === 'hide') { S.hide = !S.hide; localStorage.setItem('hideAmounts', S.hide ? '1' : '0'); return drawAll(); }
  if (a === 'bell') return bellSheet();
  if (a === 'changed') return changedSheet();
  if (a === 'needs') return needsSheet();
  if (a === 'reload') return reload(t);
  if (a === 'retry') return retry(t);
  if (a === 'sources') { closeX(); return openSources(); }
  if (a === 'seerows') { closeX(); return seeRowsGo(t.dataset.id); }
  if (a === 'export') return exportSheet();
  if (a === 'find') return openFind();
  if (a === 'download') return downloadCSV(t);
  if (a === 'clearfilters') {
    const g = t.dataset.scope === 'root', A = g ? S.act : S.bact;
    Object.assign(A, {q: '', month: false, big: false, income: false});
    return g ? renderRoot() : renderBook();
  }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('.cell[data-row],tr[data-row]')) return openSheet(ev.target.dataset.row);
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k' && S.sum) { ev.preventDefault(); return openFind(); }
  if (ev.target.id === 'findQ' || ev.target.closest && ev.target.closest('#findRes')) {
    const items = [...document.querySelectorAll('#findRes [data-find]')], i = items.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown') { ev.preventDefault(); (items[i + 1] || items[0])?.focus(); return; }
    if (ev.key === 'ArrowUp') { ev.preventDefault(); (i <= 0 ? $('findQ') : items[i - 1]).focus(); return; }
    if (ev.key === 'Enter' && ev.target.id === 'findQ' && items[0]) { ev.preventDefault(); items[0].click(); return; }
  }
  if (ev.key !== 'Escape') return;
  if ($('xSheet').classList.contains('on')) closeX();
  else if ($('sheet').classList.contains('on')) $('sheet').classList.remove('on');
  else if ($('upSheet').classList.contains('on')) upClose();
  else if (S.book) closeBook();
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'fySel') { S.fy = ev.target.value; S.month = ''; renderBook(); }
  if (ev.target.id === 'mSel') { S.month = ev.target.value; renderBook(); }
  if (ev.target.id === 'rfySel') { S.rep[S.rep.sec === 'compare' ? 'cfy' : S.rep.sec === 'tax' ? 'tfy' : 'fy'] = ev.target.value; renderRoot(); }
});
let qTimer;
document.addEventListener('input', ev => {
  if (ev.target.id === 'findQ') { clearTimeout(qTimer); qTimer = setTimeout(findFill, 180); return; }
  if (ev.target.id !== 'q') return;
  const g = ev.target.dataset.scope === 'root', A = g ? S.act : S.bact;
  A.q = ev.target.value;   // kept at once, so letters typed while it loads aren't lost
  clearTimeout(qTimer);
  qTimer = setTimeout(() => fillList(g ? 'rootList' : 'bookList', A, g), 280);
});
// large title collapses into the bar as you scroll, like iPhone apps
document.querySelectorAll('.screen').forEach(sc => sc.addEventListener('scroll', () => {
  const n = sc.querySelector('.nav');
  if (n) n.classList.toggle('scrolled', sc.scrollTop > 40);
}, {passive: true}));
matchMedia('(min-width: 1024px)').addEventListener('change', () => S.sum && drawAll());
async function reload(btn) {
  btn.textContent = 'Refreshing…'; btn.disabled = true;
  try { await api('/api/reload', {method: 'POST', headers: {'X-Finance-App': '1'}}); await load(); }
  catch (e) { btn.textContent = 'Refresh failed'; }
}
$('xClose').onclick = closeX;
$('xSheet').onclick = ev => { if (ev.target.id === 'xSheet') closeX(); };
$('sheetClose').onclick = () => $('sheet').classList.remove('on');
$('sheet').onclick = ev => { if (ev.target.id === 'sheet') $('sheet').classList.remove('on'); };
$('sheetSave').onclick = () => save(false);
$('sheetUndo').onclick = () => save(true);
$('sideAdd').onclick = () => upOpen();

// ---------- add a statement (step 3) ----------
const U = {file: null, bank: '', preview: null, banks: [], timer: null};
const H = {'X-Finance-App': '1'};
function upOpen() { if (RO()) return; $('upSheet').classList.add('on'); upChoose(); }
function upClose() { if (U.preview && U.preview.token && !U.preview.added) api('/api/upload/cancel', {method: 'POST', headers: {...H, 'Content-Type': 'application/json'}, body: JSON.stringify({token: U.preview.token})}).catch(() => {}); U.preview = null; clearInterval(U.timer); $('upSheet').classList.remove('on'); }
async function upChoose(msg) {
  if (!U.banks.length) U.banks = (await api('/api/upload/banks')).banks;
  const st = await api('/api/upload/status');
  if (st.state === 'running') return upProgress();
  $('upBody').innerHTML = `
    <label class="drop" id="drop">📄 Drop an Excel statement here<br><span class="muted">or tap to pick from Files (.xls, .xlsx)</span><input type="file" id="upFile" accept=".xls,.xlsx"></label>
    <div id="upPicked" class="muted" style="margin-top:8px"></div>
    <label for="upBank">Bank</label>
    <select id="upBank"><option value="">Work it out from the file name</option>${U.banks.map(b => `<option ${b === U.bank ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
    <div class="err" id="upErr">${esc(msg || '')}</div>
    <p class="muted" style="margin:14px 4px">The server reads the file first and shows what’s in it. Nothing is added until you say so. Passwords stay on the server.</p>
    <button class="btn" type="button" id="upCheck" ${U.file ? '' : 'disabled'}>Check the file</button>`;
  if (U.file) $('upPicked').textContent = U.file.name;
}
function upPick(f) {
  if (!f) return;
  U.file = f; $('upPicked').textContent = f.name;
  $('upCheck').disabled = false;
}
async function upCheck() {
  U.bank = $('upBank').value;
  $('upBody').innerHTML = `<p class="muted" style="margin:24px 4px">Reading ${esc(U.file.name)}… (Excel opens it on the laptop; this takes a few seconds)</p>`;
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
  let h = `<div class="card"><div class="label">${esc(p.bank)}${p.guessed ? ' · worked out from the name' : ''}</div>`;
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
  h += `</div><div class="btns" style="display:flex;gap:10px;margin-top:16px"><button class="btn ghost" type="button" id="upBack">Choose another</button>
    ${p.canAdd ? `<button class="btn" type="button" id="upAdd">Add and refresh</button>` : ''}</div>`;
  if (p.canAdd) h += `<p class="muted" style="margin-top:10px">Adds the file to ${esc(p.bank)}'s statements folder and runs the usual refresh (about a minute). Both dashboards update too.</p>`;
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
    let h = `<div class="card"><div class="label">${esc(st.file || '')} → ${esc(st.bank || '')}</div>${steps || '<div class="muted" style="padding:10px 0">Starting…</div>'}</div>`;
    if (st.state === 'running') h += `<p class="muted" style="margin-top:12px">Refreshing… you can close this; it keeps going.</p>`;
    if (st.state === 'done') { h += `<p class="ok" style="font-weight:600;margin-top:12px">Done. Every screen now includes it.</p><button class="btn" type="button" id="upFinish" style="margin-top:14px">Show me</button>`; clearInterval(U.timer); }
    if (st.state === 'failed') { h += `<div class="err">The refresh stopped: ${esc(st.error)}. The file is filed; the next refresh will pick it up.</div>`; clearInterval(U.timer); }
    $('upBody').innerHTML = h;
  };
  clearInterval(U.timer); draw(); U.timer = setInterval(draw, 2000);
}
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

if (RO()) document.body.classList.add('ro');
if (!window.SNAPSHOT) load().catch(e => { $('scrRoot').innerHTML = `<div class="largetitle">Home</div><div class="group" style="margin-top:16px"><div class="empty err">The server didn’t answer: ${esc(e.message)}</div></div>`; });
