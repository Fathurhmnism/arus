/* Penny — tracker keuangan pribadi. Data hanya di perangkat (localStorage).
   Catatan: kunci penyimpanan tetap 'arus.v2' (nama lama aplikasi) supaya data pengguna v1 tetap terbaca. */
(function () {
'use strict';
const KEY = 'arus.v2';
const VERSION = '2.8.0';
/* Mode tersemat: Penny dibuka di dalam roundapp (iframe, alamat sama). */
const EMBED = (() => { try { return window.parent !== window && window.parent.location.origin === location.origin; } catch (e) { return false; } })();
function toRoundapp() { try { window.parent.postMessage({ type: 'roundapp:back' }, location.origin); } catch (e) { /* abaikan */ } }
const $ = s => document.querySelector(s);
const nf = new Intl.NumberFormat('en-US');
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const AV_COLORS = ['#2B3A55','#3A2E4F','#2E4A40','#4A3826','#4A2E33','#2A4048','#45402A','#353841'];

/* ---------- util ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const tstr = d => pad(d.getHours()) + '.' + pad(d.getMinutes());
const today = () => dstr(new Date());
const monthOf = s => s.slice(0, 7);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rp = n => (n < 0 ? '−' : '') + 'Rp' + nf.format(Math.round(Math.abs(n)));
function k(n) { const a = Math.abs(n), s = n < 0 ? '−' : '';
  if (a >= 1e9) return s + 'Rp' + (a / 1e9).toLocaleString('en-US', {maximumFractionDigits: 1}) + 'B';
  if (a >= 1e6) return s + 'Rp' + (a / 1e6).toLocaleString('en-US', {maximumFractionDigits: 2}) + 'M';
  if (a >= 1e3) return s + 'Rp' + Math.round(a / 1e3) + 'K';
  return s + 'Rp' + Math.round(a); }
const parseAmt = s => { const n = parseInt(String(s).replace(/\D/g, ''), 10); return isNaN(n) ? 0 : n; };
const monthLabel = m => MONTHS[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
/* bulan budget bisa mulai di tanggal tertentu (mis. tanggal gajian). Kunci periode = 'YYYY-MM' bulan tempat periode dimulai. */
const cycleDay = () => Math.min(28, Math.max(1, +(S && S.cycleDay) || 1));
const periodOf = s => { const cd = cycleDay(); return +s.slice(8, 10) >= cd ? s.slice(0, 7) : addMonth(s.slice(0, 7), -1); };
const periodStart = m => new Date(+m.slice(0, 4), +m.slice(5) - 1, cycleDay());
function periodLabel(m) {
  const cd = cycleDay(); if (cd === 1) return monthLabel(m);
  const a = periodStart(m), b = new Date(a.getFullYear(), a.getMonth() + 1, cd - 1);
  return `${cd} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]}${b.getFullYear() !== new Date().getFullYear() ? ' ' + b.getFullYear() : ''}`;
}
function addMonth(m, d) { let y = +m.slice(0, 4), mo = +m.slice(5) + d; while (mo > 12) { mo -= 12; y++; } while (mo < 1) { mo += 12; y--; } return y + '-' + pad(mo); }
function dateLabel(s) { if (s === today()) return 'Today'; const y = new Date(); y.setDate(y.getDate() - 1); if (s === dstr(y)) return 'Yesterday';
  const p = s.split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]); return DAYS[d.getDay()].slice(0, 3) + ', ' + MON[p[1] - 1] + ' ' + p[2]; }
const initials = n => { const w = String(n).replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/); return ((w[0] || '?')[0] + ((w[1] || '')[0] || (w[0] || '')[1] || '')).toUpperCase(); };
const avColor = n => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AV_COLORS[h % AV_COLORS.length]; };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const dayIndex = () => Math.floor(Date.now() / 864e5);
const pick = arr => arr[dayIndex() % arr.length];

/* ---------- data ---------- */
const DEFAULT_CATS = [
  ['Food & drinks','expense',['gofood','grabfood','shopeefood','kopi','coffee','kenangan','janji jiwa','fore','starbucks','mcd','kfc','resto','warung','bakso','mie','nasi','martabak','boba','mixue','chatime','teh','sate','ayam','pizza','burger','bakery','roti','cafe','kantin']],
  ['Transport','expense',['gojek','goride','gocar','grab','maxim','krl','commuter','mrt','lrt','transjakarta','kai','tol','parkir','bensin','pertamina','shell','bluebird','taksi','damri','whoosh']],
  ['Shopping','expense',['indomaret','alfamart','alfamidi','superindo','hypermart','lottemart','shopee','tokopedia','lazada','tiktok','blibli','uniqlo','h&m','ikea','ace','informa','gramedia']],
  ['Bills & utilities','expense',['pln','token','listrik','pdam','bpjs','indihome','biznet','first media','myrepublic','iuran']],
  ['Phone & internet','expense',['pulsa','paket data','telkomsel','xl','axis','indosat','im3','tri','smartfren','by.u']],
  ['Rent','expense',['kos','kost','sewa','kontrakan','apartemen']],
  ['Entertainment & subscriptions','expense',['netflix','spotify','youtube','disney','vidio','steam','playstation','cgv','xxi','cinepolis','bioskop','apple.com','icloud','game']],
  ['Health','expense',['apotek','kimia farma','guardian','watsons','halodoc','klinik','rumah sakit','dokter']],
  ['Family & social','expense',['kirim ortu','orang tua','arisan','kondangan','hadiah']],
  ['Charity & zakat','expense',['sedekah','zakat','infaq','infak','donasi','kitabisa','masjid']],
  ['Other','expense',[]],
  ['Salary / allowance','income',['gaji','payroll','uang saku','honor','salary','allowance']],
  ['Bonus & THR','income',['bonus','thr','insentif']],
  ['Freelance & business','income',['invoice','project','proyek','jasa']],
  ['Cashback & refund','income',['cashback','refund','pengembalian']],
  ['Other income','income',[]]
];
const DEFAULT_ACCS = [
  ['Tunai','tunai'],['Mandiri','bank'],['BCA','bank'],['BRI','bank'],['Jago','bank'],['SeaBank','bank'],
  ['GoPay','ewallet'],['OVO','ewallet'],['ShopeePay','ewallet'],['DANA','ewallet'],['Stockbit','investasi','IDR'],['Binance','investasi','USD']
];
const KIND_LABEL = { bank: 'Bank account', ewallet: 'E-wallet', tunai: 'Cash', investasi: 'Investment' };
/* Tunai tidak dipakai di Penny: akunnya disembunyikan dari semua pilihan (data lama tetap tersimpan, tidak dihapus). */
const live = () => S.accounts.filter(a => a.kind !== 'tunai');

function freshState() {
  return {
    v: 2, name: '', setupDone: false,
    accounts: DEFAULT_ACCS.map(([name, kind, cur], i) => ({ id: 'a' + i, name, kind, currency: cur || 'IDR', initial: 0, initialCost: 0, valuation: null })).filter(a => a.kind !== 'tunai'),
    categories: DEFAULT_CATS.map(([name, kind, kw], i) => ({ id: 'c' + i, name, kind, kw })),
    transactions: [], inbox: [], merchantMap: {}, budget: 0, lastAccount: 'a6',
    rate: { usdIdr: 16500, date: null, auto: true }, lastBackup: null, hideWealth: false
  };
}
let S;
let storageOK = true;
const OLD_CAT_NAMES = { 'Makan & minum': 'Food & drinks', 'Belanja': 'Shopping', 'Tagihan & listrik': 'Bills & utilities', 'Pulsa & internet': 'Phone & internet', 'Kos / sewa': 'Rent', 'Hiburan & langganan': 'Entertainment & subscriptions', 'Kesehatan': 'Health', 'Keluarga & sosial': 'Family & social', 'Sedekah & zakat': 'Charity & zakat', 'Lainnya': 'Other', 'Gaji / uang saku': 'Salary / allowance', 'Freelance & usaha': 'Freelance & business', 'Pemasukan lain': 'Other income' };
function migrateLang() {
  // v2 berbahasa Inggris: nama kategori bawaan yang belum diubah pengguna ikut diterjemahkan.
  let ch = false; for (const c of S.categories) if (/^c\d+$/.test(c.id) && OLD_CAT_NAMES[c.name]) { c.name = OLD_CAT_NAMES[c.name]; ch = true; }
  if (ch) save();
}
/* v2.4: roundapp (alamat dasar sama) juga bisa menambah transaksi ke data ini.
   lastRaw = isi penyimpanan terakhir yang Penny baca/tulis. Kalau berbeda saat Penny mau menyimpan,
   berarti ada tambahan dari luar: transaksi baru dari luar digabung dulu supaya tidak tertimpa. */
let lastRaw = null;
function load() {
  try { const r = localStorage.getItem(KEY); lastRaw = r; if (r) { const d = JSON.parse(r); if (d && d.accounts && d.transactions) return Object.assign(freshState(), d); } }
  catch (e) { storageOK = false; }
  return freshState();
}
function mergeExternal() {
  let cur; try { cur = localStorage.getItem(KEY); } catch (e) { return; }
  if (!cur || cur === lastRaw) return;
  let ext, base; try { ext = JSON.parse(cur); base = lastRaw ? JSON.parse(lastRaw) : { transactions: [] }; } catch (e) { return; }
  if (!ext || !Array.isArray(ext.transactions)) return;
  const inBase = new Set((base.transactions || []).map(t => t.id)), mine = new Set(S.transactions.map(t => t.id));
  for (const t of ext.transactions) if (!inBase.has(t.id) && !mine.has(t.id)) S.transactions.push(t);
  if (ext.merchantMap) for (const k in ext.merchantMap) if (!(k in S.merchantMap)) S.merchantMap[k] = ext.merchantMap[k];
  // item Inbox yang sudah diselesaikan di roundapp jangan muncul lagi
  if (Array.isArray(ext.inbox)) { const now = new Set(ext.inbox.map(x => x.id)), was = new Set((base.inbox || []).map(x => x.id)); S.inbox = S.inbox.filter(x => !(was.has(x.id) && !now.has(x.id))); }
}
function save() { mergeExternal(); try { const raw = JSON.stringify(S); localStorage.setItem(KEY, raw); lastRaw = raw; storageOK = true; } catch (e) { storageOK = false; toast('Could not save. Is your phone storage full?'); } }
/* Saat Penny dibuka lagi (tab kembali aktif), baca ulang data supaya catatan dari roundapp langsung terlihat. */
function refreshFromStorage() {
  let cur; try { cur = localStorage.getItem(KEY); } catch (e) { return; }
  if (!cur || cur === lastRaw) return;
  if ($('#sheet') && $('#sheet').classList.contains('on')) { mergeExternal(); render(); return; }
  S = load(); render();
}
function commit() { save(); render(); }

const acc = id => S.accounts.find(a => a.id === id);
const cat = id => S.categories.find(c => c.id === id);

/* ---------- hitungan ---------- */
function rateOf(a) { return a.currency === 'USD' ? (S.rate.usdIdr || 0) : 1; }
function investCost(a) { let c = a.initialCost || 0; for (const t of S.transactions) if (t.type === 'transfer') { if (t.toId === a.id) c += t.amount; if (t.accountId === a.id) c -= t.amount; } return c; }
function accountValue(a) {
  if (a.kind === 'investasi') { if (a.assets && a.assets.length) return a.assets.reduce((s, x) => s + (x.value || 0), 0) * rateOf(a);
    const cost = investCost(a); if (!a.valuation) return cost; return a.valuation.value * rateOf(a) + (cost - a.valuation.costAt); }
  let b = a.initial || 0;
  for (const t of S.transactions) {
    if (t.accountId === a.id) b += t.type === 'income' ? t.amount : -t.amount;
    if (t.type === 'transfer' && t.toId === a.id) b += t.amount;
  }
  return b;
}
function wealth() { return S.accounts.reduce((s, a) => s + accountValue(a), 0); }
function spent(filterFn) { let s = 0; for (const t of S.transactions) if (t.type === 'expense' && !t.debt && filterFn(t)) s += t.amount; return s; }
function monthTotals(m) { let inc = 0, exp = 0; for (const t of S.transactions) { if (periodOf(t.date) !== m || t.debt) continue; if (t.type === 'income') inc += t.amount; if (t.type === 'expense') exp += t.amount; } return { inc, exp }; }
function daily() {
  const td = today(), m = periodOf(td), now = new Date();
  const ps = periodStart(m), next = new Date(ps.getFullYear(), ps.getMonth() + 1, ps.getDate()), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const left = Math.max(1, Math.round((next - t0) / 864e5));
  const before = spent(t => periodOf(t.date) === m && t.date < td), todaySpent = spent(t => t.date === td), month = before + todaySpent;
  const jatah = S.budget > 0 ? Math.max(0, (S.budget - before) / left) : 0;
  let mood = 'aman';
  if (S.budget > 0) { if (jatah <= 0) mood = todaySpent > 0 ? 'boncos' : 'hampir'; else { const p = todaySpent / jatah; mood = p > 1 ? 'boncos' : p >= 0.8 ? 'hampir' : 'aman'; } }
  return { todaySpent, jatah, mood, month, sisaBudget: S.budget - month, left, pct: jatah > 0 ? todaySpent / jatah : (todaySpent > 0 ? 2 : 0) };
}

/* ---------- Cuki (v2: jas + kacamata emas) ---------- */
const HAIR = '<g fill="#1A1410"><circle cx="34" cy="40" r="10"/><circle cx="38" cy="27" r="11"/><circle cx="50" cy="18" r="11"/><circle cx="63" cy="14" r="11"/><circle cx="76" cy="18" r="11"/><circle cx="86" cy="28" r="10.5"/><circle cx="88" cy="41" r="9"/><circle cx="48" cy="30" r="10"/><circle cx="62" cy="27" r="10"/><circle cx="75" cy="30" r="10"/></g><g fill="none" stroke="#3A2C22" stroke-width="1.4" stroke-linecap="round"><path d="M44 18a4 4 0 1 1 5 4"/><path d="M59 12a4 4 0 1 1 5 4"/><path d="M72 16a4 4 0 1 1 5 4"/><path d="M33 28a4 4 0 1 1 5 4"/><path d="M82 26a4 4 0 1 1 5 4"/></g>';
const SUIT = '<path d="M22 130c0-22 16-38 38-38s38 16 38 38z" fill="#1C2333"/><path d="M48 93l12 22 12-22z" fill="#F3EFE7"/><path d="M57.5 99h5l2 18-4.5 5-4.5-5z" fill="#C9A96E"/><path d="M48 93l12 22-7 6-11-24z" fill="#252E42"/><path d="M72 93l-12 22 7 6 11-24z" fill="#252E42"/><circle cx="83" cy="112" r="2" fill="#C9A96E"/>';
const SKIN = '#A8744C';
const GLASSES = '<g fill="none" stroke="#C9A96E" stroke-width="2.2"><circle cx="48" cy="56" r="8.5"/><circle cx="72" cy="56" r="8.5"/><path d="M56.5 56h7M39.5 54l-6-2M80.5 54l6-2"/></g>';
function cuki(mood, size) {
  size = size || 92; const h = Math.round(size * 130 / 120);
  const head = `<circle cx="60" cy="56" r="29" fill="${SKIN}"/><ellipse cx="31" cy="58" rx="4" ry="6" fill="${SKIN}"/><ellipse cx="89" cy="58" rx="4" ry="6" fill="${SKIN}"/>`;
  let face, cls = 'cuki-calm', label = 'Cuki, calm';
  if (mood === 'boncos') { label = 'Cuki, resigned'; cls = 'cuki-sigh';
    face = `<path d="M44 57h8M68 57h8" stroke="#1A1410" stroke-width="2.4" stroke-linecap="round"/><path d="M41 47l9 3M79 47l-9 3" stroke="#1A1410" stroke-width="2" stroke-linecap="round"/><path d="M52 74q8-5 16 0" fill="none" stroke="#5A3520" stroke-width="2.2" stroke-linecap="round"/><path d="M90 40q4 7 1 10q-3 3-6 0q-2-4 5-10z" fill="#8DB8F0" opacity=".85"/>`; }
  else if (mood === 'hampir') { label = 'Cuki, cautious';
    face = `<circle cx="48" cy="57" r="2.6" fill="#1A1410"/><circle cx="72" cy="57" r="2.6" fill="#1A1410"/><path d="M41 46l10-2M79 46l-10-2" stroke="#1A1410" stroke-width="2" stroke-linecap="round"/><path d="M53 73h14" stroke="#5A3520" stroke-width="2.2" stroke-linecap="round"/><path d="M89 42q3 6 1 8q-2 2-4 0q-2-3 3-8z" fill="#8DB8F0" opacity=".75"/>`; }
  else face = `<circle cx="48" cy="57" r="2.6" fill="#1A1410"/><circle cx="72" cy="57" r="2.6" fill="#1A1410"/><path d="M42 46q6-3 11 0M67 46q5-3 11 0" fill="none" stroke="#1A1410" stroke-width="2" stroke-linecap="round"/><path d="M51 71q9 7 18 0" fill="none" stroke="#5A3520" stroke-width="2.2" stroke-linecap="round"/>`;
  return `<svg class="${cls}" width="${size}" height="${h}" viewBox="0 0 120 130" role="img" aria-label="${label}">${SUIT}${head}${HAIR}${face}${GLASSES}</svg>`;
}
const COPY = {
  aman: { bubble: ['All in order. Keep the pace.', 'A calm wallet, a calm Cuki.', 'A tidy day. Carry on.'] },
  hampir: { bubble: ['Today\'s allowance is running thin. Essentials only.', 'Nearly at the limit. Perhaps tomorrow\'s coffee is homemade.'] },
  boncos: { bubble: ['Today\'s allowance is spent. We start fresh tomorrow.', 'A generous day. The wallet would like a rest.'] }
};
function saveToast(t, mood) {
  if (t.type === 'income') return pick([`${k(t.amount)} in. Lovely, no need to spend it all at once.`, `Recorded: ${k(t.amount)} income.`]);
  if (t.type === 'transfer') return `Recorded: moved ${k(t.amount)} to ${acc(t.toId) ? acc(t.toId).name : 'another account'}.`;
  const what = t.merchant || (cat(t.categoryId) || {}).name || 'spending';
  if (mood === 'boncos') return pick([`${k(t.amount)} on ${what}. Today's allowance is spent, gently now.`, `Recorded, ${k(t.amount)} on ${what}. A lighter touch tomorrow.`]);
  return pick([`Recorded: ${k(t.amount)} on ${what}.`, `${k(t.amount)} on ${what}, noted.`]);
}

/* ---------- saran kategori ---------- */
function suggestCats(merchant, text, kind) {
  const list = S.categories.filter(c => c.kind === kind), out = [];
  const m = norm(merchant), t = norm(text);
  if (m && S.merchantMap[m] && cat(S.merchantMap[m]) && cat(S.merchantMap[m]).kind === kind) out.push(S.merchantMap[m]);
  for (const c of list) for (const kw of (c.kw || [])) { const w = norm(kw); if (w && ((' ' + m + ' ').includes(' ' + w) || (' ' + t + ' ').includes(' ' + w))) { if (!out.includes(c.id)) out.push(c.id); break; } }
  const freq = {}; for (const tx of S.transactions.slice(-200)) if (tx.categoryId && cat(tx.categoryId) && cat(tx.categoryId).kind === kind) freq[tx.categoryId] = (freq[tx.categoryId] || 0) + 1;
  Object.keys(freq).sort((a, b) => freq[b] - freq[a]).forEach(id => { if (!out.includes(id)) out.push(id); });
  list.forEach(c => { if (!out.includes(c.id)) out.push(c.id); });
  return out;
}
function learn(merchant, catId) { const m = norm(merchant); if (m && catId) S.merchantMap[m] = catId; }

