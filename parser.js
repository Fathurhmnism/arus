/* Arus — pengurai teks notifikasi bank & e-wallet.
   Shortcuts hanya menyimpan teks mentah; semua logika membaca nominal,
   arah (keluar/masuk), dan merchant ada di sini supaya mudah diperbaiki
   tanpa mengubah Shortcuts di iPhone. */
var ArusParser = (function () {
  'use strict';

  var EWALLETS = ['gopay', 'ovo', 'shopeepay', 'dana'];
  var IGNORE_APPS = ['binance'];

  var NON_TX = ['otp', 'kode verifikasi', 'kode otp', 'jangan berikan', 'jangan bagikan', 'promo', 'voucher', 'diskon',
    'dapatkan', 'hingga', 's.d.', 'sampai dengan', 'kuota terbatas', 'buruan', 'yuk ', 'ayo ', 'gratis ongkir', 'login baru',
    'perangkat baru', 'ganti pin', 'pengingat', 'jatuh tempo', 'tagihan kamu akan'];
  var IN_STRONG = ['diterima', 'menerima', 'dana masuk', 'uang masuk', 'transfer masuk', 'saldo masuk', 'cashback',
    'refund', 'pengembalian dana', 'dikembalikan', 'kredit ', 'incoming', 'received', 'telah masuk', 'berhasil masuk'];
  var TOPUP = ['top up', 'topup', 'top-up', 'isi saldo', 'isi ulang saldo'];
  var OUT = ['pembayaran', 'bayar', 'dibayar', 'membayar', 'transfer ke', 'transfer keluar', 'kirim', 'dikirim', 'mengirim',
    'tarik tunai', 'penarikan', 'debit', 'pembelian', 'membeli', 'belanja', 'keluar', 'qris', 'payment', 'paid', 'sent',
    'transaksi berhasil', 'transaksi sukses', 'berhasil transfer', 'melakukan transfer', 'melakukan pembayaran',
    'transfer dari rekening', 'transferred to', 'you paid', 'you sent', 'transfer real', 'realtime transfer', 'transfer senilai', 'transfer sebesar', 'kamu transfer', 'anda transfer'];

  /* Saringan. Urutannya: transaksi gagal/menunggu -> promo/info -> nominal -> arah.
     Yang bernominal tetapi arahnya tidak terbaca tetap masuk Inbox untuk dicek, tidak dibuang diam-diam. */
  var FAILED = /\b(gagal|failed|ditolak|declined|dibatalkan|cancell?ed|kedaluwarsa|kadaluarsa|expired|tidak berhasil|belum berhasil|insufficient|tidak (?:men)?cukup|unsuccessful)\b/;
  var REFUND = /\b(refund|refunded|dikembalikan|pengembalian)\b/;
  var WAITING = /menunggu pembayaran|waiting for payment|selesaikan pembayaran|segera bayar|bayar sebelum|pay before|tagihan (?:kamu|anda) (?:akan|sudah terbit)/;
  var PROMO = /flash ?(?:deal|sale)|\bmulai (?:dari )?rp|\bpromo\b|\bvoucher\b|\bdiskon\b|\bdiscount\b|berhadiah|menangkan|\breward\b|\bbonus\b|\bekstra\b|\bcashback (?:s\.?d\.?|hingga|setara|\d+ ?%)|\bnikmati\b|\bdapatkan\b|\braih\b|\bcobain\b|\bcek sekarang\b|\byuk+\b|\bburuan\b|\bajak (?:teman|lebih)|\bpesan lewat\b|dengan pesan\b|\bliburan\b|click to buy|\bup to\b|\bs\.d\.|\bhingga\b/;
  /* Kalimat yang hanya dipakai bank untuk transaksi yang sudah terjadi. */
  var DONE = /\b(berhasil|sukses|successful(?:ly)?|completed|diterima|menerima|received|refunded|dikembalikan)\b|masuk ke rekening|kamu (?:baru|telah|bayar|transfer|kirim|menerima)|anda (?:telah|menerima)|you(?:'ve| have) (?:made|paid|sent|received)|you (?:paid|sent|received)/;
  /* Kode bank di nomor referensi BI-FAST/online: asal uang. */
  var BIC = { BRINIDJA: 'BRI', BMRIIDJA: 'Mandiri', CENAIDJA: 'BCA', JAGBIDJA: 'Jago' };

  function lower(s) { return String(s || '').toLowerCase(); }
  function has(t, list) { for (var i = 0; i < list.length; i++) if (t.indexOf(list[i]) >= 0) return list[i]; return null; }

  /* "25.000" | "25.000,00" | "25,000.00" | "25000" -> 25000 */
  function parseNumber(str) {
    var s = String(str).replace(/\s/g, '').replace(/[.,]+$/, '');
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) return parseFloat(s.replace(/\./g, '').replace(',', '.'));
    if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) return parseFloat(s.replace(/,/g, ''));
    if (/^\d+,\d{1,2}$/.test(s)) return parseFloat(s.replace(',', '.'));
    if (/^\d+\.\d{1,2}$/.test(s)) return parseFloat(s);
    if (/^\d+$/.test(s)) return parseFloat(s);
    return NaN;
  }

  function findAmount(text) {
    var re = /(rp|idr)\s*\.?\s*(\d[\d.,]*)/gi, m, best = null;
    while ((m = re.exec(text))) {
      var before = lower(text.slice(Math.max(0, m.index - 22), m.index));
      var n = parseNumber(m[2]);
      if (isNaN(n) || n <= 0) continue;
      /* "Saldo Rp..." = sisa saldo, tetapi "transfer saldo senilai Rp..." = nominal transaksi. */
      if (/saldo|sisa|balance|limit|min\.|minimal|maks/.test(before) && !/saldo (?:senilai|sebesar|sejumlah) $/.test(before)) continue;
      var unit = /^\s*(ribu|rb|juta|jt)\b/i.exec(text.slice(m.index + m[0].length));
      if (unit) n *= /^r/i.test(unit[1]) ? 1e3 : 1e6;
      best = Math.round(n);
      break;
    }
    return best;
  }

  function titleCase(s) {
    return s.replace(/\s+/g, ' ').trim().split(' ').map(function (w) {
      if (w.length <= 3 && w === w.toUpperCase()) return w;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }).join(' ');
  }

  var STOP = '(?:\\s+(?:berhasil|sebesar|senilai|telah|sudah|sukses|pada|tanggal|tgl|via|dengan|menggunakan|pakai|rp|idr|sejumlah|ref|no\\.?)\\b|[.,!;:()\\n]|$)';
  var RE_TO = new RegExp('(?:\\bke|\\bdi|\\bkepada|\\buntuk|\\bat|\\bto|\\bmerchant)\\s*:?\\s+([A-Za-z0-9&\'*\\-/ ]{2,40}?)' + STOP, 'i');
  var RE_FROM = new RegExp('(?:\\bdari|\\bfrom|\\boleh)\\s*:?\\s+([A-Za-z0-9&\'*\\-/ ]{2,40}?)' + STOP, 'i');

  function cleanMerchant(s) {
    if (!s) return null;
    s = s.replace(/\*+/g, ' ').replace(/\b(pt|cv|tbk)\b\.?/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!s || /^\d+$/.test(s) || /^(rekening|akun|kamu|anda|rp|idr)$/i.test(s)) return null;
    return titleCase(s);
  }

  function findMerchant(text, direction) {
    var m = direction === 'in' ? (RE_FROM.exec(text) || RE_TO.exec(text)) : RE_TO.exec(text);
    return m ? cleanMerchant(m[1]) : null;
  }

  /* "KET.:KODE123_0001_Kantor Contoh_2" -> "Kantor Contoh" */
  function ketMerchant(text) {
    var m = /\bket\.?\s*:\s*([^\n]{2,80})/i.exec(text); if (!m) return null;
    var w = m[1].split(/[_|]/).filter(function (x) { return /[A-Za-z]{3}/.test(x) && !/\d{4}/.test(x); });
    return w.length ? cleanMerchant(w.join(' ')) : null;
  }
  /* Akun asal/tujuan yang disebut notifikasi. sure=false: hanya tahu banknya, belum tentu rekening sendiri. */
  function counterpart(app, text, direction) {
    if (direction !== 'in') return null;
    var m = /top ?-?up (?:via|dari|from|melalui) (bri|brimo|mandiri|livin|bca|mybca|jago|seabank)\b/i.exec(text);
    if (m) return { name: appAlias(m[1]), sure: true };
    m = /\d{8}([A-Z]{8})\d/.exec(text);
    if (m && BIC[m[1]] && BIC[m[1]] !== app) return { name: BIC[m[1]], sure: false };
    return null;
  }

  /* entry: {app, title, body, time} -> hasil analisis */
  function parse(entry) {
    var app = lower(entry.app).trim();
    var text = [entry.title, entry.body].filter(Boolean).join('. ');
    var t = lower(text);
    var res = { amount: null, direction: null, merchant: null, kind: null, skip: false, reason: null, confidence: 0 };

    if (has(app, IGNORE_APPS)) { res.skip = true; res.reason = 'Notifikasi investasi (nilai diperbarui manual)'; return res; }
    res.amount = findAmount(text);
    var nonTx = has(t, NON_TX), done = DONE.test(t), promo = PROMO.exec(t);
    function skip(why) { res.skip = true; res.reason = why; return res; }
    if (FAILED.test(t) && !REFUND.test(t)) return skip('Transaksi gagal');
    if (WAITING.test(t)) return skip('Belum dibayar');
    if (!res.amount) return skip(nonTx ? 'Bukan transaksi (' + nonTx.trim() + ')' : 'Tidak ada nominal');
    if (!done && (nonTx || promo)) return skip('Sepertinya promo/info (' + (nonTx || promo[0]).trim() + ')');

    var isWallet = has(app, EWALLETS);
    var topup = has(t, TOPUP);
    if (has(t, IN_STRONG) || /\bdana (?:rp|idr)[\s\d.,]+ masuk\b|masuk ke rekening/.test(t)) res.direction = 'in';
    else if (/transfer dari .{1,40}(?:rekening )?tujuan/.test(t)) res.direction = 'out';
    else if (topup) { res.direction = isWallet && !/top ?up ke|isi saldo ke/.test(t) ? 'in' : 'out'; res.kind = 'topup'; }
    else if (has(t, OUT)) res.direction = 'out';
    if (/transfer/.test(t)) res.kind = res.kind || 'transfer';

    var cp = counterpart(entry.app, text, res.direction);
    if (cp) { res.from = cp.name; res.fromSure = cp.sure; res.kind = res.kind || 'transfer'; }
    var brand = /\bpembelian online (brizzi)\b|\bpembayaran (shopeepay|shopee|gopay|dana|ovo) kamu\b/i.exec(text);
    res.merchant = ketMerchant(text) || (brand && titleCase(brand[1] || brand[2])) || findMerchant(text, res.direction);
    if (/^rekening\b/i.test(res.merchant || '')) res.merchant = null;
    if (/^shopeepay$/i.test(res.merchant || '')) res.merchant = 'ShopeePay';
    res.confidence = (res.amount ? 0.4 : 0) + (res.direction ? 0.4 : 0) + (res.merchant ? 0.2 : 0);
    return res;
  }

  /* Format file kotak masuk dari Shortcuts:
     @@ARUS
     app: BCA
     time: 2026-11-20 08:12
     title: ...
     body: ... (boleh beberapa baris) */
  /* Nama aplikasi dari Shortcuts (variabel App) -> nama akun di Penny. */
  var APP_ALIAS = [[/brimo|\bbri\b/i, 'BRI'], [/livin|mandiri/i, 'Mandiri'], [/mybca|bca/i, 'BCA'], [/jago/i, 'Jago'], [/seabank/i, 'SeaBank'],
    [/gopay|gojek/i, 'GoPay'], [/\bovo\b/i, 'OVO'], [/shopee/i, 'ShopeePay'], [/\bdana\b/i, 'DANA']];
  function appAlias(name) { for (var i = 0; i < APP_ALIAS.length; i++) if (APP_ALIAS[i][0].test(name)) return APP_ALIAS[i][1]; return name; }

  function parseInboxText(raw) {
    var out = [];
    String(raw || '').replace(/\r/g, '').split('@@ARUS').forEach(function (block) {
      if (!block.trim()) return;
      var e = { app: '', time: '', title: '', subtitle: '', body: '' }, cur = null;
      block.split('\n').forEach(function (line) {
        var m = /^(app|time|title|subtitle|body|message)\s*:\s?(.*)$/i.exec(line);
        if (m) { cur = m[1].toLowerCase(); if (cur === 'message') cur = 'body'; e[cur] = m[2]; }
        else if (cur === 'body' || cur === 'title' || cur === 'subtitle') e[cur] += (e[cur] ? '\n' : '') + line;
      });
      e.title = [e.title.trim(), e.subtitle.trim()].filter(Boolean).join(' · '); delete e.subtitle; e.body = e.body.trim(); e.app = appAlias(e.app.trim()); e.time = e.time.trim();
      if (!e.body && !e.title) return;
      if (!/\d{1,2}[:.]\d{2}/.test(e.time)) {
        var dt = /(\d{1,2}\s+[A-Za-z]{3,9}\.?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})[ ,]*(?:pukul|jam|at)?\s*(\d{1,2}[:.]\d{2})/i.exec(e.title + ' ' + e.body);
        if (dt) e.time = dt[1] + ' ' + dt[2];
        else { e.noTime = true; if (e.time) e.time += ' 12:00'; } /* iOS hanya memberi tanggal: jangan pakai jam Sync, supaya notifikasi yang sama selalu dikenali */
      }
      out.push(e);
    });
    return out;
  }

  /* "2026-11-20 08:12" | ISO | "20 Nov 2026 08.12" -> Date */
  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, may: 4, jun: 5, jul: 6, agu: 7, agt: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11 };
  function hm(str) {
    var m = /(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*(am|pm|AM|PM)?/.exec(str);
    if (!m) return [0, 0];
    var h = +m[1], ap = (m[3] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
    return [h, +m[2]];
  }
  /* "2026-11-23 15:25" | ISO | "23 Nov 2026 at 15.25" | "Nov 23, 2026 at 3:25 PM" | "23/11/26, 15.25" -> Date */
  function parseTime(s) {
    if (!s) return new Date();
    s = String(s).trim();
    var m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2})[:.](\d{2})/.exec(s);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    var rest, t;
    m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/.exec(s);
    if (m && MONTHS[m[2].toLowerCase()] !== undefined) { rest = s.slice(m.index + m[0].length); t = hm(rest); return new Date(+m[3], MONTHS[m[2].toLowerCase()], +m[1], t[0], t[1]); }
    m = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
    if (m && MONTHS[m[1].toLowerCase()] !== undefined) { rest = s.slice(m.index + m[0].length); t = hm(rest); return new Date(+m[3], MONTHS[m[1].toLowerCase()], +m[2], t[0], t[1]); }
    m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s);
    if (m) { var y = +m[3]; if (y < 100) y += 2000; rest = s.slice(m.index + m[0].length); t = hm(rest); return new Date(y, +m[2] - 1, +m[1], t[0], t[1]); }
    var d = new Date(s);
    return isNaN(d) ? new Date() : d;
  }

  return { PV: 2, parse: parse, parseNumber: parseNumber, parseInboxText: parseInboxText, parseTime: parseTime };
})();
if (typeof module !== 'undefined') module.exports = ArusParser;
