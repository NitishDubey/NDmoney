/* Read-only snapshot: unlock screen, in-browser decryption, and answers to the page's questions from the file.
   This file and the page hold no finance data. The data comes only from finance-data.enc, which is encrypted on
   the laptop by today's phone_crypto.mjs (AES-256-GCM, key from the passphrase via PBKDF2-SHA256, 600,000 rounds).
   The decryption below is the same as today's phone page (hig/phone_shell.js). The passphrase stays in memory only. */
window.SNAPSHOT = true;
(() => {
const $ = id => document.getElementById(id);
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function keyFrom(pass, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
}
async function gunzip(buf) { const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); }
async function decryptEnv(env, pass) {
  if (!env || env.v !== 1 || env.kdf !== 'PBKDF2-SHA256') throw new Error('This is not a finance data file.');
  const k = await keyFrom(pass, b64(env.salt), env.iter);
  let plain;
  try { plain = new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(env.iv)}, k, b64(env.ct))); }
  catch (e) { throw new Error('Wrong passphrase, or the file is damaged.'); }
  if (env.gz) plain = await gunzip(plain);
  return JSON.parse(new TextDecoder().decode(plain));
}

// The live app asks a server; here the same questions are answered from the decrypted snapshot.
function answer(D, path, opt) {
  if (opt && opt.method && opt.method !== 'GET') throw new Error('This is a read-only copy: changes can only be made on the laptop.');
  const u = new URL(path, 'https://x'), q = Object.fromEntries(u.searchParams);
  if (u.pathname === '/api/books') return D.summary;
  let m = u.pathname.match(/^\/api\/books\/([\w-]+)\/(income|cashflow)$/);
  if (m) { const k = `${m[1]}/${m[2]}?${q.month ? 'month=' + q.month : 'fy=' + q.fy}`; if (k in D.tabs) return D.tabs[k]; throw new Error('Not in this copy'); }
  m = u.pathname.match(/^\/api\/books\/([\w-]+)\/balance$/);
  if (m) return D.tabs[`${m[1]}/balance`];
  if (u.pathname === '/api/transactions') {
    let rows = D.rows[q.book || 'total'] || [];
    const per = q.month ? D.periods['month=' + q.month] : q.fy ? D.periods['fy=' + q.fy] : null;
    if (per) rows = rows.filter(r => r.date >= per[0] && r.date <= per[1]);
    if (q.q) { const s = q.q.toLowerCase(); rows = rows.filter(r => `${r.name} ${r.sub || ''} ${r.category} ${r.account || ''} ${r.amount}`.toLowerCase().includes(s)); }
    const off = +q.offset || 0, lim = Math.min(+q.limit || 200, 5000);
    return {count: rows.length, offset: off, rows: rows.slice(off, off + lim)};
  }
  throw new Error('This is a read-only copy: that part needs the laptop.');
}

async function unlock(ev) {
  ev.preventDefault();
  const pass = $('ulPass').value, msg = $('ulMsg'), btn = $('ulGo');
  if (!pass) return;
  btn.disabled = true; msg.className = 'muted'; msg.textContent = 'Unlocking… (a few seconds)';
  try {
    const r = await fetch('finance-data.enc', {cache: 'no-store'});
    if (!r.ok) throw new Error('The data file is missing (' + r.status + ').');
    const D = await decryptEnv(await r.json(), pass);
    $('ulPass').value = '';
    window.offlineApi = async (path, opt) => answer(D, path, opt);
    document.body.classList.remove('locked');
    $('copyNote').textContent = 'Read-only copy · last updated ' + new Date(D.made).toLocaleString('en-IN', {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
    await load();
  } catch (e) {
    msg.className = 'err'; msg.textContent = e.message; btn.disabled = false; $('ulPass').select();
  }
}
document.addEventListener('DOMContentLoaded', () => {
  if (!window.crypto || !crypto.subtle || !window.DecompressionStream) {
    $('ulMsg').textContent = 'This browser can’t unlock the data (needs iOS 16.4 or newer, or a current Chrome/Edge).'; $('ulGo').disabled = true; return;
  }
  $('ulForm').addEventListener('submit', unlock);
  $('ulPass').focus();
});
})();