/* ---------- kotak masuk ---------- */
function matchAccount(app) {
  const a = norm(app); if (!a) return null;
  return (live().find(x => norm(x.name) === a) || live().find(x => a.includes(norm(x.name)) || norm(x.name).includes(a)) || {}).id || null;
}
/* Kunci unik tiap notifikasi. Disimpan di S.seen supaya file kotak-masuk yang disinkron berulang kali
   (atau item yang sudah di-Dismiss) tidak masuk lagi ke Inbox. */
function seenKey(e, at) { return [norm(e.app), norm(e.title), norm(e.body), isNaN(at) ? '' : Math.floor(at / 60000)].join('|'); }
/* Notifikasi tanpa jam dikenali dari tanggal + urutan kemunculannya di file (file hanya bertambah di belakang). */
function dayKey(e, at, n) { return [norm(e.app), norm(e.title), norm(e.body), 'd' + dstr(at), n].join('|'); }
function rawOf(x, at) { return x.app + '|' + x.title + '|' + x.body + '|' + dstr(at); }
function makeItem(id, e, at, noTime) {
  const p = ArusParser.parse(e);
  const item = { id, at: at.toISOString(), app: e.app, title: e.title, body: e.body, p, pv: ArusParser.PV, accountId: matchAccount(e.app), status: p.skip ? 'skipped' : 'pending', ui: {} };
  if (noTime) item.noTime = true;
  if (p.skip) return item;
  item.ui.type = p.direction === 'in' ? 'income' : p.direction === 'out' ? 'expense' : null;
  const from = p.from && matchAccount(p.from);
  /* "Pemindahan Dana", "Sumber Dana", "Dana masuk" dst. bukan akun DANA. */
  const txt = norm(e.title + ' ' + e.body).replace(/\b(pemindahan|sumber|transfer|kirim|penerimaan|tarik|penarikan|pengembalian) dana\b|\bdana (masuk|keluar|diterima|dikembalikan|telah|rp)\b/g, ' ');
  const own = S.accounts.find(a => a.id !== item.accountId && new RegExp('\\b' + norm(a.name) + '\\b').test(txt));
  if (from && from !== item.accountId) { item.ui.type = 'transfer'; item.ui.toId = from; if (!p.fromSure) item.ui.check = true; }
  else if (own && (p.kind === 'topup' || p.kind === 'transfer') && p.direction === 'out') { item.ui.type = 'transfer'; item.ui.toId = own.id; }
  if (item.ui.type === 'expense' || item.ui.type === 'income') item.ui.catId = (suggestCats(p.merchant, e.title + ' ' + e.body, item.ui.type)[0]);
  return item;
}
/* Item yang dibaca parser versi lama dibaca ulang sekali. Yang sudah diubah tangan ("It's a transaction") dibiarkan. */
function reparseInbox() {
  let n = 0;
  S.inbox = S.inbox.map(it => {
    if (it.pv === ArusParser.PV || it.pairId || (it.status === 'pending' && it.p && it.p.reason)) return it;
    n++;
    const noTime = it.noTime || !/\d{1,2}[:.]\d{2}/.test((it.title + ' ' + it.body).replace(/(rp|idr)\s*[\d.,]+/gi, ' '));
    const at = new Date(it.at); if (noTime) at.setHours(12, 0, 0, 0);
    return makeItem(it.id, it, at, noTime);
  });
  if (n) { pairTransfers(); markDups(); save(); }
  return n;
}
function ingest(entries) {
  let added = 0, skipped = 0, repeat = 0;
  if (!Array.isArray(S.seen)) S.seen = [];
  const seen = new Set(S.seen), nth = {};
  for (const e of entries) {
    const at = ArusParser.parseTime(e.time);
    let key;
    if (e.noTime) {
      const base = dayKey(e, at, ''), n = nth[base] = (nth[base] || 0) + 1;
      key = base + n;
      /* Kunci versi lama memakai menit saat Sync. Kalau ada untuk hari itu, notifikasi ini sudah pernah masuk. */
      const pre = [norm(e.app), norm(e.title), norm(e.body), ''].join('|');
      const old = !seen.has(key) && S.seen.some(k => k.startsWith(pre) && /^\d+$/.test(k.slice(pre.length)) && dstr(new Date(+k.slice(pre.length) * 60000)) === dstr(at));
      if (seen.has(key) || old) { repeat++; if (old) { seen.add(key); S.seen.push(key); } continue; }
      seen.add(key); S.seen.push(key);
      const raw = rawOf(e, at);
      if (n <= S.transactions.filter(x => x.rawKey === raw).length + S.inbox.filter(x => rawOf(x, new Date(x.at)) === raw).length) continue;
    } else {
      key = seenKey(e, at);
      if (seen.has(key)) { repeat++; continue; }
      seen.add(key); S.seen.push(key);
      const dup = S.inbox.find(x => x.app === e.app && x.body === e.body && x.title === e.title && Math.abs(new Date(x.at) - at) < 180000);
      if (dup || S.transactions.find(x => x.rawKey && x.rawKey === rawOf(e, at))) continue;
    }
    const item = makeItem(uid(), e, at, e.noTime);
    if (item.status === 'pending') added++; else skipped++;
    S.inbox.push(item);
  }
  pairTransfers();
  S.inbox = S.inbox.filter(x => x.status !== 'skipped' || Date.now() - new Date(x.at) < 7 * 864e5);
  if (S.seen.length > 6000) S.seen = S.seen.slice(-6000);
  markDups();
  save();
  return { added, skipped, repeat };
}
/* Teks kotak-masuk (format @@ARUS) dari Shortcuts, tombol Sync, atau file impor. */
/* Blok @@SALDO di file Sync: menyamakan saldo akun dengan saldo bank (sama seperti "Actual balance now").
   Format:  @@SALDO / id: <unik> / NamaAkun: 1000000 ...  Satu id hanya diterapkan sekali. */
function applyBalanceBlocks(txt) {
  const out = []; if (!Array.isArray(S.seen)) S.seen = [];
  String(txt || '').replace(/\r/g, '').split(/^@@/m).forEach(block => {
    if (!/^SALDO\b/i.test(block)) return;
    const lines = block.split('\n').slice(1); let id = '';
    const pairs = [];
    for (const line of lines) {
      const m = /^\s*([^:]+?)\s*:\s*(.+?)\s*$/.exec(line); if (!m) continue;
      if (/^id$/i.test(m[1])) { id = m[2]; continue; }
      const a = live().find(x => norm(x.name) === norm(m[1])); const v = parseAmt(m[2]);
      if (a && a.kind !== 'investasi' && !isNaN(v)) pairs.push([a, v]);
    }
    const key = 'saldo|' + id; if (!id || S.seen.includes(key)) return;
    S.seen.push(key);
    for (const [a, v] of pairs) { const before = accountValue(a); a.initial += v - before; out.push([a.name, before, v]); }
  });
  return out;
}
function importInboxText(txt) {
  const bal = /^@@SALDO/mi.test(txt) ? applyBalanceBlocks(txt) : [];
  if (bal.length) { save(); setTimeout(() => toast(`Balances updated: ${bal.map(b => b[0]).join(', ')}.`), 300); }
  const entries = ArusParser.parseInboxText(txt.replace(/^@@SALDO[\s\S]*?(?=^@@|(?![\s\S]))/gm, ''));
  if (!entries.length) { if (!bal.length) toast(/^@@SALDO/mi.test(txt) ? 'These balances were already applied.' : 'No notifications found in that file.'); return null; }
  const r = ingest(entries);
  setTimeout(() => toast(r.added ? `${r.added} new transaction${r.added > 1 ? 's' : ''} in your inbox.` : 'No new transactions. Everything here was already synced.'), 300);
  return r;
}
function pairTransfers() {
  const pend = S.inbox.filter(x => x.status === 'pending' && !x.pairId && x.p && x.p.amount);
  for (const a of pend) {
    if (a.pairId || a.p.direction !== 'out') continue;
    const b = pend.find(y => !y.pairId && y !== a && y.p.direction === 'in' && y.p.amount === a.p.amount && y.accountId && y.accountId !== a.accountId && (a.noTime || y.noTime ? dstr(new Date(y.at)) === dstr(new Date(a.at)) : Math.abs(new Date(y.at) - new Date(a.at)) <= 3600000));
    if (b) { a.pairId = b.id; b.pairId = a.id; }
  }
}
function importFromHash() {
  const h = location.hash;
  if (!h.startsWith('#inbox=')) return false;
  let txt = '';
  try {
    const b64 = decodeURIComponent(h.slice(7)).replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '');
    const bin = atob(b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    txt = new TextDecoder('utf-8').decode(bytes);
  } catch (e) { toast('Could not read the data from Shortcuts.'); }
  history.replaceState(null, '', location.pathname + '#kotak');
  if (txt) importInboxText(txt);
  return true;
}
/* Untuk transfer dari notifikasi "uang masuk", akun yang dipilih (ui.toId) adalah ASAL uangnya. */
function inboxLegs(it) { const inn = it.p.direction === 'in'; return inn ? { from: it.ui.toId, to: it.accountId } : { from: it.accountId, to: it.ui.toId }; }
function saveInboxItem(it) {
  const at = new Date(it.at), ty = it.ui.type;
  const t = { id: uid(), date: dstr(at), time: tstr(at), type: ty, amount: it.p.amount, accountId: it.accountId, merchant: it.p.merchant || '', note: '', source: 'notif', rawKey: it.app + '|' + it.title + '|' + it.body + '|' + dstr(at) };
  if (ty === 'transfer') { const l = inboxLegs(it); t.accountId = l.from; t.toId = l.to; } else { t.categoryId = it.ui.catId; learn(t.merchant, t.categoryId); }
  S.transactions.push(t);
  S.inbox = S.inbox.filter(x => x.id !== it.id);
  return t;
}
/* Transaksi yang sudah dicatat manual dengan nominal sama, akun sama (atau tanpa akun), di tanggal yang sama atau selisih 1 hari.
   Item seperti ini ditandai dan tidak ikut "Save all", supaya data lama yang di-Sync tidak tercatat dobel. */
function likelyRecorded(it) {
  if (!it.p || !it.p.amount) return null;
  const d = new Date(it.at); d.setHours(12, 0, 0, 0);
  const used = new Set(S.inbox.filter(x => x !== it && x._dupOf).map(x => x._dupOf));
  return S.transactions.find(t => !used.has(t.id) && !t.rawKey && Math.round(t.amount) === Math.round(it.p.amount) &&
    (!it.accountId || !t.accountId || t.accountId === it.accountId || t.toId === it.accountId) &&
    Math.abs(new Date(t.date + 'T12:00:00') - d) <= 864e5) || null;
}
function txById(id) { return S.transactions.find(t => t.id === id); }
function txLabel(t) { const c = t.categoryId && cat(t.categoryId); return [t.merchant || t.note || (c && c.name) || 'Transaction', dateLabel(t.date), t.time || ''].filter(Boolean).join(' · '); }
function markDups() { S.inbox.forEach(it => { delete it._dupOf; }); for (const it of S.inbox) { if (it.status !== 'pending') continue; const t = likelyRecorded(it); if (t) it._dupOf = t.id; } }
function itemReady(it) {
  if (!it.accountId || !it.p.amount || !it.ui.type) return false;
  if (it.ui.type === 'transfer') return !!it.ui.toId && it.ui.toId !== it.accountId;
  return !!it.ui.catId;
}

/* ---------- tampilan ---------- */
let curMonth = periodOf(today()), filter = 'all', query = '';
const VIEWS = ['beranda', 'kotak', 'riwayat', 'aset', 'budget', 'pengaturan', 'lainnya', 'akun', 'wishlist', 'debts', 'shopping'];
const view = () => { const h = location.hash.replace('#', ''); return VIEWS.includes(h) ? h : 'beranda'; };
function header(title, sub, right, back) {
  return (back ? `<button class="back" data-act="back" aria-label="Back"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Back</span></button>` : '')
    + `<header class="top${back ? ' sub' : ''}"><div><div class="d">${esc(sub)}</div><h1>${esc(title)}</h1></div><div class="r">${right || ''}</div></header>`;
}
let prevView = null;
function reasonEn(r) {
  if (!r) return 'Not a transaction';
  if (/^Notifikasi investasi/.test(r)) return 'Investment notification (values are updated manually)';
  if (/^Bukan transaksi/.test(r)) return 'Not a transaction' + r.replace(/^Bukan transaksi/, '');
  if (/^Transaksi gagal/.test(r)) return 'Failed transaction';
  if (/^Belum dibayar/.test(r)) return 'Not paid yet';
  if (/^Tidak ada nominal/.test(r)) return 'No amount found';
  if (/^Sepertinya promo\/info/.test(r)) return 'Looks like a promo or info' + r.replace(/^Sepertinya promo\/info/, '');
  return r;
}
function txRow(t, withDate) {
  const a = acc(t.accountId), c = cat(t.categoryId);
  let title, sub, cls = '', sign = '−';
  if (t.debt) { const d = DEBTS().find(x => x.id === t.debt); title = (d ? d.person : t.merchant) || 'Debt'; sub = ['Debt', a ? a.name : '', t.time || ''].filter(Boolean).join(' · '); }
  else if (t.type === 'transfer') { title = 'Transfer'; sub = `${a ? a.name : '?'} → ${acc(t.toId) ? acc(t.toId).name : '?'}`; sign = ''; }
  else { title = t.merchant || (c ? c.name : 'Uncategorized'); sub = [t.merchant && c ? c.name : '', a ? a.name : '', t.time || ''].filter(Boolean).join(' · '); }
  if (t.type === 'income') { cls = 'plus'; sign = '+'; }
  const name = t.type === 'transfer' ? 'TF' : initials(title);
  return `<button class="row" data-act="${t.debt ? 'debt-open' : 'tx-edit'}" data-id="${t.debt || t.id}"${t.debt && !DEBTS().some(x => x.id === t.debt) ? ' disabled' : ''}><span class="av" style="background:${t.type === 'transfer' ? '#2A2D35' : avColor(title)}">${esc(name)}</span><span class="m"><b>${esc(title)}</b><span>${esc(sub)}${t.note ? ' · ' + esc(t.note) : ''}</span></span><span class="v num ${cls}">${sign}${nf.format(t.amount)}${withDate ? `<small>${esc(dateLabel(t.date))}</small>` : ''}</span></button>`;
}
const sortTx = list => list.slice().sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || (b.created || 0) - (a.created || 0));

function vOnboarding() {
  return `<div class="onb">${header(S.name ? 'Hello, ' + S.name : 'Hello', 'Welcome to Penny')}
  <div class="hero"><div class="who">${cuki('aman')}<div class="bubble">I'm Cuki, your wallet's assistant. Two things to start; the rest can wait.</div></div></div>
  <div class="box pad form">
    <label for="ob-name">What should I call you?<input id="ob-name" value="${esc(S.name)}" maxlength="20"></label>
    <label for="ob-budget">Monthly spending budget<div class="amtin"><span>Rp</span><input id="ob-budget" inputmode="numeric" placeholder="0" value="${S.budget ? nf.format(S.budget) : ''}"></div></label>
    <p class="note">Your monthly spending limit (excluding savings and investments). Penny uses it to fill your jars and set a daily allowance. Not sure yet? An estimate is fine; you can change it anytime.</p>
  </div>
  <div class="box pad form"><div class="lab">Current balance of each account (optional)</div>
  ${live().filter(a => a.kind !== 'investasi').map(a => `<label for="ob-${a.id}">${esc(a.name)}<input id="ob-${a.id}" inputmode="numeric" placeholder="0" data-amt value="${a.initial ? nf.format(a.initial) : ''}"></label>`).join('')}
  <p class="note">Investments can be added later on the Investments screen.</p></div>
  <button class="btn pri" data-act="ob-done">Get started</button>
  <div class="box pad form"><div class="lab">Used Penny (formerly Arus) before?</div><p class="note">Restore from a backup file (.json) and all your data comes back.</p><button class="btn" data-act="restore">Restore from backup</button></div></div>`;
}

/* ---------- dompet ---------- */
const CARD_SKIN = {
  bca: 'bca', bri: 'bri', mandiri: 'mandiri', seabank: 'seabank', jago: 'jago',
  gopay: 'gopay', ovo: 'ovo', shopeepay: 'shopeepay', dana: 'dana'
};
const skinOf = a => CARD_SKIN[norm(a.name).replace(/\s+/g, '')] || 'netral';
const walletTotal = () => S.accounts.filter(a => a.kind === 'bank' || a.kind === 'ewallet').reduce((s, a) => s + accountValue(a), 0);
const money = n => S.hideWealth ? 'Rp •••' : rp(n);
const STEP = 44, CARD_H = 206, WALLET_H = 150;
let selCard = null;
function greet() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

function vBeranda() {
  const banks = S.accounts.filter(a => a.kind === 'bank'), ews = S.accounts.filter(a => a.kind === 'ewallet');
  const pend = S.inbox.filter(x => x.status === 'pending').length;
  const eye = S.hideWealth ? '<path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/>' : '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
  let h = `<header class="top"><div class="hi"><span class="cuki-av">${cuki('aman', 38)}</span><div><div class="d">${greet()}, ${esc(S.name)}</div><h1>Wallet</h1></div></div>
    <div class="r"><button class="pill iconbtn" data-act="toggle-wealth" aria-label="${S.hideWealth ? 'Show balances' : 'Hide balances'}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">${eye}</svg></button></div></header>`;
  if (!storageOK) h += `<div class="box pad note">Storage is unavailable in this mode (Private Browsing?). Data will be lost when you close the page.</div>`;

  h += `<section class="wallet-stage" id="stage" aria-label="Bank cards">`;
  banks.forEach((a, i) => {
    const tx = sortTx(S.transactions.filter(t => t.accountId === a.id || t.toId === a.id)).slice(0, 4);
    h += `<button class="card skin-${skinOf(a)}" data-act="card" data-id="${a.id}" data-i="${i}" aria-label="${esc(a.name)} card, balance ${S.hideWealth ? 'hidden' : rp(accountValue(a))}">
      <span class="c-top"><span class="c-name">${esc(a.name)}</span><span class="c-bal num">${money(accountValue(a))}</span></span>
      <span class="c-sub"><span class="c-chip"></span><span class="c-no">SAVINGS${a.last4 ? ' · •••• ' + esc(a.last4) : ''}</span></span></button>
      <div class="card-detail" data-for="${a.id}"><div class="sec"><h2>${esc(a.name)} transactions</h2><button class="link" data-act="acc-edit" data-id="${a.id}">Manage</button></div>
      ${tx.length ? `<div class="list">${tx.map(t => txRow(t, true)).join('')}</div>` : `<div class="empty">No transactions in this account yet.</div>`}
      <button class="btn sm" data-act="card" data-id="${a.id}">Close</button></div>`;
  });
  h += `<div class="wallet" id="wallet"><span class="w-clasp"></span><div class="w-total"><span>Total balance · ${banks.length + ews.length} accounts</span><b class="num">${money(walletTotal())}</b>${wlSetAside() ? `<small class="num">${S.hideWealth ? 'Rp •••' : rp(wlSetAside())} set aside for wishlist</small>` : ''}</div></div></section>`;

  if (ews.length) h += `<div class="ew-wrap" id="ew"><div class="sec"><h2>E-wallet</h2></div><div class="ew-row">${ews.map(a => `<button class="ewc skin-${skinOf(a)}" data-act="acc-edit" data-id="${a.id}" aria-label="${esc(a.name)}, balance ${S.hideWealth ? 'hidden' : rp(accountValue(a))}"><span class="c-name">${esc(a.name)}</span><span class="num">${S.hideWealth ? '•••' : k(accountValue(a))}</span><span class="c-chip"></span></button>`).join('')}</div></div>`;

  h += `<div id="rest">`;
  h += featuresHome();
  const due = dueSoon(); if (due.length) { const d = due[0]; h += `<button class="chip" data-act="debt-open" data-id="${d.id}"><span>${esc(d.person)}: ${k(debtLeft(d))} · ${dueText(d).toLowerCase()}${due.length > 1 ? ` (+${due.length - 1} more)` : ''}</span><span>Open</span></button>`; }
  if (pend) h += `<button class="chip" data-act="go" data-to="kotak"><span>${pend} transaction${pend > 1 ? 's' : ''} from notifications to review.</span><span>Review</span></button>`;
  const recent = sortTx(S.transactions).slice(0, 6);
  h += `<div class="sec"><h2>Recent</h2><a href="#riwayat">See all</a></div>`;
  h += recent.length ? `<div class="box list">${recent.map(t => txRow(t, true)).join('')}</div>` : `<div class="box empty">No transactions yet. Tap <b>+</b> to add one.</div>`;
  if (backupDue()) h += `<button class="chip calm" data-act="go" data-to="pengaturan"><span>It's been a while since your last backup.</span><span>Back up</span></button>`;
  h += `</div>`;
  return h;
}
function layoutWallet(animate) {
  const st = $('#stage'); if (!st) return;
  if (!animate) st.classList.add('noanim');
  const cards = [...st.querySelectorAll('.card')], n = cards.length, wl = $('#wallet');
  const front = n - 1, sel = cards.findIndex(c => c.dataset.id === selCard);
  if (selCard && sel < 0) selCard = null;
  st.querySelectorAll('.card-detail').forEach(d => d.classList.toggle('on', d.dataset.for === selCard));
  let wTop;
  if (sel < 0) {
    cards.forEach((c, i) => { c.style.top = i * STEP + 'px'; c.style.zIndex = i + 1; c.style.left = c.style.right = Math.max(0, (front - i) * 4) + 'px'; c.classList.toggle('front', i === front); });
    wTop = n ? front * STEP + 96 : 0;
  } else {
    const det = st.querySelector('.card-detail.on'); det.style.top = (CARD_H + 16) + 'px';
    wTop = CARD_H + 16 + det.offsetHeight + 28;
    let j = 0;
    cards.forEach((c, i) => { if (i === sel) { c.style.top = '0px'; c.style.zIndex = 30; c.style.left = c.style.right = '0px'; c.classList.add('front'); }
      else { c.style.top = (wTop - 22 + j * 8) + 'px'; c.style.zIndex = 1 + j; c.style.left = c.style.right = (12 + j * 4) + 'px'; c.classList.remove('front'); j++; } });
  }
  wl.style.top = wTop + 'px';
  st.style.height = (wTop + WALLET_H) + 'px';
  st.classList.toggle('open', sel >= 0);
  document.querySelectorAll('#ew,#rest').forEach(e => e.classList.toggle('dim', sel >= 0));
  if (!animate) { st.offsetHeight; st.classList.remove('noanim'); }
}
function backupDue() { return S.transactions.length > 10 && (!S.lastBackup || Date.now() - new Date(S.lastBackup) > 14 * 864e5); }

function vKotak() {
  const pend = S.inbox.filter(x => x.status === 'pending').sort((a, b) => b.at.localeCompare(a.at));
  const skipped = S.inbox.filter(x => x.status === 'skipped');
  markDups();
  const dups = pend.filter(x => x._dupOf);
  const ready = pend.filter(x => !x.pairId && !x._dupOf && !x.ui.check && itemReady(x));
  let h = header('Inbox', pend.length ? pend.length + ' to review' : 'All clear', `<button class="pill" data-act="sync-notif">Sync</button> <button class="pill" data-act="paste-notif">+ Paste</button>`, true);
  h += `<p class="note" style="margin:-4px 2px 12px">Tap <b>Sync</b>, then pick <b>kotak-masuk.txt</b> (On My iPhone › Arus) to pull in new bank and e-wallet notifications. Already-synced ones are skipped.</p>`;
  if (dups.length) h += `<div class="box pad"><b>${dups.length} look${dups.length > 1 ? '' : 's'} already recorded</b><p class="note">Same amount and account as a transaction you logged by hand on the same day. They're marked below and left out of "Save all".</p><button class="btn sm" data-act="inbox-dismiss-dups">Dismiss all ${dups.length} duplicates</button></div>`;
  if (ready.length > 1) h += `<button class="btn pri" data-act="inbox-save-all">Save ${ready.length} ready items</button>`;
  if (!pend.length) h += `<div class="box empty">${cuki('aman', 80)}<p>Empty. Transactions from notifications will appear here.</p></div>`;
  const shown = new Set();
  for (const it of pend) {
    if (shown.has(it.id)) continue; shown.add(it.id);
    const mate = it.pairId && S.inbox.find(x => x.id === it.pairId);
    if (mate) { shown.add(mate.id); const out = it.p.direction === 'out' ? it : mate, inn = out === it ? mate : it;
      h += `<div class="box pad inbox-card"><div class="h"><span class="tag">TRANSFER BETWEEN ACCOUNTS</span><span class="amt num">${nf.format(out.p.amount)}</span></div>
      <b>${esc(acc(out.accountId) ? acc(out.accountId).name : out.app)} → ${esc(acc(inn.accountId) ? acc(inn.accountId).name : inn.app)}</b>
      <p class="note">Two notifications with the same amount, close together. Most likely money moving between your own accounts, not spending.</p>
      <div class="btnrow"><button class="btn sm" data-act="unpair" data-id="${out.id}">Not a transfer</button><button class="btn sm pri" data-act="pair-save" data-id="${out.id}">Save transfer</button></div></div>`;
      continue; }
    h += inboxCard(it);
  }
  if (skipped.length) h += `<div class="sec"><h2>Auto-dismissed</h2><span class="note">${skipped.length}</span></div><div class="box list">${skipped.slice(-10).reverse().map(it => `<div class="row"><span class="av" style="background:#2A2D35">${esc(initials(it.app))}</span><span class="m"><b>${esc(reasonEn(it.p.reason))}</b><span>${esc(it.title + ' ' + it.body)}</span></span><button class="btn sm" data-act="unskip" data-id="${it.id}">It's a transaction</button></div>`).join('')}</div>`;
  return h;
}
function inboxCard(it) {
  const a = acc(it.accountId), ty = it.ui.type;
  const time = new Date(it.at);
  const seg = [['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']].map(([v, l]) => `<button data-act="ib-type" data-id="${it.id}" data-v="${v}" aria-pressed="${ty === v}">${l}</button>`).join('');
  let body = '';
  if (!it.accountId) body += `<label class="lab">Which account?<select data-ib="acc" data-id="${it.id}" class="inp"><option value="">Choose account</option>${live().map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>`;
  if (!it.p.amount) body += `<label class="lab">Amount<input data-ib="amt" data-id="${it.id}" inputmode="numeric" class="inp"></label>`;
  if (ty === 'transfer') body += `<div class="lab">${it.p.direction === 'in' ? 'From account' : 'To account'}</div><div class="accs">${live().filter(x => x.id !== it.accountId).map(x => `<button data-act="ib-to" data-id="${it.id}" data-v="${x.id}" aria-pressed="${it.ui.toId === x.id}">${esc(x.name)}</button>`).join('')}</div>`;
  else if (ty) { const sug = suggestCats(it.p.merchant, it.title + ' ' + it.body, ty).slice(0, 7);
    body += `<div class="cats">${sug.map(id => `<button data-act="ib-cat" data-id="${it.id}" data-v="${id}" aria-pressed="${it.ui.catId === id}">${esc(cat(id).name)}</button>`).join('')}</div>`; }
  const sign = ty === 'income' ? '+' : ty === 'expense' ? '−' : '';
  return `<div class="box pad inbox-card"><div class="h"><div><span class="tag">${esc(a ? a.name : it.app || '?')}</span> <span class="note">${dateLabel(dstr(time))}${it.noTime ? '' : ' ' + tstr(time)}</span></div><span class="amt num ${ty === 'income' ? 'plus' : ''}">${it.p.amount ? sign + nf.format(it.p.amount) : '?'}</span></div>
  <b>${esc(ty === 'transfer' && acc(it.ui.toId) && a ? acc(inboxLegs(it).from).name + ' → ' + acc(inboxLegs(it).to).name : it.p.merchant || 'Merchant not recognized')}</b>
  ${it._dupOf && txById(it._dupOf) ? `<p class="note" style="color:#E2C68E">Looks already recorded: ${esc(txLabel(txById(it._dupOf)))}. Dismiss it if that's the same one.</p>` : ''}
  ${it.ui.check ? `<p class="note" style="color:#E2C68E">Sent from ${esc(it.p.from)}. Save it if that's your own account. If someone else sent it, choose Income.</p>` : ''}
  <div class="seg">${seg}</div>${body}
  <details><summary class="note">Original notification text</summary><div class="raw">${esc([it.title, it.body].filter(Boolean).join('\n'))}</div></details>
  <div class="btnrow"><button class="btn sm" data-act="ib-skip" data-id="${it.id}">Dismiss</button><button class="btn sm" data-act="ib-edit" data-id="${it.id}">Edit</button><button class="btn sm pri" data-act="ib-save" data-id="${it.id}" ${itemReady(it) ? '' : 'disabled'}>Save</button></div></div>`;
}

function vRiwayat() {
  const max = periodOf(today());
  const list = sortTx(S.transactions.filter(t => periodOf(t.date) === curMonth && (filter === 'all' || t.type === filter)));
  const q = norm(query);
  const shown = q ? list.filter(t => norm([t.merchant, t.note, (cat(t.categoryId) || {}).name, (acc(t.accountId) || {}).name].join(' ')).includes(q)) : list;
  const mt = monthTotals(curMonth);
  let h = header('History', 'All transactions', '', true);
  h += `<div class="monthbar"><button data-act="month" data-d="-1" aria-label="Previous month">‹</button><span>${periodLabel(curMonth)}</span><button data-act="month" data-d="1" aria-label="Next month" ${curMonth >= max ? 'disabled' : ''}>›</button></div>`;
  h += `<div class="tiles"><div class="tile box" style="box-shadow:none"><span>Income</span><b class="num plus">${k(mt.inc)}</b></div><div class="tile box" style="box-shadow:none"><span>Expense</span><b class="num">${k(mt.exp)}</b></div></div>`;
  h += `<div class="filters">${[['all', 'All'], ['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']].map(([v, l]) => `<button class="fchip" data-act="filter" data-v="${v}" aria-pressed="${filter === v}">${l}</button>`).join('')}</div>`;
  h += `<div class="form"><input id="q" type="search" placeholder="Search merchant, category, account" value="${esc(query)}" aria-label="Search transactions"></div><div id="rlist">${riwayatList(shown)}</div>`;
  return h;
}
function riwayatList(list) {
  if (!list.length) return `<div class="box empty">No transactions here.</div>`;
  const groups = {}; list.forEach(t => (groups[t.date] = groups[t.date] || []).push(t));
  return Object.keys(groups).sort().reverse().map(d => { const out = groups[d].reduce((s, t) => s + (t.type === 'expense' && !t.debt ? t.amount : 0), 0);
    return `<div class="day"><span>${esc(dateLabel(d))}</span><span class="num">${out ? '−' + nf.format(out) : ''}</span></div><div class="box list">${groups[d].map(t => txRow(t)).join('')}</div>`; }).join('');
}

/* ---------- investasi per aset ---------- */
const ASSET_TYPES = { saham: ['Stocks', 'lots'], reksadana: ['Mutual funds', 'units'], etf: ['ETFs', 'units'], obligasi: ['Bonds', 'units'], kripto: ['Crypto', ''], emas: ['Gold', 'g'], lainnya: ['Other', ''] };
const invAccs = () => S.accounts.filter(a => a.kind === 'investasi');
const assetRp = (a, x) => (x.value || 0) * rateOf(a);
function migrateAssets() {
  // v1 menyimpan satu nilai per akun investasi; v2 merinci per aset. Nilai lama dijadikan satu aset awal, tidak dihapus.
  let changed = false;
  for (const a of invAccs()) {
    if (a.assets) continue;
    const cost = investCost(a);
    if (a.valuation || cost > 0) { a.assets = [{ id: uid(), name: a.name + ' portfolio', type: 'lainnya', qty: null, value: a.valuation ? a.valuation.value + (cost - (a.valuation.costAt || 0)) / rateOf(a) : cost / rateOf(a), cost, date: (a.valuation && a.valuation.date) || today() }]; }
    else a.assets = [];
    changed = true;
  }
  if (changed) save();
}
function invTotals() {
  let v = 0, c = 0;
  for (const a of invAccs()) for (const x of (a.assets || [])) { v += assetRp(a, x); c += x.cost || 0; }
  return { v, c, g: v - c };
}
function recordInv() {
  const t = invTotals().v, d = today(); S.invHist = S.invHist || [];
  const last = S.invHist[S.invHist.length - 1];
  if (last && last.d === d) { if (last.v !== t) { last.v = t; save(); } }
  else if (t > 0 || S.invHist.length) { S.invHist.push({ d, v: t }); save(); }
}
const pct = (g, c) => c > 0 ? (g >= 0 ? '+' : '−') + Math.abs(g / c * 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' : '';
let invRange = '3M';
function invChart() {
  const days = { '1W': 7, '1M': 31, '3M': 92, '1Y': 366, 'All': 1e5 }[invRange] || 92;
  const from = dstr(new Date(Date.now() - days * 864e5));
  const pts = (S.invHist || []).filter(p => p.d >= from);
  const pills = ['1W', '1M', '3M', '1Y', 'All'].map(r => `<button data-act="inv-range" data-v="${r}" aria-pressed="${r === invRange}">${r}</button>`).join('');
  let svg;
  if (pts.length < 2) svg = `<div class="chart-empty note">The chart fills in once your portfolio has been recorded on more than one day.</div>`;
  else {
    const W = 340, H = 140, vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
    const xy = pts.map((p, i) => [i / (pts.length - 1) * W, 12 + (1 - (p.v - lo) / span) * (H - 24)]);
    const up = vs[vs.length - 1] >= vs[0], col = up ? 'var(--good)' : 'var(--bad)';
    const line = xy.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
    svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Portfolio value chart ${invRange}, ${up ? 'up' : 'down'}"><path d="M0 ${H / 3}H${W}M0 ${H * 2 / 3}H${W}" stroke="var(--line)" stroke-width="1"/><polygon points="0,${H} ${line} ${W},${H}" fill="${col}" opacity=".08"/><polyline points="${line}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  }
  return `${svg}<div class="seg range">${pills}</div>`;
}
function vAset() {
  recordInv();
  const t = invTotals(), plus = `<button class="pill iconbtn" data-act="asset-new" aria-label="Add asset"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`;
  let h = header('Investments', 'By segment', invAccs().length ? plus : '');
  h += `<section class="inv-head"><span class="note">Portfolio value</span><span class="inv-total num">${S.hideWealth ? 'Rp •••' : rp(t.v)}</span>
    ${t.c > 0 ? `<span class="num" style="color:${t.g >= 0 ? 'var(--good)' : 'var(--bad)'}">${t.g >= 0 ? '▲' : '▼'} ${rp(Math.abs(t.g))} (${pct(t.g, t.c)}) <span class="note">· since purchase</span></span>` : ''}
    ${invAccs().some(a => a.currency === 'USD') ? `<button class="link note rate" data-act="rate-edit">USD rate ${rp(S.rate.usdIdr)} · Edit</button>` : ''}</section>`;
  h += invChart();
  const all = []; for (const a of invAccs()) for (const x of (a.assets || [])) all.push({ a, x });
  for (const ty of Object.keys(ASSET_TYPES)) {
    const list = all.filter(r => (ASSET_TYPES[r.x.type] ? r.x.type : 'lainnya') === ty); if (!list.length) continue;
    const sum = list.reduce((s2, r) => s2 + assetRp(r.a, r.x), 0), share = t.v > 0 ? Math.round(sum / t.v * 100) : 0;
    h += `<div class="sec"><h2>${ASSET_TYPES[ty][0]}</h2><span class="note num">${k(sum)} · ${share}%</span></div>`;
    h += `<div class="box list">${list.map(({ a, x }) => { const v = assetRp(a, x), g = v - (x.cost || 0);
      const qty = x.qty ? `${x.qty.toLocaleString('en-US', { maximumFractionDigits: 8 })} ${ASSET_TYPES[ty][1]}`.trim() : '';
      const sub = [a.name, qty, a.currency === 'USD' ? '$' + (x.value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) : ''].filter(Boolean).join(' · ');
      return `<button class="row" data-act="asset-edit" data-acc="${a.id}" data-id="${x.id}"><span class="m"><b>${esc(x.name)}</b><span>${esc(sub)}</span></span><span class="v num">${rp(v)}${x.cost > 0 ? `<small style="color:${g >= 0 ? 'var(--good)' : 'var(--bad)'}">${pct(g, x.cost)}</small>` : ''}</span></button>`; }).join('')}</div>`;
  }
  if (!all.length) h += `<div class="box empty">No assets yet. Tap <b>+</b> at the top to add one.</div>`;
  h += `<p class="note">Values are updated manually. Tap an asset to change its value, quantity or cost.</p>`;
  return h;
}
function assetForm(accId, x) {
  const isNew = !x; x = x || { name: '', type: 'saham', qty: null, value: null, cost: 0 };
  const plats = invAccs(), a = acc(accId) || plats[0];
  const cur = a.currency === 'USD' ? '$' : 'Rp', fmt = v => v == null ? '' : a.currency === 'USD' ? String(v) : nf.format(v);
  openSheet(isNew ? 'New asset' : x.name, `<div class="form">
    <label for="as-name">Asset name<input id="as-name" maxlength="32" value="${esc(x.name)}" placeholder="e.g. BBRI, BTC, Money market fund"></label>
    <label for="as-type">Segment<select id="as-type">${Object.keys(ASSET_TYPES).map(t => `<option value="${t}" ${x.type === t ? 'selected' : ''}>${ASSET_TYPES[t][0]}</option>`).join('')}</select></label>
    <label for="as-acc">Platform<select id="as-acc">${plats.map(p => `<option value="${p.id}" ${p.id === a.id ? 'selected' : ''}>${esc(p.name)}${p.currency === 'USD' ? ' (USD)' : ''}</option>`).join('')}</select></label>
    <label for="as-qty">Quantity (lots / units / coins, optional)<input id="as-qty" inputmode="decimal" value="${x.qty != null ? x.qty : ''}" placeholder="e.g. 20 or 0.0061"></label>
    <label for="as-val">Current value (<span id="as-cur">${cur}</span>)<div class="amtin"><span>${cur}</span><input id="as-val" inputmode="decimal" ${a.currency === 'USD' ? '' : 'data-amt'} value="${fmt(x.value)}" placeholder="0"></div></label>
    <label for="as-cost">Total cost so far (Rp)<input id="as-cost" inputmode="numeric" data-amt value="${x.cost ? nf.format(x.cost) : ''}" placeholder="0"></label>
    <p class="err" id="as-err"></p>
    <div class="btnrow">${!isNew ? `<button class="btn danger" data-act="asset-del" data-acc="${a.id}" data-id="${x.id}">Delete</button>` : ''}<button class="btn pri" style="flex:1" data-act="asset-save" data-acc="${a.id}" data-id="${x.id || ''}">Save</button></div></div>`);
  const sel = $('#as-acc'); if (sel) sel.addEventListener('change', () => {
    const usd = acc(sel.value).currency === 'USD', c = usd ? '$' : 'Rp', old = $('#as-val'), n = old.cloneNode();
    $('#as-cur').textContent = c; old.parentNode.querySelector('span').textContent = c; n.value = '';
    if (usd) n.removeAttribute('data-amt'); else n.setAttribute('data-amt', ''); old.replaceWith(n); if (!usd) bindAmt(n);
  });
}
const parseDec = v => { v = String(v || '').trim().replace(/,/g, ''); if (!v) return null; const n = parseFloat(v); return isNaN(n) ? null : n; };
function assetSave(accId, id) {
  const from = acc(accId), to = acc($('#as-acc').value) || from, name = $('#as-name').value.trim(), value = parseDec($('#as-val').value);
  if (!name) return $('#as-err').textContent = 'Please enter the asset name.';
  if (value == null) return $('#as-err').textContent = 'Please enter the current value.';
  const data = { name, type: $('#as-type').value, qty: parseDec($('#as-qty').value), value, cost: parseAmt($('#as-cost').value), date: today() };
  from.assets = from.assets || []; to.assets = to.assets || [];
  if (id) { const x = from.assets.find(y => y.id === id); Object.assign(x, data); if (to !== from) { from.assets = from.assets.filter(y => y.id !== id); to.assets.push(x); } }
  else to.assets.push(Object.assign({ id: uid() }, data));
  closeSheet(); commit(); toast('Asset saved.');
}

function vAkun() {
  let h = header('Accounts', 'Banks and e-wallets', '', true);
  for (const kind of ['bank', 'ewallet']) {
    const list = S.accounts.filter(a => a.kind === kind); if (!list.length) continue;
    h += `<div class="sec"><h2>${kind === 'bank' ? 'Bank cards' : 'E-wallets'}</h2><button class="link" data-act="order" data-kind="${kind}">Reorder</button></div><div class="box list">`;
    h += list.map(a => `<button class="row" data-act="acc-edit" data-id="${a.id}"><span class="av" style="background:${avColor(a.name)}">${esc(initials(a.name))}</span><span class="m"><b>${esc(a.name)}</b><span>${a.last4 ? '•••• ' + esc(a.last4) : KIND_LABEL[a.kind]}</span></span><span class="v num">${rp(accountValue(a))}</span></button>`).join('') + `</div>`;
  }
  h += `<button class="btn" data-act="acc-new">+ Add account</button>`;
  return h;
}
/* urutan kartu: di S.accounts, bank terakhir = kartu paling depan di dompet */
function orderSheet(kind) {
  const list = S.accounts.filter(a => a.kind === kind), shown = kind === 'bank' ? list.slice().reverse() : list;
  const up = kind === 'bank' ? 'Move to front' : 'Move left', down = kind === 'bank' ? 'Move to back' : 'Move right';
  const arrow = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  openSheet(kind === 'bank' ? 'Card order' : 'E-wallet order', `<p class="note" style="margin:0 0 12px">${kind === 'bank' ? 'Top of the list is the front card in your wallet.' : 'Top of the list appears first (left).'}</p>
    <div class="box list order">${shown.map((a, i) => `<div class="row"><span class="ord num">${i + 1}</span><span class="m"><b>${esc(a.name)}</b></span>
      <button class="iconbtn2" data-act="move" data-id="${a.id}" data-dir="${kind === 'bank' ? 1 : -1}" aria-label="${up}: ${esc(a.name)}" ${i === 0 ? 'disabled' : ''}>${arrow('M6 15l6-6 6 6')}</button>
      <button class="iconbtn2" data-act="move" data-id="${a.id}" data-dir="${kind === 'bank' ? -1 : 1}" aria-label="${down}: ${esc(a.name)}" ${i === shown.length - 1 ? 'disabled' : ''}>${arrow('M6 9l6 6 6-6')}</button></div>`).join('')}</div>`);
}
function moveAcc(id, dir) {
  const a = acc(id), same = S.accounts.filter(x => x.kind === a.kind), k2 = same.indexOf(a), other = same[k2 + dir];
  if (!other) return;
  const i1 = S.accounts.indexOf(a), i2 = S.accounts.indexOf(other);
  S.accounts[i1] = other; S.accounts[i2] = a; save(); render(); orderSheet(a.kind);
}

/* ---------- toples ---------- */
const JAR = 'M48 30 L48 46 C48 60 28 64 28 86 L28 200 C28 214 40 223 56 223 L144 223 C160 223 172 214 172 200 L172 86 C172 64 152 60 152 46 L152 30 Z';
function jarSvg(id, f, w, detail, warn) {
  f = Math.max(0, Math.min(1, f || 0));
  let seed = 7 + id.length * 13; for (const c of id) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, u = (a, b) => a + rnd() * (b - a);
  const g = warn ? ['#F2C2A2', '#C98763', '#7E4A31'] : ['#F7E2A6', '#D2A955', '#8C6526'];
  const top = 216 - f * 146, h = Math.round(w * 1.2);
  const coin = (x, y, r, ring) => `<g transform="rotate(${r.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})"><ellipse cx="${x.toFixed(0)}" cy="${(y + 2.6).toFixed(1)}" rx="13" ry="5.4" fill="${g[2]}"/><ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(1)}" rx="13" ry="5.4" fill="url(#${id}co)"/>${ring ? `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(1)}" rx="8" ry="3.2" fill="none" stroke="${g[2]}" stroke-width=".7" opacity=".6"/>` : ''}</g>`;
  let coins = '';
  if (f > 0) {
    coins += `<rect x="0" y="${(top + 10).toFixed(0)}" width="200" height="240" fill="${g[2]}" opacity=".55"/>`;
    for (let y = 218; y > top; y -= detail ? 6.5 : 9) for (let x = 24 + u(0, 14); x < 178; x += u(19, 25)) coins += coin(x, y + u(-2, 2), u(-14, 14), detail);
    for (let i = 0; i < (detail ? 4 : 2); i++) coins += coin(u(50, 150), top + u(-3, 2), u(-35, 35), false);
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 200 240" aria-hidden="true"><defs>
<clipPath id="${id}c"><path transform="translate(100 130) scale(.94) translate(-100 -130)" d="${JAR}"/></clipPath>
<linearGradient id="${id}gl" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".18" stop-color="#fff" stop-opacity=".03"/><stop offset=".75" stop-color="#fff" stop-opacity=".02"/><stop offset="1" stop-color="#fff" stop-opacity=".18"/></linearGradient>
<linearGradient id="${id}co" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g[0]}"/><stop offset=".55" stop-color="${g[1]}"/><stop offset="1" stop-color="${g[2]}"/></linearGradient>
<linearGradient id="${id}hl" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="${id}sh"><stop offset="0" stop-color="#000" stop-opacity=".7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="100" cy="226" rx="82" ry="11" fill="url(#${id}sh)"/><path d="${JAR}" fill="url(#${id}gl)"/>
<g clip-path="url(#${id}c)">${coins}</g>
<path d="${JAR}" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="${detail ? 1.6 : 3}"/>
<path d="M40 92 C38 130 38 170 42 205" fill="none" stroke="url(#${id}hl)" stroke-width="7" stroke-linecap="round" opacity=".8"/>
<path d="M162 100 C164 140 164 175 161 198" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2.5" stroke-linecap="round"/>
<path d="M58 70 C66 64 76 62 86 62" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>
<path d="M36 214 C60 226 140 226 164 214" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="3"/>
<ellipse cx="100" cy="30" rx="52" ry="7" fill="#0C0D10" fill-opacity=".35" stroke="#fff" stroke-opacity=".55" stroke-width="1.6"/>
<ellipse cx="100" cy="31" rx="47" ry="5" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="1"/></svg>`;
}
const catBudgets = () => S.catBudget || {};
function vBudget() {
  const d = daily(), m = periodOf(today());
  const by = {}; S.transactions.forEach(t => { if (t.type === 'expense' && !t.debt && periodOf(t.date) === m) by[t.categoryId] = (by[t.categoryId] || 0) + t.amount; });
  const ids = Object.keys(by).sort((a, b) => by[b] - by[a]), total = ids.reduce((s, i) => s + by[i], 0);
  let avg = 0, n = 0; for (let i = 1; i <= 3; i++) { const e = monthTotals(addMonth(m, -i)).exp; if (e) { avg += e; n++; } }
  let h = header('Budget', periodLabel(m) + ' · ' + d.left + ' day' + (d.left > 1 ? 's' : '') + ' left', `<button class="pill" data-act="budget-edit">Edit</button>`);
  if (S.budget > 0) {
    const sisa = S.budget - d.month, f = sisa / S.budget;
    h += `<section class="jar-hero">${jarSvg('jm', f, 170, true, f < 0.15)}
      <span class="note">Left this month</span>
      <span class="big2 num">${sisa < 0 ? '−' : ''}${rp(Math.abs(sisa))}</span>
      <span class="note num">of ${rp(S.budget)} · <span style="color:var(--ink)">${k(Math.max(0, sisa) / d.left)} / day</span></span></section>`;
  } else h += `<div class="box pad form"><p class="note">No monthly budget yet. Penny uses it to fill your jars and set a daily allowance.</p><button class="btn pri" data-act="budget-edit">Set monthly budget</button></div>`;

  const cb = catBudgets(), jarCats = S.categories.filter(c => c.kind === 'expense' && cb[c.id] > 0);
  h += `<div class="sec"><h2>By category</h2><button class="link" data-act="catbudget-edit">${jarCats.length ? 'Edit' : '+ Set category budgets'}</button></div>`;
  let low = null;
  if (jarCats.length) {
    h += `<div class="jar-grid">${jarCats.map(c => { const left = (cb[c.id] - (by[c.id] || 0)) / cb[c.id], done = (by[c.id] || 0) === cb[c.id], warn = !done && left < 0.15;
      if (warn && (!low || left < low.left)) low = { c, left, over: (by[c.id] || 0) - cb[c.id] };
      return `<button class="jar-cell" data-act="catbudget-edit" aria-label="${esc(c.name)}, ${Math.max(0, Math.round(left * 100))} percent left">${jarSvg('k' + c.id, left, 56, false, warn)}<span class="jn">${esc(c.name)}</span><span class="jp" style="color:${warn ? 'var(--bad)' : done ? 'var(--good)' : 'var(--muted)'}">${done ? 'Fully used' : left < 0 ? k(-left * cb[c.id]) + ' over' : Math.round(left * 100) + '% left'}</span></button>`; }).join('')}</div>`;
  } else h += `<div class="box pad note">Give a category a budget (Food or Date, say) and it gets a jar of its own.</div>`;

  let line = null;
  if (low) line = low.over > 0 ? `The ${esc(low.c.name)} jar is ${k(low.over)} over. Perhaps that's enough for this month.` : `The <span style="color:var(--bad)">${esc(low.c.name)}</span> jar is down to ${Math.max(0, Math.round(low.left * 100))}%. Easy does it here.`;
  else if (S.budget > 0) line = d.sisaBudget < 0 ? `This month's budget is ${k(-d.sisaBudget)} over. We'll tidy up next month.` : d.sisaBudget / S.budget < 0.2 ? `Not much left for ${d.left} day${d.left > 1 ? 's' : ''}. Essentials only.` : 'All in order. Keep the pace.';
  if (line) h += `<div class="cuki-line"><span class="cuki-av">${cuki(low || d.sisaBudget < 0 ? 'hampir' : 'aman', 38)}</span><p>${line}</p></div>`;

  if (n) h += `<p class="note">Your average over the last ${n} month${n > 1 ? 's' : ''}: <b class="num" style="color:var(--ink)">${rp(avg / n)}</b> a month.</p>`;
  h += `<div class="sec"><h2>Where it went</h2><span class="note num">${k(total)}</span></div>`;
  h += ids.length ? `<div class="box pad" style="display:flex;flex-direction:column;gap:14px">${ids.map(id => { const c = cat(id), p = by[id] / total * 100;
    return `<div style="display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(c ? c.name : 'Uncategorized')}</span><span class="num"><b style="font-weight:500">${k(by[id])}</b> <span class="note">· ${Math.round(p)}%</span></span></div><div class="bar"><i style="width:${p}%;background:var(--gold)"></i></div></div>`; }).join('')}</div>` : `<div class="box empty">No spending this month yet.</div>`;
  return h;
}
const NEW_CB_ROW = () => `<div class="row2 cb-new"><label>New category<input data-cbn-name maxlength="28" placeholder="e.g. Barber"></label><label>Budget<input data-cbn-amt inputmode="numeric" data-amt placeholder="0"></label></div>`;
function catBudgetForm() {
  const cb = catBudgets();
  openSheet('Category budgets', `<div class="form"><p class="note">Enter an amount for each category that should have a jar. Leave it empty to remove the jar.</p>
  ${S.categories.filter(c => c.kind === 'expense').map(c => `<label for="cb-${c.id}">${esc(c.name)}<input id="cb-${c.id}" data-cb="${c.id}" inputmode="numeric" data-amt placeholder="0" value="${cb[c.id] ? nf.format(cb[c.id]) : ''}"></label>`).join('')}
  <div id="cb-new-list">${NEW_CB_ROW()}</div>
  <button class="btn sm" data-act="cb-addrow" style="align-self:flex-start">+ Another new category</button>
  <p class="note" id="cb-sum"></p><button class="btn pri" data-act="catbudget-save">Save</button></div>`);
  const sum = () => { let t = 0; document.querySelectorAll('[data-cb],[data-cbn-amt]').forEach(e => t += parseAmt(e.value)); const el = $('#cb-sum'); if (el) el.textContent = t ? `Total across jars: ${rp(t)}${S.budget ? ` · monthly budget ${rp(S.budget)}` : ''}` : ''; };
  $('#sheet').addEventListener('input', sum); sum();
}

function vPengaturan() {
  let h = header('Settings', 'Penny v' + VERSION, '', true);
  h += `<div class="box pad form"><label for="set-name">Your name<input id="set-name" value="${esc(S.name)}" maxlength="20"></label><button class="btn sm" data-act="save-name">Save name</button></div>`;
  h += `<div class="sec"><h2>Backup</h2><span class="note">Last: ${S.lastBackup ? esc(dateLabel(S.lastBackup.slice(0, 10))) : 'never'}</span></div>
  <div class="box pad form"><p class="note">Your data lives only on this phone. Save a backup to the Files app regularly (choose On My iPhone, not iCloud, if you want to stay fully offline).</p>
  <div class="btnrow"><button class="btn pri" data-act="backup">Save backup</button><button class="btn" data-act="restore">Restore</button><button class="btn" data-act="csv">Export CSV</button></div></div>`;
  h += `<div class="sec"><h2>Categories</h2><button class="link" data-act="cat-new">+ Add</button></div><div class="box list">${S.categories.map(c => `<button class="row" data-act="cat-edit" data-id="${c.id}"><span class="av" style="background:${avColor(c.name)}">${esc(initials(c.name))}</span><span class="m"><b>${esc(c.name)}</b><span>${c.kind === 'expense' ? 'Expense' : 'Income'}</span></span></button>`).join('')}</div>`;
  h += `<div class="sec"><h2>Other</h2></div><div class="box pad btnrow"><button class="btn" data-act="cuki-preview">Cuki's moods</button><button class="btn danger" data-act="reset">Delete all data</button></div>`;
  return h;
}

function vLainnya() {
  const pend = S.inbox.filter(x => x.status === 'pending').length;
  const ic = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const item = (to, icon, title, sub) => `<button class="row" data-act="go" data-to="${to}">${ic(icon)}<span class="m"><b>${title}</b><span>${sub}</span></span><span class="go" aria-hidden="true">›</span></button>`;
  let h = header('More', 'Penny v' + VERSION);
  h += `<div class="box list menu">
    ${item('kotak', '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6z"/>', 'Inbox', pend ? pend + ' transaction' + (pend > 1 ? 's' : '') + ' to review' : 'All clear')}
    ${item('akun', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>', 'Accounts', 'Banks, e-wallets, card order')}
    ${item('riwayat', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 'History', 'All transactions by month')}
    ${item('pengaturan', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>', 'Settings', 'Backup, categories, name')}
  </div>`;
  return h;
}

/* ---------- v2.1: Features (wishlist & debts) ---------- */
const WL = () => (S.wishlist = S.wishlist || []);
const DEBTS = () => (S.debts = S.debts || []);
const wlActive = () => WL().filter(x => !x.bought);
const wlSetAside = () => wlActive().reduce((s, x) => s + (x.saved || 0), 0);
const wlToGo = () => wlActive().reduce((s, x) => s + Math.max(0, (x.price || 0) - (x.saved || 0)), 0);
const DEBT_TYPES = { owed: ['They owe me', 'Owes you'], owe: ['I owe', 'You owe'], self: ['I owe myself', 'Owed to yourself'] };
const debtPaid = d => (d.payments || []).reduce((s, p) => s + p.amount, 0);
const debtLeft = d => Math.max(0, d.amount - debtPaid(d));
const isItem = d => !d.amount;
const isOpen = d => isItem(d) ? !d.settled : debtLeft(d) > 0;
const daysTo = s => Math.round((new Date(s + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5);
function dueText(d) { if (!d.due || !debtLeft(d)) return ''; const n = daysTo(d.due); return n < 0 ? `${-n} day${n < -1 ? 's' : ''} overdue` : n === 0 ? 'Due today' : `Due in ${n} day${n > 1 ? 's' : ''}`; }
const dueSoon = () => DEBTS().filter(d => debtLeft(d) > 0 && d.due && daysTo(d.due) <= 3).sort((a, b) => a.due.localeCompare(b.due));
const ICON = {
  wish: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  debt: '<path d="M4 7h11l-3-3M20 17H9l3 3"/>',
  cart: '<path d="M3 4h2l2.2 11h10.6L20 7H6.2"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>'
};
const ic24 = p => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
function featuresHome() {
  const dot = dueSoon().length > 0;
  const tiles = [['wishlist', ICON.wish, 'Wishlist', false], ['shopping', ICON.cart, 'Shopping', false], ['debts', ICON.debt, 'Debts', dot]];
  return `<div class="feat" aria-label="Features">${tiles.map(([to, i, t, d]) => `<button class="ft" data-act="go" data-to="${to}"><span class="fi">${ic24(i)}${d ? '<i class="dot" aria-label="due soon"></i>' : ''}</span><span class="fl">${t}</span></button>`).join('')}</div>`;
}
/* wishlist */
function vWishlist() {
  const act = wlActive().slice().sort((a, b) => (a.order || 0) - (b.order || 0)), bought = WL().filter(x => x.bought).sort((a, b) => b.bought.date.localeCompare(a.bought.date));
  const plus = `<button class="pill iconbtn" data-act="wl-new" aria-label="Add item">${ic24('<path d="M12 5v14M5 12h14"/>')}</button>`;
  let h = header('Wishlist', act.length ? `${act.length} item${act.length > 1 ? 's' : ''}` : 'Things you want to buy', plus, true);
  if (act.length) h += `<section class="wl-head"><span class="note">Still needed</span><span class="big2 num">${rp(wlToGo())}</span><span class="note num">${rp(wlSetAside())} set aside of ${rp(act.reduce((s, x) => s + x.price, 0))}</span></section>`;
  h += act.length ? `<div class="wl-list">${act.map(x => { const f = x.price ? (x.saved || 0) / x.price : 0, left = Math.max(0, x.price - (x.saved || 0));
    return `<button class="wl-item" data-act="wl-open" data-id="${x.id}">${jarSvg('w' + x.id, Math.min(1, f), 52, false, false)}<span class="m"><b>${esc(x.name)}</b><span class="note num">${rp(x.price)}</span><span class="bar"><i style="width:${Math.min(100, f * 100)}%;background:var(--gold)"></i></span></span><span class="v num">${left ? `${k(left)}<small>to go</small>` : `<span style="color:var(--good)">Ready</span><small>fully saved</small>`}</span></button>`; }).join('')}</div>`
    : `<div class="box empty">Nothing here yet. Tap <b>+</b> to add something you'd like to buy.</div>`;
  if (bought.length) h += `<div class="sec"><h2>Bought</h2></div><div class="box list">${bought.slice(0, 10).map(x => `<button class="row" data-act="wl-open" data-id="${x.id}"><span class="m"><b>${esc(x.name)}</b><span>${esc(dateLabel(x.bought.date))}${acc(x.bought.accountId) ? ' · ' + esc(acc(x.bought.accountId).name) : ''}</span></span><span class="v num">${rp(x.bought.amount)}</span></button>`).join('')}</div>`;
  h += `<button class="btn sm" data-act="wl-paste" style="align-self:flex-start">Paste from Notes</button>`;
  h += `<p class="note">Setting money aside only marks it in Penny. It stays in your bank and is still part of your wallet total.</p>`;
  return h;
}
function wlForm(x) {
  const isNew = !x; x = x || { name: '', price: 0, link: '', note: '' };
  openSheet(isNew ? 'New wish' : 'Edit wish', `<div class="form">
    <label for="wl-name">Item<input id="wl-name" maxlength="40" value="${esc(x.name)}" placeholder="e.g. AirPods Pro"></label>
    <label for="wl-price">Price<div class="amtin"><span>Rp</span><input id="wl-price" inputmode="numeric" data-amt value="${x.price ? nf.format(x.price) : ''}" placeholder="0"></div></label>
    ${isNew ? `<label for="wl-saved">Already set aside (optional)<input id="wl-saved" inputmode="numeric" data-amt placeholder="0"></label>` : ''}
    <label for="wl-link">Store link (optional)<input id="wl-link" type="url" maxlength="300" value="${esc(x.link)}" placeholder="https://"></label>
    <label for="wl-note">Note (optional)<input id="wl-note" maxlength="80" value="${esc(x.note)}"></label>
    <p class="err" id="wl-err"></p>
    <div class="btnrow">${!isNew ? `<button class="btn danger" data-act="wl-del" data-id="${x.id}">Delete</button>` : ''}<button class="btn pri" style="flex:1" data-act="wl-save" data-id="${x.id || ''}">Save</button></div></div>`);
}
function wlSheet(x) {
  if (x.bought) return openSheet(x.name, `<div class="form"><p class="note">Bought ${esc(dateLabel(x.bought.date))} for <b class="num" style="color:var(--ink)">${rp(x.bought.amount)}</b>${acc(x.bought.accountId) ? ' from ' + esc(acc(x.bought.accountId).name) : ''}. The purchase is in your History.</p>
    <div class="btnrow"><button class="btn danger" data-act="wl-del" data-id="${x.id}">Remove from list</button></div></div>`);
  const left = Math.max(0, x.price - (x.saved || 0)), f = x.price ? (x.saved || 0) / x.price : 0;
  const shop = S.categories.find(c => c.kind === 'expense' && /shopping|belanja/i.test(c.name)) || S.categories.find(c => c.kind === 'expense');
  openSheet(x.name, `<div class="form">
    <div class="wl-sheet-top">${jarSvg('ws' + x.id, f, 90, true, false)}<div><span class="note">Set aside</span><span class="big2 num" style="font-size:30px">${rp(x.saved || 0)}</span><span class="note num">of ${rp(x.price)} · ${left ? k(left) + ' to go' : 'fully saved'}</span>${x.link ? `<a class="note" href="${esc(/^https?:\/\//i.test(x.link) ? x.link : 'https://' + x.link)}" target="_blank" rel="noopener" style="color:var(--gold)">Open store link</a>` : ''}</div></div>
    <label for="wl-amt">Amount<div class="amtin"><span>Rp</span><input id="wl-amt" inputmode="numeric" data-amt placeholder="0" value="${left ? nf.format(Math.min(left, 100000)) : ''}"></div></label>
    <div class="btnrow"><button class="btn" style="flex:1" data-act="wl-take" data-id="${x.id}">Take back</button><button class="btn pri" style="flex:1" data-act="wl-add" data-id="${x.id}">Set aside</button></div>
    <div class="sec"><h2>Bought it?</h2></div>
    <label for="wl-paid">Price paid<input id="wl-paid" inputmode="numeric" data-amt value="${nf.format(x.price)}"></label>
    <div class="lab">Paid from</div><div class="accs" id="wl-accs">${live().filter(a => a.kind !== 'investasi').map((a, i) => `<button data-act="pick" data-v="${a.id}" aria-pressed="${i === 0}">${esc(a.name)}</button>`).join('')}</div>
    <p class="note">Recorded as an expense${shop ? ' in ' + esc(shop.name) : ''}, and the money set aside is released.</p>
    <p class="err" id="wl-err"></p>
    <div class="btnrow"><button class="btn" data-act="wl-edit" data-id="${x.id}">Edit</button><button class="btn pri" style="flex:1" data-act="wl-buy" data-id="${x.id}">Mark as bought</button></div></div>`);
}

/* tempel daftar dari Notes: satu barang per baris, "nama : harga" */
function parseWishLines(txt) {
  return String(txt || '').split(/\n+/).map(l => l.trim()).filter(Boolean).map(line => {
    const m = line.match(/^(.*?)[\s:=\-–—]+(?:rp\.?\s*)?([\d][\d.,\s]*)$/i);
    if (!m) return { line, name: line, price: 0, warn: 'No price found' };
    const raw = m[2].replace(/\s/g, ''), groups = raw.split(/[.,]/), odd = groups.length > 1 && groups.slice(1).some(g => g.length !== 3);
    return { line, name: m[1].replace(/[\s:=\-–—]+$/, '').trim(), price: parseInt(raw.replace(/\D/g, ''), 10) || 0, warn: odd ? `Check the price "${raw}"` : '' };
  });
}
function wlPasteSheet() {
  openSheet('Paste from Notes', `<div class="form"><label for="wl-paste-txt">One item per line, like "MacBook Air : 24.000.000"<textarea id="wl-paste-txt" placeholder="iPhone 18 Pro : 28.000.000"></textarea></label>
    <div id="wl-paste-prev"></div><button class="btn pri" data-act="wl-paste-save" disabled>Add to wishlist</button></div>`);
  const ta = $('#wl-paste-txt'), prev = () => { const items = parseWishLines(ta.value), ok = items.filter(x => x.name && x.price);
    $('#wl-paste-prev').innerHTML = items.length ? `<div class="box list">${items.map(x => `<div class="row"><span class="m"><b>${esc(x.name || x.line)}</b>${x.warn ? `<span style="color:var(--bad)">${esc(x.warn)}</span>` : ''}</span><span class="v num">${x.price ? rp(x.price) : '—'}</span></div>`).join('')}</div><p class="note num">${ok.length} item${ok.length === 1 ? '' : 's'} · ${rp(ok.reduce((s2, x) => s2 + x.price, 0))}</p>` : '';
    const btn = $('#sheet [data-act=wl-paste-save]'); btn.disabled = !ok.length; btn.textContent = ok.length ? `Add ${ok.length} to wishlist` : 'Add to wishlist'; };
  ta.addEventListener('input', prev);
}

/* ---------- v2.3: Shopping List ---------- */
const SHOP = () => (S.shopping = S.shopping || []);
const shopActive = () => SHOP().filter(x => !x.bought);
const priced = x => (x.options || []).filter(o => o.price > 0);
const shopMin = x => { const p = priced(x); return p.length ? Math.min(...p.map(o => o.price)) : 0; };
const isComparing = x => !x.bought && (x.compare || (x.options || []).length > 1);
const shopCatDefault = () => (S.categories.find(c => c.kind === 'expense' && /shopping|belanja/i.test(c.name)) || S.categories.find(c => c.kind === 'expense') || {}).id;
const BIG_BUY = 1000000;
let shopTab = 'buy';
function catLeftNow(cid) {
  const b = catBudgets()[cid]; if (!(b > 0)) return null;
  const m = periodOf(today()); let spent = 0;
  S.transactions.forEach(t => { if (t.type === 'expense' && !t.debt && t.categoryId === cid && periodOf(t.date) === m) spent += t.amount; });
  return b - spent;
}
function shopSub(x) {
  const st = (x.options || []).map(o => o.store).filter(Boolean);
  if (isComparing(x)) return { t: 'Comparing' + (st.length > 1 ? ' · ' + st.join(' vs ') : st.length ? ' · ' + st[0] + ', add more stores' : ' · add stores'), gold: true };
  if (shopMin(x) >= BIG_BUY) return { t: (st[0] ? st[0] + ' · ' : '') + 'Big buy · Move to Wishlist?', gold: true };
  return { t: st.join(', '), gold: false };
}
function shopRow(x) {
  const s = shopSub(x), mn = shopMin(x), many = priced(x).length > 1;
  return `<div class="sh-row"><button class="sh-chk" data-act="shop-buy" data-id="${x.id}" aria-label="Mark ${esc(x.name)} as bought"></button>
    <button class="sh-body" data-act="shop-open" data-id="${x.id}"><span class="m"><b>${esc(x.name)}</b>${s.t ? `<span${s.gold ? ' class="gold"' : ''}>${esc(s.t)}</span>` : ''}</span><span class="v num${mn ? '' : ' dim'}">${mn ? (many ? `<small>from</small>${k(mn)}` : k(mn)) : 'Add price'}</span></button></div>`;
}
function vShopping() {
  const act = shopActive().slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const bought = SHOP().filter(x => x.bought).sort((a, b) => (b.bought.date + b.bought.time).localeCompare(a.bought.date + a.bought.time));
  const comp = act.filter(isComparing), est = act.reduce((s, x) => s + shopMin(x), 0), nPriced = act.filter(x => shopMin(x)).length;
  const plus = `<button class="pill iconbtn" data-act="shop-new" aria-label="Add item">${ic24('<path d="M12 5v14M5 12h14"/>')}</button>`;
  let h = header('Shopping List', act.length ? `${act.length} to buy` : 'Things you need to buy', plus, true);
  if (act.length) h += `<section class="sh-head box"><div><span class="note">Still to buy · estimated</span><span class="big2 num">${rp(est)}</span><span class="note">${nPriced} of ${act.length} item${act.length > 1 ? 's' : ''} priced</span></div>${comp.length ? `<span class="sh-badge">${comp.length} comparing</span>` : ''}</section>`;
  h += `<div class="seg">${[['buy', 'To buy'], ['compare', 'Comparing'], ['bought', 'Bought']].map(([v, l]) => `<button data-act="shop-tab" data-v="${v}" aria-pressed="${shopTab === v}">${l}</button>`).join('')}</div>`;
  if (shopTab === 'bought') {
    h += bought.length ? `<div class="box list">${bought.slice(0, 30).map(x => `<div class="row sh-done"><button class="sh-body" data-act="shop-open" data-id="${x.id}"><span class="m"><b>${esc(x.name)}</b><span>${esc(dateLabel(x.bought.date))}${x.bought.store ? ' · ' + esc(x.bought.store) : ''} · ${k(x.bought.amount)}</span></span></button><button class="btn sm" data-act="shop-again" data-id="${x.id}">Buy again</button></div>`).join('')}</div>`
      : `<div class="box empty">Nothing bought from the list yet.</div>`;
  } else {
    const list = shopTab === 'compare' ? comp : act;
    if (!list.length) h += `<div class="box empty">${shopTab === 'compare' ? 'Not comparing anything right now.' : 'Your list is empty. Tap <b>+</b> or paste it from Notes.'}</div>`;
    const groups = {}; list.forEach(x => { const g = cat(x.categoryId) ? x.categoryId : ''; (groups[g] = groups[g] || []).push(x); });
    Object.keys(groups).sort((a, b) => ((cat(a) || {}).name || '~').localeCompare((cat(b) || {}).name || '~')).forEach(g => {
      const items = groups[g], left = g ? catLeftNow(g) : null, need = items.reduce((s, x) => s + shopMin(x), 0);
      const info = left === null ? 'No budget set' : need > left ? `<span style="color:var(--bad)">${k(need)} planned · ${left < 0 ? k(-left) + ' over' : k(left) + ' left'}</span>` : `${k(left)} left in jar`;
      h += `<div class="sec"><h2 class="sh-cat">${esc(g ? cat(g).name : 'No category')}</h2><span class="note">${info}</span></div><div class="box list sh-list">${items.map(shopRow).join('')}</div>`;
    });
  }
  h += `<button class="btn sm" data-act="shop-paste" style="align-self:flex-start">Paste from Notes</button>`;
  h += `<p class="note">Ticking an item records it as spending in its category, so it counts toward that jar.</p>`;
  return h;
}
function shopSheet(x) {
  if (x.bought) return openSheet(x.name, `<div class="form"><p class="note">Bought ${esc(dateLabel(x.bought.date))}${x.bought.store ? ' at ' + esc(x.bought.store) : ''} for <b class="num" style="color:var(--ink)">${rp(x.bought.amount)}</b>${acc(x.bought.accountId) ? ' from ' + esc(acc(x.bought.accountId).name) : ''}. The purchase is in your History.</p>
    <div class="btnrow"><button class="btn danger" data-act="shop-del" data-id="${x.id}">Remove from list</button><button class="btn pri" style="flex:1" data-act="shop-again" data-id="${x.id}">Buy again</button></div></div>`);
  const mn = shopMin(x), p = priced(x).length, left = cat(x.categoryId) ? catLeftNow(x.categoryId) : null;
  const opts = (x.options || []).map(o => `<div class="sh-opt${p > 1 && o.price === mn ? ' best' : ''}"><div><b>${esc(o.store || 'Store')}</b>${o.link ? `<a href="${esc(/^https?:\/\//i.test(o.link) ? o.link : 'https://' + o.link)}" target="_blank" rel="noopener">Open product link</a>` : ''}</div><div class="r">${o.price ? `<span class="num">${rp(o.price)}</span>${p > 1 && o.price === mn ? '<small>Lowest so far</small>' : ''}` : `<button class="btn sm" data-act="shop-edit" data-id="${x.id}">Add price</button>`}</div></div>`).join('');
  openSheet(x.name, `<div class="form">
    ${isComparing(x) ? '<span class="sh-badge" style="align-self:flex-start">Comparing</span>' : ''}
    <div class="lab">Where to buy</div>${opts || '<p class="note">No store yet. Add one so Penny can fill in the price when you buy.</p>'}
    <button class="btn sm" data-act="shop-edit" data-id="${x.id}" style="align-self:flex-start">${(x.options || []).length ? 'Edit item & stores' : '+ Add a store'}</button>
    <div class="box pad sh-facts"><div><span>Category</span><span>${esc((cat(x.categoryId) || {}).name || 'None')}</span></div><div><span>Budget left</span><span>${left === null ? 'No budget set' : rp(left)}</span></div><div><span>Last bought</span><span>${esc(x.lastBought ? dateLabel(x.lastBought) : 'Never')}</span></div></div>
    <button class="btn pri" data-act="shop-buy" data-id="${x.id}">Mark as bought</button>
    <div class="btnrow"><button class="btn danger" data-act="shop-del" data-id="${x.id}">Delete</button><button class="btn" style="flex:1" data-act="shop-towish" data-id="${x.id}">Move to Wishlist</button></div></div>`);
}
const SHOP_OPT_ROW = (o, i) => `<div class="sh-optin"><div class="row2"><label>Store<input data-so-store maxlength="30" value="${esc(o.store || '')}" placeholder="e.g. Watsons"></label><label>Price<input data-so-price inputmode="numeric" data-amt value="${o.price ? nf.format(o.price) : ''}" placeholder="0"></label></div><label>Product link (optional)<input data-so-link type="url" maxlength="300" value="${esc(o.link || '')}" placeholder="https://"></label><input type="hidden" data-so-id value="${esc(o.id || '')}"></div>`;
function shopForm(x) {
  const isNew = !x; x = x || { name: '', categoryId: shopCatDefault(), options: [{}], compare: false };
  const opts = (x.options && x.options.length ? x.options : [{}]);
  openSheet(isNew ? 'New item' : 'Edit item', `<div class="form">
    <label for="sh-name">Item<input id="sh-name" maxlength="40" value="${esc(x.name)}" placeholder="e.g. Sunscreen"></label>
    <div class="lab">Category</div><div class="cats" id="sh-cat">${S.categories.filter(c => c.kind === 'expense').map(c => `<button data-act="pick" data-v="${c.id}" aria-pressed="${x.categoryId === c.id}">${esc(c.name)}</button>`).join('')}</div>
    <label for="sh-newcat">Or a new category<input id="sh-newcat" maxlength="28" placeholder="e.g. Personal care"></label>
    <div class="lab">Stores & prices</div><div id="sh-opts">${opts.map(SHOP_OPT_ROW).join('')}</div>
    <button class="btn sm" data-act="shop-addopt" style="align-self:flex-start">+ Another store</button>
    <label class="sh-toggle"><input type="checkbox" id="sh-compare" ${x.compare ? 'checked' : ''}> Still comparing stores</label>
    <p class="err" id="sh-err"></p>
    <button class="btn pri" data-act="shop-save" data-id="${x.id || ''}">Save</button></div>`);
}
function shopBuySheet(x) {
  const opts = (x.options || []).filter(o => o.store || o.price), best = opts.filter(o => o.price > 0).sort((a, b) => a.price - b.price)[0] || opts[0];
  openSheet('Mark as bought', `<div class="form" data-shop="${x.id}">
    <p class="note" style="font-family:var(--serif);font-size:24px;color:var(--ink)">${esc(x.name)}</p>
    ${opts.length ? `<div class="lab">Bought at</div><div class="accs" id="sb-store">${opts.map(o => `<button data-act="sb-store" data-v="${o.id}" data-price="${o.price || 0}" aria-pressed="${o === best}">${esc(o.store || 'Store')}</button>`).join('')}<button data-act="sb-store" data-v="" data-price="0" aria-pressed="false">Other</button></div>`
      : `<label for="sb-other">Bought at (optional)<input id="sb-other" maxlength="30" placeholder="e.g. Watsons"></label>`}
    <label for="sb-amt">Final price paid<div class="amtin"><span>Rp</span><input id="sb-amt" inputmode="numeric" data-amt placeholder="0" value="${best && best.price ? nf.format(best.price) : ''}"></div></label>
    <p class="note">Filled from the store you picked. Change it if you paid less with a voucher.</p>
    <div class="lab">Paid from</div><div class="accs" id="sb-acc">${live().filter(a => a.kind !== 'investasi').map(a => `<button data-act="pick" data-v="${a.id}" aria-pressed="${a.id === (acc(S.lastAccount) ? S.lastAccount : (live()[0] || {}).id)}">${esc(a.name)}</button>`).join('')}</div>
    <div class="box pad sh-facts"><div><span>Category</span><span>${esc((cat(x.categoryId) || {}).name || 'None')}</span></div><div><span>Date</span><span>Today</span></div></div>
    <p class="err" id="sb-err"></p>
    <button class="btn pri" data-act="shop-log" data-id="${x.id}">Log expense</button></div>`);
}

/* tempel dari Notes: satu barang per baris, mis. "sabun muka cetaphil😅  176.000 tiktok" */
function parseShopLines(txt) {
  return String(txt || '').split(/\n+/).map(l => l.trim()).filter(Boolean).map(line => {
    const done = /✅|✔|☑/.test(line), compare = /😅/.test(line);
    let s = line.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ').replace(/\s+/g, ' ').trim();
    let price = 0, store = '', name = s;
    const m = s.match(/^(.*?)[\s:=\-–—]*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?:\s+(.*))?$/i);
    if (m) { name = m[1].trim(); price = parseInt(m[2].replace(/\D/g, ''), 10) || 0; store = (m[3] || '').trim(); }
    name = name.replace(/[\s:=\-–—]+$/, '');
    if (!price) { const w = name.match(/^(.*\S)\s+(?:di\s+)?(watsons?|shopee|tiktok(?:\s*shop)?|tokopedia|lazada|guardian|indomaret|alfamart|blibli|ikea|uniqlo|zara|h&m|ace)$/i); if (w) { name = w[1].replace(/\s+di$/i, ''); store = w[2]; } }
    const nice = v => v ? v.replace(/^watson$/i, 'Watsons').replace(/^tiktok$/i, 'TikTok Shop').replace(/^shopee$/i, 'Shopee').replace(/^tokopedia$/i, 'Tokopedia').replace(/^./, c => c.toUpperCase()) : '';
    return { line, name: name ? name.charAt(0).toUpperCase() + name.slice(1) : '', price, store: nice(store), done, compare };
  });
}
function shopPasteSheet() {
  openSheet('Paste from Notes', `<div class="form"><label for="sp-txt">Paste your list. One item per line; a price and store are optional, like "Cetaphil face wash 176.000 TikTok". Lines ticked ✅ are skipped, and 😅 marks an item you're still comparing.<textarea id="sp-txt" placeholder="sunscreen&#10;sabun muka cetaphil 176.000 tiktok"></textarea></label>
    <div class="lab">Category for these items</div><div class="cats" id="sp-cat">${S.categories.filter(c => c.kind === 'expense').map(c => `<button data-act="pick" data-v="${c.id}" aria-pressed="${c.id === shopCatDefault()}">${esc(c.name)}</button>`).join('')}</div>
    <div id="sp-prev"></div><button class="btn pri" data-act="shop-paste-save" disabled>Add to list</button></div>`);
  const ta = $('#sp-txt'), prev = () => { const items = parseShopLines(ta.value), ok = items.filter(x => x.name && !x.done);
    $('#sp-prev').innerHTML = items.length ? `<div class="box list">${items.map(x => `<div class="row"><span class="m"><b style="${x.done ? 'color:var(--muted);text-decoration:line-through' : ''}">${esc(x.name || x.line)}</b><span>${x.done ? 'Already bought · skipped' : [x.store, x.compare ? 'Comparing' : ''].filter(Boolean).join(' · ') || '&nbsp;'}</span></span><span class="v num">${x.price ? rp(x.price) : '—'}</span></div>`).join('')}</div>` : '';
    const btn = $('#sheet [data-act=shop-paste-save]'); btn.disabled = !ok.length; btn.textContent = ok.length ? `Add ${ok.length} to list` : 'Add to list'; };
  ta.addEventListener('input', prev);
}

/* debts */
let debtTab = 'owed';
function vDebts() {
  const plus = `<button class="pill iconbtn" data-act="debt-new" aria-label="Add debt">${ic24('<path d="M12 5v14M5 12h14"/>')}</button>`;
  const owedToMe = DEBTS().filter(d => d.type === 'owed').reduce((s, d) => s + debtLeft(d), 0);
  const iOwe = DEBTS().filter(d => d.type === 'owe').reduce((s, d) => s + debtLeft(d), 0);
  const self = DEBTS().filter(d => d.type === 'self').reduce((s, d) => s + debtLeft(d), 0);
  let h = header('Debts', 'Lent, borrowed and owed to yourself', plus, true);
  h += `<div class="tiles"><div class="tile"><span>They owe you</span><b class="num plus">${rp(owedToMe)}</b></div><div class="tile"><span>You owe</span><b class="num">${rp(iOwe + self)}</b>${self ? `<span class="num">incl. ${k(self)} to yourself</span>` : ''}</div></div>`;
  h += `<div class="seg">${Object.keys(DEBT_TYPES).map(t => `<button data-act="debt-tab" data-v="${t}" aria-pressed="${debtTab === t}">${t === 'owed' ? 'Owed to me' : t === 'owe' ? 'I owe' : 'Myself'}</button>`).join('')}</div>`;
  const list = DEBTS().filter(d => d.type === debtTab), open = list.filter(isOpen).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')), done = list.filter(d => !isOpen(d));
  const row = d => { const dt = dueText(d), late = d.due && debtLeft(d) && daysTo(d.due) <= 3;
    return `<button class="row" data-act="debt-open" data-id="${d.id}"><span class="av" style="background:${avColor(d.person)}">${esc(initials(d.person))}</span><span class="m"><b>${esc(d.person)}</b><span>${[d.note, dt ? `<span style="color:${late ? 'var(--bad)' : 'var(--muted)'}">${dt}</span>` : ''].filter(Boolean).join(' · ')}</span></span><span class="v num ${d.type === 'owed' ? 'plus' : ''}">${isItem(d) ? `Item<small>${isOpen(d) ? 'not money' : 'settled'}</small>` : `${rp(debtLeft(d) || d.amount)}<small>${debtLeft(d) ? (debtPaid(d) ? `of ${k(d.amount)}` : 'left') : 'settled'}</small>`}</span></button>`; };
  h += open.length ? `<div class="box list">${open.map(row).join('')}</div>` : `<div class="box empty">${debtTab === 'owed' ? 'Nobody owes you anything right now.' : debtTab === 'owe' ? 'You owe nobody. Lovely.' : 'Nothing borrowed from your own savings.'}</div>`;
  if (done.length) h += `<div class="sec"><h2>Settled</h2></div><div class="box list">${done.slice(0, 10).map(row).join('')}</div>`;
  h += `<button class="btn sm" data-act="debt-paste" style="align-self:flex-start">Paste from Notes</button>`;
  h += `<p class="note">Debt payments change your account balances but never count as spending or income in your budget.</p>`;
  return h;
}
function accPicker(id, includeNone, noneLabel) {
  return `<div class="accs" id="${id}">${includeNone ? `<button data-act="pick" data-v="" aria-pressed="true">${noneLabel || 'Not recorded'}</button>` : ''}${live().filter(a => a.kind !== 'investasi').map((a, i) => `<button data-act="pick" data-v="${a.id}" aria-pressed="${!includeNone && i === 0}">${esc(a.name)}</button>`).join('')}</div>`;
}
const picked = id => { const b = document.querySelector(`#${id} button[aria-pressed="true"]`); return b ? b.dataset.v : ''; };
function debtForm(d, fresh) {
  const isNew = fresh || !d; d = d || { type: debtTab, person: '', amount: 0, note: '', due: '' };
  const flow = { owed: 'Money left from', owe: 'Money came into' }[d.type];
  openSheet(isNew ? 'New debt' : 'Edit debt', `<div class="form">
    <div class="seg">${Object.keys(DEBT_TYPES).map(t => `<button data-act="debt-type" data-v="${t}" aria-pressed="${d.type === t}">${DEBT_TYPES[t][0]}</button>`).join('')}</div>
    <label for="db-person">${d.type === 'self' ? 'What for' : 'Who'}<input id="db-person" maxlength="30" value="${esc(d.person)}" placeholder="${d.type === 'self' ? 'e.g. Emergency fund' : 'e.g. Andi'}"></label>
    <label for="db-amt">Amount<div class="amtin"><span>Rp</span><input id="db-amt" inputmode="numeric" data-amt value="${d.amount ? nf.format(d.amount) : ''}" placeholder="0"></div></label>
    <label for="db-note">Note (optional)<input id="db-note" maxlength="60" value="${esc(d.note)}"></label>
    <label for="db-due">Due date (optional)<input id="db-due" type="date" value="${esc(d.due || '')}"></label>
    ${isNew && flow ? `<div class="lab">${flow}</div>${accPicker('db-acc', true, 'Cash / already recorded')}<p class="note">Pick an account and Penny records the money moving, without touching your budget.</p>` : ''}
    <p class="err" id="db-err"></p>
    <div class="btnrow">${!isNew ? `<button class="btn danger" data-act="debt-del" data-id="${d.id}">Delete</button>` : ''}<button class="btn pri" style="flex:1" data-act="debt-save" data-id="${d.id || ''}">Save</button></div></div>`);
  $('#sheet').dataset.debtType = d.type;
}
function debtSheet(d) {
  if (isItem(d)) return openSheet(d.person, `<div class="form"><div><span class="note">${DEBT_TYPES[d.type][1]}</span><div class="big2" style="font-size:30px">${esc(d.note || 'Item')}</div><span class="note">Not money · ${d.settled ? 'settled' : 'still open'}</span></div>
    <div class="btnrow"><button class="btn" data-act="debt-edit" data-id="${d.id}">Edit</button><button class="btn pri" style="flex:1" data-act="debt-settle" data-id="${d.id}">${d.settled ? 'Reopen' : 'Mark as settled'}</button></div></div>`);
  const left = debtLeft(d), dir = d.type === 'owed' ? 'Received into' : d.type === 'owe' ? 'Paid from' : 'Paid back from';
  const hist = (d.payments || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  openSheet(d.person, `<div class="form">
    <div><span class="note">${DEBT_TYPES[d.type][1]}</span><div class="big2 num" style="font-size:34px">${rp(left)}</div><span class="note num">of ${rp(d.amount)}${d.note ? ' · ' + esc(d.note) : ''}${dueText(d) ? ' · ' + dueText(d) : ''}</span></div>
    ${left ? `<label for="dp-amt">${d.type === 'owed' ? 'Payment received' : 'Payment made'}<div class="amtin"><span>Rp</span><input id="dp-amt" inputmode="numeric" data-amt value="${nf.format(left)}"></div></label>
    <div class="lab">${dir}</div>${accPicker('dp-acc', true, d.type === 'self' ? 'Just mark it' : 'Cash')}
    ${d.type === 'self' ? `<div class="lab">Back into (optional)</div>${accPicker('dp-to', true, 'Same place')}` : ''}
    <p class="err" id="dp-err"></p>
    <button class="btn pri" data-act="debt-pay" data-id="${d.id}">${d.type === 'owed' ? 'Record payment' : 'Pay'}</button>` : `<p class="note" style="color:var(--good)">Fully settled.</p>`}
    ${hist.length ? `<div class="sec"><h2>Payments</h2></div><div class="box list">${hist.map(p => `<div class="row"><span class="m"><b class="num">${rp(p.amount)}</b><span>${esc(dateLabel(p.date))}${acc(p.accountId) ? ' · ' + esc(acc(p.accountId).name) : p.note ? ' · ' + esc(p.note) : ' · not recorded'}</span></span><button class="btn sm" data-act="debt-unpay" data-id="${d.id}" data-pid="${p.id}">Undo</button></div>`).join('')}</div>` : ''}
    <div class="btnrow"><button class="btn" data-act="debt-edit" data-id="${d.id}">Edit</button></div></div>`);
}
/* tempel catatan hutang: bagian "I owe" / "I owe myself" / "They owe", baris "nama : 25 + 47,3 - 27" (minus = pembayaran) */
const kk = v => v >= 1e6 ? k(v) : 'Rp' + (v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'K';
const MY_SHARE = /punya ?gu|punya ?gue|punyaku|bagian ?(gu|gue|ku|saya)|my share/i;
function numTok(t) {
  t = t.trim(); if (!/^\d[\d.,]*$/.test(t)) return null;
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return +t.replace(/\./g, '');
  if (/^\d{1,3}(,\d{3})+$/.test(t)) return +t.replace(/,/g, '');
  const v = parseFloat(t.replace(',', '.')); if (isNaN(v)) return null;
  return v < 1000 ? Math.round(v * 1000) : Math.round(v);   // "47,3" di catatan = Rp47.300
}
function parseDebtNotes(txt) {
  const out = []; let type = null;
  for (let raw of String(txt || '').split(/\n/)) {
    const line = raw.trim(); if (!line) continue;
    if (/^i owe (my ?self|myself)\b/i.test(line)) { type = 'self'; continue; }
    if (/^i owe\b/i.test(line)) { type = 'owe'; continue; }
    if (/^they owe\b/i.test(line)) { type = 'owed'; continue; }
    if (!type) { out.push({ line, skip: 'Add a heading first: "I owe", "I owe myself" or "They owe"' }); continue; }
    let name, expr; const c = line.indexOf(':');
    if (c > 0) { name = line.slice(0, c).trim(); expr = line.slice(c + 1).trim(); }
    else { const m = line.match(/^(.*?)\s*(\d[\d.,]*(?:\s*[+-]\s*\d[\d.,]*)*)$/); name = m ? m[1].trim() : line; expr = m ? m[2] : ''; }
    const parts = expr.split(/\s*([+-])\s*/), plus = [], minus = [], items = []; let sign = '+', share = false;
    for (const p of parts) { if (p === '+' || p === '-') { sign = p; continue; } if (!p) continue; const v = numTok(p);
      if (v == null) { if (sign === '-' && MY_SHARE.test(p)) share = true; else items.push(p.trim()); }
      else (sign === '+' ? plus : minus).push(v); sign = '+'; }
    const sumP = plus.reduce((a, b) => a + b, 0), sumM = minus.reduce((a, b) => a + b, 0);
    if (!name && sumP) {  // baris angka saja: subtotal atau pos tanpa nama
      const prev = out.filter(x => x.type === type && !x.skip && !x.subtotalCheck).reduce((a, x) => a + (x.amount || 0), 0), recent = []; let acc2 = 0;
      for (let i = out.length - 1; i >= 0 && out[i].type === type && !out[i].skip; i--) { acc2 += out[i].amount || 0; recent.push(acc2); }
      if (recent.some(v => Math.abs(v - sumP) <= Math.max(50000, sumP * 0.01)) || Math.abs(prev - sumP) <= Math.max(50000, sumP * 0.01)) { out.push({ line, skip: `Looks like a subtotal (${rp(sumP)}), skipped` }); continue; }
      name = 'Untitled';
    }
    let amount = sumP, payments = minus.slice(), warn = [];
    if (share) { const people = name.split(/\s*[,&]\s*|\s+dan\s+/i).filter(Boolean).length; amount = Math.round(sumP * people / (people + 1)); warn.push(`Split ${people + 1} ways; your share ${rp(sumP - amount)} left out`); }
    if (payments.reduce((a, b) => a + b, 0) > amount) { warn.push('Payments exceed the amount; kept as notes'); payments = []; }
    if (name === 'Untitled') warn.push('No name in your notes');
    if (/^\d{1,2}\s+(jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)/i.test(name)) warn.push('Name looks like a date');
    if (!amount && !items.length) { out.push({ line, skip: 'No amount found' }); continue; }
    out.push({ line, type, person: name.replace(/\s*,\s*/g, ', ').replace(/\b\w/g, ch => ch.toUpperCase()), amount, payments, note: items.join(', ') + (plus.length > 1 && !share ? (items.length ? ' · ' : '') + plus.map(kk).join(' + ') : ''), warn: warn.join('. ') });
  }
  return out;
}
function debtPasteSheet() {
  openSheet('Paste from Notes', `<div class="form"><label for="dn-txt">Paste your debt notes. Use the headings "I owe", "I owe myself" and "They owe". A minus means a payment.<textarea id="dn-txt" style="min-height:160px" placeholder="They owe\ntaki : 25 + 47,3 + 57 - 27"></textarea></label>
    <div id="dn-prev"></div><button class="btn pri" data-act="debt-paste-save" disabled>Add debts</button></div>`);
  const ta = $('#dn-txt'), prev = () => { const items = parseDebtNotes(ta.value), ok = items.filter(x => !x.skip);
    const lab = { owed: 'They owe me', owe: 'I owe', self: 'Myself' };
    $('#dn-prev').innerHTML = items.length ? `<div class="box list">${items.map(x => x.skip ? `<div class="row"><span class="m"><b style="color:var(--muted)">${esc(x.line)}</b><span>${esc(x.skip)}</span></span></div>`
      : `<div class="row"><span class="m"><b>${esc(x.person)}</b><span>${lab[x.type]}${x.note ? ' · ' + esc(x.note) : ''}${x.payments.length ? ` · paid ${x.payments.map(kk).join(' + ')}` : ''}${x.warn ? `<br><span style="color:var(--bad)">${esc(x.warn)}</span>` : ''}</span></span><span class="v num">${x.amount ? rp(x.amount - x.payments.reduce((a, b) => a + b, 0)) : 'Item'}${x.amount && x.payments.length ? `<small>of ${k(x.amount)}</small>` : ''}</span></div>`).join('')}</div>` : '';
    const btn = $('#sheet [data-act=debt-paste-save]'); btn.disabled = !ok.length; btn.textContent = ok.length ? `Add ${ok.length} debt${ok.length > 1 ? 's' : ''}` : 'Add debts'; };
  ta.addEventListener('input', prev);
}
function debtTx(d, amount, accountId, dirIn, date) {
  const t = { id: uid(), date: date || today(), time: tstr(new Date()), type: dirIn ? 'income' : 'expense', amount, accountId, note: '', merchant: d.person, source: 'debt', debt: d.id, created: Date.now() };
  S.transactions.push(t); return t.id;
}

const ROOT_VIEWS = ['onboarding', 'beranda', 'budget', 'aset', 'lainnya'];
const RA_PILL = `<button class="rapill" data-act="roundapp" aria-label="Back to roundapp"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>roundapp</span></button>`;
/* layar lebar (Mac/iPad): isi dibagi dua kolom; HP tidak berubah */
const WIDE = window.matchMedia('(min-width:760px)');
function wide(right) {
  const m = $('#main'); m.classList.toggle('one', !right);
  if (!WIDE.matches || !right) return;
  const l = document.createElement('div'), r = document.createElement('div'); l.className = 'dc dl'; r.className = 'dc dr';
  [...m.children].forEach(e => { if (e.matches('header,.rapill,.back')) return; (e.matches(right) ? r : l).append(e); });
  m.append(l, r);
}
WIDE.addEventListener('change', () => render());

function render() {
  const v = S.setupDone ? view() : 'onboarding';
  const fn = { onboarding: vOnboarding, beranda: vBeranda, kotak: vKotak, riwayat: vRiwayat, aset: vAset, budget: vBudget, pengaturan: vPengaturan, lainnya: vLainnya, akun: vAkun, wishlist: vWishlist, debts: vDebts, shopping: vShopping }[v];
  $('#main').innerHTML = (EMBED && ROOT_VIEWS.includes(v) ? RA_PILL : '') + fn();
  if (v === 'budget') { const secs = document.querySelectorAll('#main>.sec'), at = secs[secs.length > 1 ? 1 : 0]; for (let e = at; e; e = e.nextElementSibling) e.classList.add('rt'); }
  wide({ beranda: '#rest', budget: '.rt' }[v]);
  if (v === 'beranda') layoutWallet(false);
  const navV = ['kotak', 'riwayat', 'pengaturan', 'akun'].includes(v) ? 'lainnya' : ['wishlist', 'debts', 'shopping'].includes(v) ? 'beranda' : v;
  document.querySelectorAll('nav.tabs a[data-v]').forEach(a => a.dataset.v === navV ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('nav.tabs').style.display = v === 'onboarding' ? 'none' : '';
  document.querySelectorAll('[data-amt], #ob-budget').forEach(bindAmt);
  const q = $('#q'); if (q) q.addEventListener('input', () => { query = q.value; const list = sortTx(S.transactions.filter(t => periodOf(t.date) === curMonth && (filter === 'all' || t.type === filter))); const qq = norm(query);
    $('#rlist').innerHTML = riwayatList(qq ? list.filter(t => norm([t.merchant, t.note, (cat(t.categoryId) || {}).name, (acc(t.accountId) || {}).name].join(' ')).includes(qq)) : list); });
  document.querySelectorAll('[data-ib]').forEach(el => el.addEventListener('change', () => { const it = S.inbox.find(x => x.id === el.dataset.id); if (!it) return;
    if (el.dataset.ib === 'acc') it.accountId = el.value || null; if (el.dataset.ib === 'amt') it.p.amount = parseAmt(el.value) || null; save(); render(); }));
}

/* ---------- sheet & dialog ---------- */
function openSheet(title, html) { const s = $('#sheet'); s.innerHTML = `<div class="hd"><h2>${esc(title)}</h2><button class="pill" data-act="close">Close</button></div>` + html; s.classList.add('on'); $('#backdrop').classList.add('on'); s.scrollTop = 0; s.querySelectorAll('[data-amt]').forEach(bindAmt); }
function closeSheet() { $('#sheet').classList.remove('on'); $('#backdrop').classList.remove('on'); }
let tt; function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2800); }
function confirmBox(msg, yes) { return new Promise(res => { const d = $('#dialog'); $('#dlgMsg').textContent = msg; $('#dlgYes').textContent = yes || 'Yes'; d.classList.add('on');
  const done = v => { d.classList.remove('on'); $('#dlgYes').onclick = $('#dlgNo').onclick = null; res(v); }; $('#dlgYes').onclick = () => done(true); $('#dlgNo').onclick = () => done(false); }); }
function bindAmt(el) { if (el._b) return; el._b = 1; el.addEventListener('input', () => { const n = parseAmt(el.value); el.value = n ? nf.format(n) : ''; }); }

/* form transaksi */
let D = null;
function txForm(t, preset) {
  if (t) D = Object.assign({}, t, { _edit: true });
  else { const n = new Date(); D = Object.assign({ type: 'expense', amount: 0, date: dstr(n), time: tstr(n), accountId: (acc(S.lastAccount) && acc(S.lastAccount).kind !== 'tunai' ? S.lastAccount : (live()[0] || {}).id), merchant: '', note: '' }, preset || {}); }
  renderTxForm();
}
function readTx() { const g = id => { const e = document.getElementById(id); return e ? e.value : undefined; };
  if (g('f-amt') !== undefined) D.amount = parseAmt(g('f-amt')); if (g('f-date')) D.date = g('f-date'); if (g('f-time')) D.time = g('f-time').replace(':', '.');
  if (g('f-merchant') !== undefined) D.merchant = g('f-merchant').trim(); if (g('f-note') !== undefined) D.note = g('f-note').trim(); }
function renderTxForm() {
  const ty = D.type;
  const accs = live().filter(a => ty === 'transfer' || a.kind !== 'investasi');
  let h = `<div class="form"><div class="seg">${[['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']].map(([v, l]) => `<button data-act="f-type" data-v="${v}" aria-pressed="${ty === v}">${l}</button>`).join('')}</div>
  <div class="amtin"><span>Rp</span><input id="f-amt" inputmode="numeric" data-amt placeholder="0" autocomplete="off" value="${D.amount ? nf.format(D.amount) : ''}" aria-label="Amount"></div>
  <div class="lab">${ty === 'income' ? 'To' : 'From'}</div><div class="accs">${accs.map(a => `<button data-act="f-acc" data-v="${a.id}" aria-pressed="${D.accountId === a.id}">${esc(a.name)}</button>`).join('')}</div>`;
  if (ty === 'transfer') h += `<div class="lab">To</div><div class="accs">${live().filter(a => a.id !== D.accountId).map(a => `<button data-act="f-to" data-v="${a.id}" aria-pressed="${D.toId === a.id}">${esc(a.name)}</button>`).join('')}</div>`;
  else { const sug = suggestCats(D.merchant, '', ty); if (!D.categoryId || !cat(D.categoryId) || cat(D.categoryId).kind !== ty) D.categoryId = D._edit ? D.categoryId : null;
    h += `<div class="lab">Category</div><div class="cats">${sug.map(id => `<button data-act="f-cat" data-v="${id}" aria-pressed="${D.categoryId === id}">${esc(cat(id).name)}</button>`).join('')}</div>`;
    h += `<label for="f-merchant">${ty === 'income' ? 'From' : 'Merchant / place'} (optional)<input id="f-merchant" maxlength="40" value="${esc(D.merchant)}" placeholder="${ty === 'income' ? 'e.g. Office' : 'e.g. Kopi Kenangan'}"></label>`; }
  h += `<div class="row2"><label for="f-date">Date<input type="date" id="f-date" value="${esc(D.date)}" max="${today()}"></label><label for="f-time">Time<input type="time" id="f-time" value="${esc((D.time || '').replace('.', ':'))}"></label></div>
  <label for="f-note">Note (optional)<input id="f-note" maxlength="80" value="${esc(D.note)}"></label><p class="err" id="f-err"></p>
  <div class="btnrow">${D._edit ? '<button class="btn danger" data-act="tx-del">Delete</button>' : ''}<button class="btn pri" style="flex:1" data-act="tx-save">Save</button></div></div>`;
  openSheet(D._edit ? 'Edit transaction' : 'New transaction', h);
  const m = $('#f-merchant'); if (m) m.addEventListener('change', () => { readTx(); if (!D.categoryId) { const s = suggestCats(D.merchant, '', D.type); if (s.length && S.merchantMap[norm(D.merchant)]) { D.categoryId = s[0]; renderTxForm(); } } });
  if (!D._edit) setTimeout(() => { const a = $('#f-amt'); if (a) a.focus(); }, 250);
}
function saveTx() {
  readTx(); const e = $('#f-err');
  if (!(D.amount > 0)) return e.textContent = 'Please enter an amount.';
  if (!acc(D.accountId)) return e.textContent = 'Please choose an account.';
  if (D.type === 'transfer' && (!acc(D.toId) || D.toId === D.accountId)) return e.textContent = 'Please choose a different destination account.';
  if (D.type !== 'transfer' && !D.categoryId) return e.textContent = 'Please choose a category.';
  const t = { id: D.id || uid(), date: D.date, time: D.time, type: D.type, amount: D.amount, accountId: D.accountId, note: D.note || '', source: D.source || 'manual', created: D.created || Date.now() };
  if (D.rawKey) t.rawKey = D.rawKey;
  if (D.type === 'transfer') t.toId = D.toId; else { t.categoryId = D.categoryId; t.merchant = D.merchant || ''; learn(t.merchant, t.categoryId); }
  const i = S.transactions.findIndex(x => x.id === t.id);
  if (i >= 0) S.transactions[i] = t; else S.transactions.push(t);
  if (D.fromInbox) S.inbox = S.inbox.filter(x => x.id !== D.fromInbox);
  S.lastAccount = t.accountId;
  closeSheet(); commit(); toast(D._edit ? 'Changes saved.' : saveToast(t, daily().mood));
}

/* akun */
function accForm(a) {
  const isNew = !a; a = a || { name: '', kind: 'ewallet', currency: 'IDR', initial: 0, initialCost: 0 };
  const inv = a.kind === 'investasi';
  let h = `<div class="form"><label for="a-name">Name<input id="a-name" maxlength="24" value="${esc(a.name)}"></label>`;
  if (isNew) h += `<label for="a-kind">Type<select id="a-kind">${Object.keys(KIND_LABEL).filter(k2 => k2 !== 'tunai').map(k2 => `<option value="${k2}">${KIND_LABEL[k2]}</option>`).join('')}</select></label>`;
  if (inv && !isNew) h += `<p class="note">This account's value comes from its assets. Update them on the Investments screen.</p>`;
  else if (!isNew) { const cur = accountValue(a);
    h += `<label for="a-real">Actual balance now<div class="amtin"><span>Rp</span><input id="a-real" inputmode="numeric" data-amt value="${nf.format(Math.max(0, cur))}"></div></label><p class="note">If it differs from the app (a missed transaction, say), enter the real balance and Penny will adjust.</p>`; }
  else h += `<label for="a-init">Current balance<div class="amtin"><span>Rp</span><input id="a-init" inputmode="numeric" data-amt placeholder="0"></div></label>`;
  if (isNew || a.kind === 'bank' || a.kind === 'ewallet') h += `<label for="a-last4">Last 4 digits of account number (optional)<input id="a-last4" inputmode="numeric" maxlength="4" pattern="[0-9]*" value="${esc(a.last4 || '')}" placeholder="e.g. 4021"></label>`;
  h += `<p class="err" id="a-err"></p><div class="btnrow">${!isNew ? `<button class="btn danger" data-act="acc-del" data-id="${a.id}">Delete</button>` : ''}<button class="btn pri" style="flex:1" data-act="acc-save" data-id="${a.id || ''}">Save</button></div></div>`;
  openSheet(isNew ? 'New account' : a.name, h);
}
function accSave(id) {
  const name = $('#a-name').value.trim(); if (!name) return $('#a-err').textContent = 'Please enter a name.';
  const l4el = $('#a-last4'), last4 = l4el ? l4el.value.replace(/\D/g, '').slice(-4) : '';
  if (!id) { const kind = $('#a-kind').value; S.accounts.push({ id: uid(), name, kind, currency: 'IDR', initial: kind === 'investasi' ? 0 : parseAmt($('#a-init').value), initialCost: 0, valuation: null, assets: kind === 'investasi' ? [] : undefined, last4: kind === 'bank' || kind === 'ewallet' ? last4 : '' }); }
  else { const a = acc(id); a.name = name; if (l4el) a.last4 = last4;
    if (a.kind === 'investasi') { /* nilai dari aset */ }
    else { const real = parseAmt($('#a-real').value); a.initial += real - accountValue(a); } }
  closeSheet(); commit(); toast('Account saved.');
}

/* ---------- aksi ---------- */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, id = el.dataset.id;
  if (el.tagName === 'A') ev.preventDefault();
  const it = id ? S.inbox.find(x => x.id === id) : null;
  switch (a) {
    case 'close': closeSheet(); break;
    case 'go': location.hash = '#' + el.dataset.to; break;
    case 'pick': el.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); break;
    /* wishlist */
    case 'wl-new': wlForm(null); break;
    case 'wl-paste': wlPasteSheet(); break;
    case 'wl-paste-save': { const items = parseWishLines($('#wl-paste-txt').value).filter(x => x.name && x.price); let n = WL().length;
      items.forEach(x => WL().push({ id: uid(), name: x.name, price: x.price, saved: 0, link: '', note: '', created: Date.now(), order: n++ }));
      closeSheet(); commit(); toast(`${items.length} item${items.length === 1 ? '' : 's'} added to your wishlist.`); break; }
    case 'wl-edit': wlForm(WL().find(x => x.id === id)); break;
    case 'wl-open': { const x = WL().find(y => y.id === id); if (x) wlSheet(x); break; }
    case 'wl-save': { const name = $('#wl-name').value.trim(), price = parseAmt($('#wl-price').value);
      if (!name) { $('#wl-err').textContent = 'Please name the item.'; break; } if (!price) { $('#wl-err').textContent = 'Please enter the price.'; break; }
      const data = { name, price, link: $('#wl-link').value.trim(), note: $('#wl-note').value.trim() };
      if (id) Object.assign(WL().find(x => x.id === id), data); else WL().push(Object.assign({ id: uid(), saved: Math.min(price, parseAmt(($('#wl-saved') || {}).value || '')), created: Date.now(), order: WL().length }, data));
      closeSheet(); commit(); toast(id ? 'Wish updated.' : 'Added to your wishlist.'); break; }
    case 'wl-add': case 'wl-take': { const x = WL().find(y => y.id === id), v = parseAmt($('#wl-amt').value); if (!x || !v) break;
      x.saved = Math.max(0, Math.min(x.price, (x.saved || 0) + (a === 'wl-add' ? v : -v))); commit(); wlSheet(x);
      toast(a === 'wl-add' ? (x.saved >= x.price ? `${x.name} is fully saved. Your call now.` : `${k(v)} set aside. ${k(x.price - x.saved)} to go.`) : `${k(v)} taken back.`); break; }
    case 'wl-buy': { const x = WL().find(y => y.id === id), amt = parseAmt($('#wl-paid').value), accId = picked('wl-accs');
      if (!amt) { $('#wl-err').textContent = 'Please enter the price paid.'; break; } if (!acc(accId)) { $('#wl-err').textContent = 'Please choose an account.'; break; }
      const shop = S.categories.find(c => c.kind === 'expense' && /shopping|belanja/i.test(c.name)) || S.categories.find(c => c.kind === 'expense');
      const t = { id: uid(), date: today(), time: tstr(new Date()), type: 'expense', amount: amt, accountId: accId, categoryId: shop && shop.id, merchant: x.name, note: 'Wishlist', source: 'wishlist', created: Date.now() };
      S.transactions.push(t); x.bought = { date: today(), amount: amt, accountId: accId, txId: t.id }; x.saved = 0;
      closeSheet(); commit(); toast(`Enjoy your ${x.name}. Recorded as ${k(amt)} spending.`); break; }
    case 'wl-del': confirmBox('Remove this item from your wishlist?', 'Remove').then(ok => { if (!ok) return; S.wishlist = WL().filter(x => x.id !== id); closeSheet(); commit(); }); break;
    /* shopping list */
    case 'shop-tab': shopTab = el.dataset.v; render(); break;
    case 'shop-new': shopForm(null); break;
    case 'shop-open': { const x = SHOP().find(y => y.id === id); if (x) shopSheet(x); break; }
    case 'shop-edit': shopForm(SHOP().find(y => y.id === id)); break;
    case 'shop-addopt': { const w = document.createElement('div'); w.innerHTML = SHOP_OPT_ROW({}, 0); const r = w.firstElementChild; $('#sh-opts').appendChild(r); r.querySelectorAll('[data-amt]').forEach(bindAmt); r.querySelector('input').focus(); break; }
    case 'shop-save': { const name = $('#sh-name').value.trim(); if (!name) { $('#sh-err').textContent = 'Please name the item.'; break; }
      let cid = picked('sh-cat'); const nc = $('#sh-newcat').value.trim();
      if (nc) { let c = S.categories.find(y => y.kind === 'expense' && norm(y.name) === norm(nc)); if (!c) { c = { id: uid(), name: nc, kind: 'expense', kw: [norm(nc)] }; S.categories.push(c); } cid = c.id; }
      const options = [...document.querySelectorAll('#sh-opts .sh-optin')].map(r => ({ id: r.querySelector('[data-so-id]').value || uid(), store: r.querySelector('[data-so-store]').value.trim(), price: parseAmt(r.querySelector('[data-so-price]').value), link: r.querySelector('[data-so-link]').value.trim() })).filter(o => o.store || o.price || o.link);
      const data = { name, categoryId: cid || shopCatDefault(), options, compare: $('#sh-compare').checked };
      if (id) Object.assign(SHOP().find(y => y.id === id), data); else SHOP().push(Object.assign({ id: uid(), created: Date.now(), order: SHOP().length }, data));
      closeSheet(); commit(); toast(id ? 'Item updated.' : 'Added to your list.'); break; }
    case 'shop-buy': { const x = SHOP().find(y => y.id === id); if (x) shopBuySheet(x); break; }
    case 'sb-store': el.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); if (+el.dataset.price) $('#sb-amt').value = nf.format(+el.dataset.price); break;
    case 'shop-log': { const x = SHOP().find(y => y.id === id); if (!x) break; const amt = parseAmt($('#sb-amt').value), accId = picked('sb-acc');
      if (!amt) { $('#sb-err').textContent = 'Please enter the price paid.'; break; } if (!acc(accId)) { $('#sb-err').textContent = 'Please choose an account.'; break; }
      const oid = $('#sb-store') ? picked('sb-store') : '', opt = (x.options || []).find(o => o.id === oid), store = opt ? opt.store : (($('#sb-other') || {}).value || '').trim();
      const cid = cat(x.categoryId) ? x.categoryId : shopCatDefault(), now = new Date();
      const t = { id: uid(), date: today(), time: tstr(now), type: 'expense', amount: amt, accountId: accId, categoryId: cid, merchant: x.name, note: store ? 'Shopping List · ' + store : 'Shopping List', source: 'shopping', created: Date.now() };
      S.transactions.push(t); S.lastAccount = accId;
      if (opt) opt.price = amt;
      x.bought = { date: today(), time: tstr(now), amount: amt, accountId: accId, store, txId: t.id }; x.compare = false;
      closeSheet(); commit(); toast(`${x.name} ticked off. ${k(amt)} recorded${cat(cid) ? ' in ' + cat(cid).name : ''}.`); break; }
    case 'shop-again': { const x = SHOP().find(y => y.id === id); if (!x) break;
      const opts = (x.options || []).map(o => Object.assign({}, o, { id: uid() }));
      if (x.bought.store && !opts.some(o => norm(o.store) === norm(x.bought.store))) opts.push({ id: uid(), store: x.bought.store, price: x.bought.amount, link: '' });
      SHOP().push({ id: uid(), name: x.name, categoryId: x.categoryId, options: opts, compare: false, lastBought: x.bought.date, created: Date.now(), order: SHOP().length });
      shopTab = 'buy'; closeSheet(); commit(); toast(`${x.name} is back on your list.`); break; }
    case 'shop-towish': { const x = SHOP().find(y => y.id === id); if (!x) break; const best = priced(x).sort((a, b) => a.price - b.price)[0] || (x.options || [])[0] || {};
      const w = { id: uid(), name: x.name, price: shopMin(x), saved: 0, link: best.link || '', note: (x.options || []).map(o => o.store).filter(Boolean).join(', '), created: Date.now(), order: WL().length };
      WL().push(w); S.shopping = SHOP().filter(y => y.id !== id); closeSheet(); commit(); location.hash = '#wishlist';
      if (!w.price) setTimeout(() => wlForm(w), 50); toast(w.price ? `${x.name} moved to your wishlist.` : `${x.name} moved. Add its price to start saving.`); break; }
    case 'shop-del': confirmBox('Remove this item from your list? Any purchase already recorded stays in History.', 'Remove').then(ok => { if (!ok) return; S.shopping = SHOP().filter(y => y.id !== id); closeSheet(); commit(); }); break;
    case 'shop-paste': shopPasteSheet(); break;
    case 'shop-paste-save': { const items = parseShopLines($('#sp-txt').value).filter(x => x.name && !x.done), cid = picked('sp-cat') || shopCatDefault(); let n = SHOP().length;
      items.forEach(x => SHOP().push({ id: uid(), name: x.name, categoryId: cid, options: x.store || x.price ? [{ id: uid(), store: x.store, price: x.price, link: '' }] : [], compare: x.compare, created: Date.now(), order: n++ }));
      shopTab = 'buy'; closeSheet(); commit(); toast(`${items.length} item${items.length === 1 ? '' : 's'} added to your list.`); break; }
    /* debts */
    case 'debt-tab': debtTab = el.dataset.v; render(); break;
    case 'debt-new': debtForm(null); break;
    case 'debt-paste': debtPasteSheet(); break;
    case 'debt-paste-save': { const items = parseDebtNotes($('#dn-txt').value).filter(x => !x.skip);
      items.forEach(x => DEBTS().push({ id: uid(), type: x.type, person: x.person, amount: x.amount, note: x.note, due: '', created: Date.now(), source: 'notes',
        payments: x.payments.map(v => ({ id: uid(), date: today(), amount: v, accountId: '', note: 'from notes' })) }));
      if (items.length) debtTab = items[0].type; closeSheet(); commit(); toast(`${items.length} debt${items.length > 1 ? 's' : ''} added.`); break; }
    case 'debt-settle': { const d = DEBTS().find(x => x.id === id); if (!d) break; d.settled = !d.settled; commit(); debtSheet(d); break; }
    case 'debt-type': { const keep = { type: el.dataset.v, person: $('#db-person').value, amount: parseAmt($('#db-amt').value), note: $('#db-note').value, due: $('#db-due').value }; debtForm(keep, true); break; }
    case 'debt-open': { const d = DEBTS().find(x => x.id === id); if (d) debtSheet(d); break; }
    case 'debt-edit': debtForm(DEBTS().find(x => x.id === id)); break;
    case 'debt-save': { const type = $('#sheet').dataset.debtType || debtTab, person = $('#db-person').value.trim(), amount = parseAmt($('#db-amt').value);
      if (!person) { $('#db-err').textContent = type === 'self' ? 'What was it for?' : 'Who is it?'; break; } if (!amount && !$('#db-note').value.trim()) { $('#db-err').textContent = 'Enter an amount, or describe the item in the note.'; break; }
      const data = { person, amount, note: $('#db-note').value.trim(), due: $('#db-due').value || '' };
      if (id) { const d = DEBTS().find(x => x.id === id); Object.assign(d, data); }
      else { const d = Object.assign({ id: uid(), type, created: Date.now(), payments: [] }, data); const accId = $('#db-acc') ? picked('db-acc') : '';
        if (accId) d.openTx = debtTx(d, amount, accId, type === 'owe'); DEBTS().push(d); debtTab = type; }
      closeSheet(); commit(); toast(id ? 'Debt updated.' : 'Debt recorded.'); break; }
    case 'debt-pay': { const d = DEBTS().find(x => x.id === id), amt = parseAmt($('#dp-amt').value), from = picked('dp-acc'), to = $('#dp-to') ? picked('dp-to') : '';
      if (!amt) { $('#dp-err').textContent = 'Please enter the amount.'; break; } if (amt > debtLeft(d)) { $('#dp-err').textContent = `That's more than the ${rp(debtLeft(d))} left.`; break; }
      const p = { id: uid(), date: today(), amount: amt, accountId: from || '' };
      if (d.type === 'self') { if (from && to && from !== to) { const t = { id: uid(), date: today(), time: tstr(new Date()), type: 'transfer', amount: amt, accountId: from, toId: to, note: 'Paid back: ' + d.person, source: 'debt', created: Date.now() }; S.transactions.push(t); p.txId = t.id; p.toId = to; } }
      else if (from) p.txId = debtTx(d, amt, from, d.type === 'owed');
      d.payments = d.payments || []; d.payments.push(p); commit(); debtSheet(d);
      toast(debtLeft(d) ? `${k(amt)} recorded. ${k(debtLeft(d))} left.` : `${d.person} is fully settled.`); break; }
    case 'debt-unpay': { const d = DEBTS().find(x => x.id === id), p = d && d.payments.find(y => y.id === el.dataset.pid); if (!p) break;
      confirmBox('Undo this payment?', 'Undo').then(ok => { if (!ok) return; if (p.txId) S.transactions = S.transactions.filter(t => t.id !== p.txId); d.payments = d.payments.filter(y => y !== p); commit(); debtSheet(d); }); break; }
    case 'debt-del': confirmBox('Delete this debt? Payments recorded in your accounts stay in History.', 'Delete').then(ok => { if (!ok) return; S.debts = DEBTS().filter(x => x.id !== id);  closeSheet(); commit(); }); break;
    case 'order': orderSheet(el.dataset.kind); break;
    case 'move': moveAcc(id, +el.dataset.dir); break;
    case 'roundapp': toRoundapp(); break;
    case 'back': location.hash = '#' + (prevView && prevView !== view() ? prevView : ['wishlist', 'debts', 'shopping'].includes(view()) ? 'beranda' : 'lainnya'); break;
    case 'card': selCard = selCard === id ? null : id; layoutWallet(true); if (selCard) window.scrollTo({ top: 0, behavior: 'smooth' }); break;
    case 'ob-done': {
      S.name = ($('#ob-name').value.trim() || 'there'); S.budget = parseAmt($('#ob-budget').value);
      S.accounts.forEach(x => { const e = document.getElementById('ob-' + x.id); if (e) x.initial = parseAmt(e.value); });
      S.setupDone = true; location.hash = '#beranda'; commit(); toast('All set. Cuki is looking after your wallet now.'); break; }
    case 'toggle-wealth': S.hideWealth = !S.hideWealth; commit(); break;
    case 'month': curMonth = addMonth(curMonth, +el.dataset.d); render(); break;
    case 'filter': filter = el.dataset.v; render(); break;
    case 'tx-new': txForm(null); break;
    case 'tx-edit': { const t = S.transactions.find(x => x.id === id); if (t) txForm(t); break; }
    case 'f-type': readTx(); D.type = el.dataset.v; if (D.type !== 'transfer') D.categoryId = null; renderTxForm(); break;
    case 'f-acc': readTx(); D.accountId = el.dataset.v; if (D.toId === D.accountId) D.toId = null; renderTxForm(); break;
    case 'f-to': readTx(); D.toId = el.dataset.v; renderTxForm(); break;
    case 'f-cat': D.categoryId = el.dataset.v; el.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); break;
    case 'tx-save': saveTx(); break;
    case 'tx-del': confirmBox('Delete this transaction?', 'Delete').then(ok => { if (!ok) return; S.transactions = S.transactions.filter(x => x.id !== D.id); closeSheet(); commit(); toast('Deleted.'); }); break;
    case 'budget-edit': openSheet('Monthly budget', `<div class="form"><div class="amtin"><span>Rp</span><input id="b-amt" inputmode="numeric" data-amt value="${S.budget ? nf.format(S.budget) : ''}" aria-label="Monthly budget"></div><p class="note">Your total spending limit for the month (excluding savings, investments and transfers between accounts).</p><label for="b-cycle">Budget month starts on<select id="b-cycle">${Array.from({ length: 28 }, (_, i) => i + 1).map(d => `<option value="${d}" ${d === cycleDay() ? 'selected' : ''}>${d === 1 ? '1st (calendar month)' : 'the ' + d + (d === 2 || d === 22 ? 'nd' : d === 3 || d === 23 ? 'rd' : d === 21 ? 'st' : 'th')}</option>`).join('')}</select></label><p class="note">Handy if you're paid mid-month: with the 18th, each budget month runs from the 18th to the 17th.</p><button class="btn pri" data-act="budget-save">Save</button></div>`); break;
    case 'inv-range': invRange = el.dataset.v; render(); break;
    case 'asset-new': assetForm(el.dataset.acc || (invAccs()[0] || {}).id, null); break;
    case 'asset-edit': { const a = acc(el.dataset.acc); const x = a && (a.assets || []).find(y => y.id === id); if (x) assetForm(a.id, x); break; }
    case 'asset-save': assetSave(el.dataset.acc, id); break;
    case 'asset-del': confirmBox('Delete this asset?', 'Delete').then(ok => { if (!ok) return; const a = acc(el.dataset.acc); a.assets = a.assets.filter(y => y.id !== id); closeSheet(); commit(); toast('Asset deleted.'); }); break;
    case 'catbudget-edit': catBudgetForm(); break;
    case 'cb-addrow': { const w = document.createElement('div'); w.innerHTML = NEW_CB_ROW(); const row = w.firstElementChild; $('#cb-new-list').appendChild(row); row.querySelectorAll('[data-amt]').forEach(bindAmt); row.querySelector('input').focus(); break; }
    case 'catbudget-save': { const cb = {}; document.querySelectorAll('[data-cb]').forEach(e => { const v = parseAmt(e.value); if (v > 0) cb[e.dataset.cb] = v; });
      let added = 0; document.querySelectorAll('.cb-new').forEach(r => { const name = r.querySelector('[data-cbn-name]').value.trim(), v = parseAmt(r.querySelector('[data-cbn-amt]').value); if (!name) return;
        let c = S.categories.find(x => x.kind === 'expense' && norm(x.name) === norm(name)); if (!c) { c = { id: uid(), name, kind: 'expense', kw: [norm(name)] }; S.categories.push(c); added++; } if (v > 0) cb[c.id] = v; });
      S.catBudget = cb; closeSheet(); commit(); toast(added ? `${added} new categor${added > 1 ? 'ies' : 'y'} added. Jars updated.` : 'Category jars updated.'); break; }
    case 'budget-save': S.budget = parseAmt($('#b-amt').value); { const cd = +($('#b-cycle') || {}).value || 1; if (cd !== cycleDay()) { S.cycleDay = cd; curMonth = periodOf(today()); } } closeSheet(); commit(); toast('Budget saved. Jars and daily allowance updated.'); break;
    case 'acc-edit': accForm(acc(id)); break;
    case 'acc-new': accForm(null); break;
    case 'acc-save': accSave(id); break;
    case 'acc-del': if (S.transactions.some(t => t.accountId === id || t.toId === id)) { $('#a-err').textContent = 'This account has transactions, so it can\'t be deleted.'; break; }
      confirmBox('Delete this account?', 'Delete').then(ok => { if (!ok) return; S.accounts = S.accounts.filter(x => x.id !== id); closeSheet(); commit(); }); break;
    case 'rate-edit': openSheet('USD rate', `<div class="form"><label for="r-val">1 USD = Rp<input id="r-val" inputmode="numeric" data-amt value="${nf.format(S.rate.usdIdr)}"></label><div class="btnrow"><button class="btn" data-act="rate-auto">Fetch automatically</button><button class="btn pri" style="flex:1" data-act="rate-save">Save manually</button></div></div>`); break;
    case 'rate-save': S.rate = { usdIdr: parseAmt($('#r-val').value) || S.rate.usdIdr, date: new Date().toISOString(), auto: false }; closeSheet(); commit(); break;
    case 'rate-auto': S.rate.auto = true; S.rate.date = null; closeSheet(); fetchRate(true); break;
    /* kotak masuk */
    case 'ib-type': if (it) { it.ui.type = el.dataset.v; delete it.ui.check; if (it.ui.type !== 'transfer') it.ui.catId = suggestCats(it.p.merchant, it.title + ' ' + it.body, it.ui.type)[0]; save(); render(); } break;
    case 'ib-cat': if (it) { it.ui.catId = el.dataset.v; save(); render(); } break;
    case 'ib-to': if (it) { it.ui.toId = el.dataset.v; delete it.ui.check; save(); render(); } break;
    case 'ib-save': if (it && itemReady(it)) { const t = saveInboxItem(it); commit(); toast(saveToast(t, daily().mood)); } break;
    case 'ib-skip': if (it) { S.inbox = S.inbox.filter(x => x.id !== id); commit(); toast('Dismissed.'); } break;
    case 'ib-edit': if (it) { const at = new Date(it.at); D = { type: it.ui.type || 'expense', amount: it.p.amount || 0, date: dstr(at), time: tstr(at), accountId: it.accountId || (live()[0] || {}).id, toId: it.ui.toId, ...(it.ui.type === 'transfer' && it.p.direction === 'in' ? { accountId: it.ui.toId, toId: it.accountId } : {}), categoryId: it.ui.catId, merchant: it.p.merchant || '', note: '', source: 'notif', fromInbox: it.id, rawKey: it.app + '|' + it.title + '|' + it.body + '|' + dstr(at) }; renderTxForm(); } break;
    case 'inbox-dismiss-dups': { markDups(); const n = S.inbox.filter(x => x.status === 'pending' && x._dupOf).length; S.inbox = S.inbox.filter(x => !(x.status === 'pending' && x._dupOf)); commit(); toast(`${n} duplicate${n > 1 ? 's' : ''} dismissed.`); break; }
    case 'inbox-save-all': { markDups(); const ready = S.inbox.filter(x => x.status === 'pending' && !x.pairId && !x._dupOf && !x.ui.check && itemReady(x)); ready.forEach(saveInboxItem); commit(); toast(`${ready.length} transactions recorded at once.`); break; }
    case 'unpair': if (it) { const mate = S.inbox.find(x => x.id === it.pairId); delete it.pairId; if (mate) delete mate.pairId; save(); render(); } break;
    case 'pair-save': if (it) { const mate = S.inbox.find(x => x.id === it.pairId); const at = new Date(it.at);
      const t = { id: uid(), date: dstr(at), time: tstr(at), type: 'transfer', amount: it.p.amount, accountId: it.accountId, toId: mate.accountId, note: '', source: 'notif', rawKey: it.app + '|' + it.title + '|' + it.body + '|' + dstr(at) };
      S.transactions.push(t); S.inbox = S.inbox.filter(x => x.id !== it.id && x.id !== mate.id); commit(); toast(saveToast(t)); } break;
    case 'unskip': if (it) { it.status = 'pending'; it.p.skip = false; it.ui = { type: it.p.direction === 'in' ? 'income' : 'expense' }; it.ui.catId = suggestCats(it.p.merchant, it.title + ' ' + it.body, it.ui.type)[0]; save(); render(); } break;
    case 'paste-notif': openSheet('Paste a notification', `<div class="form"><label for="pn-app">From app<select id="pn-app">${live().map(x => `<option>${esc(x.name)}</option>`).join('')}</select></label><label for="pn-text">Notification text<textarea id="pn-text" placeholder="e.g. Pembayaran Rp24.000 ke Kopi Kenangan berhasil"></textarea></label><p class="note">For testing, or when Shortcuts is acting up. The text is read exactly like an automatic notification.</p><button class="btn pri" data-act="paste-go">Add to inbox</button></div>`); break;
    case 'paste-go': { const txt = $('#pn-text').value.trim(); if (!txt) break; const r = ingest([{ app: $('#pn-app').value, time: '', title: '', body: txt }]); closeSheet(); location.hash = '#kotak'; render(); toast(r.added ? 'Added to inbox.' : 'That doesn\'t look like a transaction, so it went to "Auto-dismissed".'); break; }
    /* pengaturan */
    case 'save-name': S.name = $('#set-name').value.trim() || S.name; commit(); toast('Noted, ' + S.name + '.'); break;
    case 'backup': doBackup(); break;
    case 'restore': $('#importFile').click(); break;
    case 'sync-notif': $('#syncFile').click(); break;
    case 'csv': doCsv(); break;
    case 'cat-new': catForm(null); break;
    case 'cat-edit': catForm(cat(id)); break;
    case 'cat-save': { const name = $('#c-name').value.trim(); if (!name) break; if (id) cat(id).name = name; else S.categories.push({ id: uid(), name, kind: $('#c-kind').value, kw: [] }); closeSheet(); commit(); break; }
    case 'cat-del': if (S.transactions.some(t => t.categoryId === id)) { toast('This category is in use. Rename it instead.'); break; } S.categories = S.categories.filter(c => c.id !== id); closeSheet(); commit(); break;
    case 'cuki-preview': openSheet('Cuki\'s moods', `<div class="hero" style="flex-direction:row;justify-content:space-around;align-items:flex-end">${cuki('aman', 84)}${cuki('hampir', 84)}${cuki('boncos', 84)}</div><p class="note" style="margin-top:12px">Calm (&lt; 80% of allowance) · Cautious (80–100%) · Over (&gt; 100%)</p>`); break;
    case 'reset': confirmBox('Delete ALL data on this phone? This cannot be undone. Back up first if unsure.', 'Delete all').then(ok => { if (!ok) return; S = freshState(); commit(); }); break;
  }
});
function catForm(c) { openSheet(c ? 'Edit category' : 'New category', `<div class="form"><label for="c-name">Name<input id="c-name" maxlength="28" value="${esc(c ? c.name : '')}"></label>${c ? '' : `<label for="c-kind">Type<select id="c-kind"><option value="expense">Expense</option><option value="income">Income</option></select></label>`}<div class="btnrow">${c ? `<button class="btn danger" data-act="cat-del" data-id="${c.id}">Delete</button>` : ''}<button class="btn pri" style="flex:1" data-act="cat-save" data-id="${c ? c.id : ''}">Save</button></div></div>`); }

/* ---------- backup ---------- */
async function shareOrDownload(name, text, type) {
  const blob = new Blob([text], { type });
  try { const f = new File([blob], name, { type }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return true; } }
  catch (e) { if (e && e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true;
}
async function doBackup() { const ok = await shareOrDownload('penny-backup-' + today() + '.json', JSON.stringify(Object.assign({}, S, { exportedAt: new Date().toISOString(), app: 'Penny' })), 'application/json');
  if (ok) { S.lastBackup = new Date().toISOString(); commit(); toast('Backup saved.'); } }
function doCsv() { const rows = [['Date', 'Time', 'Type', 'Amount', 'Account', 'To account', 'Category', 'Merchant', 'Note']];
  sortTx(S.transactions).reverse().forEach(t => rows.push([t.date, t.time || '', { expense: 'Expense', income: 'Income', transfer: 'Transfer' }[t.type], t.amount, (acc(t.accountId) || {}).name || '', (acc(t.toId) || {}).name || '', (cat(t.categoryId) || {}).name || '', t.merchant || '', t.note || '']));
  shareOrDownload('penny-transactions-' + today() + '.csv', '﻿' + rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',')).join('\n'), 'text/csv'); }
$('#syncFile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { importInboxText(String(r.result || '')); location.hash = '#kotak'; render(); }; r.onerror = () => toast('Could not read that file.'); r.readAsText(f); e.target.value = ''; });
$('#importFile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { let d; try { d = JSON.parse(r.result); } catch (x) { toast('This file is not a Penny backup.'); return; }
  if (!d || !d.accounts || !d.transactions) { toast('This file is not a Penny backup.'); return; }
  confirmBox(`Restore this backup (${d.transactions.length} transactions)? Your current data will be replaced.`, 'Restore').then(ok => { if (!ok) return; delete d.exportedAt; delete d.app; S = Object.assign(freshState(), d); S.setupDone = true; commit(); toast('Backup restored.'); }); }; r.readAsText(f); e.target.value = ''; });

/* ---------- kurs ---------- */
function fetchRate(force) {
  if (!S.rate.auto) return;
  if (!force && S.rate.date && Date.now() - new Date(S.rate.date) < 12 * 3600e3) return;
  fetch('https://open.er-api.com/v6/latest/USD').then(r => r.json()).then(j => { const v = j && j.rates && j.rates.IDR; if (v) { S.rate = { usdIdr: Math.round(v), date: new Date().toISOString(), auto: true }; save(); if (view() === 'aset' || view() === 'beranda') render(); if (force) toast('Rate updated: ' + rp(v)); } })
    .catch(() => { if (force) toast('Could not fetch the rate. Enter it manually for now.'); });
}

/* ---------- mulai ---------- */
window.addEventListener('hashchange', e => { selCard = null; try { const o = new URL(e.oldURL).hash.replace('#', ''); if (VIEWS.includes(o)) prevView = o; } catch (x) {} if (importFromHash()) { render(); return; } closeSheet(); render(); window.scrollTo(0, 0); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshFromStorage(); });
window.addEventListener('pageshow', e => { if (e.persisted) refreshFromStorage(); });
window.addEventListener('storage', e => { if (e.key === KEY) refreshFromStorage(); });
S = load();
curMonth = periodOf(today());
migrateAssets();
migrateLang();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
reparseInbox();
importFromHash();
render();
fetchRate(false);
/* roundapp: kelas body + geser dari tepi kiri untuk kembali ke lobi */
if (EMBED) {
  document.body.classList.add('embed');
  let sx = null, sy = 0;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = (t.clientX < 24 && ROOT_VIEWS.includes(S.setupDone ? view() : 'onboarding') && !$('#sheet').classList.contains('on')) ? t.clientX : null; sy = t.clientY; }, { passive: true });
  document.addEventListener('touchend', e => { if (sx === null) return; const t = e.changedTouches[0]; if (t.clientX - sx > 70 && Math.abs(t.clientY - sy) < 60) toRoundapp(); sx = null; }, { passive: true });
}
window.Arus = { get state() { return S; }, ingest, daily, wealth, accountValue, render };
})();

