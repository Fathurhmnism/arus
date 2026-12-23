const P=require('../parser.js');
const cases=[
 ['GoPay','Pembayaran berhasil','Kamu bayar Rp24.000 ke Kopi Kenangan pakai GoPay.',24000,'out','Kopi Kenangan'],
 ['BCA','Transaksi Debit','Transfer ke ANDI SAPUTRA sebesar IDR 150,000.00 berhasil. Saldo IDR 2,350,000.00',150000,'out','Andi Saputra'],
 ['Mandiri','Livin','Dana masuk Rp1.000.000 dari PT CONTOH JAYA',1000000,'in','Contoh Jaya'],
 ['OVO','OVO','Top Up Rp100.000 berhasil. Saldo OVO Cash kamu Rp134.500',100000,'in',null],
 ['BCA','m-BCA','Top up GoPay Rp100.000 berhasil',100000,'out',null],
 ['ShopeePay','ShopeePay','Pembayaran Rp105.000 di Shopee berhasil',105000,'out','Shopee'],
 ['DANA','DANA','Kamu menerima Rp50.000 dari BUDI',50000,'in','Budi'],
 ['BRI','BRImo','Kode OTP kamu 123456. Jangan berikan ke siapa pun',null,null,null],
 ['GoPay','Promo','Diskon hingga Rp20.000 buat GoFood, yuk!',null,null,null],
 ['Binance','Binance','Deposit 50 USDT berhasil',null,null,null],
 ['Jago','Jago','Pembayaran QRIS Rp35.000 ke INDOMARET berhasil',35000,'out','Indomaret'],
];
let ok=0;
for(const [app,title,body,amt,dir,mer] of cases){const r=P.parse({app,title,body});
 const pass=(amt===null? r.skip : (r.amount===amt&&r.direction===dir&&(mer===null||r.merchant===mer)));
 console.log(pass?'OK ':'FAIL',app,'|',body,'=>',JSON.stringify(r)); if(pass)ok++;}
console.log(ok+'/'+cases.length);
const inbox=P.parseInboxText('@@ARUS\napp: GoPay\ntime: 2026-11-20 08:12\ntitle: Pembayaran berhasil\nbody: Kamu bayar Rp24.000\nke Kopi Kenangan\n@@ARUS\napp: BCA\ntime: 2026-11-20 09:00\ntitle: x\nbody: y');
console.log(JSON.stringify(inbox), P.parseTime('2026-11-20 08:12').toString());
// Format notifikasi SeaBank (angka & tanggal contoh)
const real = P.parseInboxText(`@@ARUS
app: SeaBank
time: 
title:
subtitle: 
body: 
@@ARUS
app: SeaBank
time: 1 Jan 2026
title:Realtime Transfer
subtitle: 
body: Kamu baru melakukan transfer real-time senilai Rp25.000 pada 1 Jan 2026 15:40. Jika kamu tidak melakukan ini, segera hubungi 1500130.
`);
const r = P.parse(real[0]);
const okReal = real.length === 1 && r.amount === 25000 && r.direction === 'out' && !r.skip && P.parseTime(real[0].time).getHours() === 15 && P.parseTime(real[0].time).getMinutes() === 40;
console.log(okReal ? 'OK  SeaBank' : 'FAIL SeaBank', JSON.stringify(real), JSON.stringify(r));
// Saringan 2.8.0 (kalimat asli bank, angka & rekening karangan)
const saring = [
 ['SeaBank','Transfer Masuk','Kamu menerima transfer saldo senilai Rp1.250.000 ke rekening 0000. Ref. number 20260101JAGBIDJA010O0000000001.',1250000,'in',{from:'Jago'}],
 ['GoPay','Transaction failed','Failed to pay Rp12.000 to Apple using GoPay due to insufficient balance. Tap here to top up.',null],
 ['GoPay','Top up successful','Rp300.000 top up via BRI completed..',300000,'in',{from:'BRI',fromSure:true}],
 ['BRI','BRImo','Sobat BRI! Dana Rp2.000.000 masuk ke rekening 000000000000000 pada 01/01/2026 15:45:04 KET.:ABCPRO26000000000_0001_Kantor Contoh_2',2000000,'in',{merchant:'Kantor Contoh'}],
 ['BRI','BRImo','01/01/2026 12:52:19 -  Transfer dari XXXXXXXXXXX0000 dengan nomor rekening tujuan XXXXXXXXXXX0001 sebesar Rp18.000,00 BERHASIL. Info lebih lanjut hubungi Call Center BRI 1500017',18000,'out',{}],
 ['BRI','BRImo','01/01/2026 16:57:00 - Transaksi Pembelian Online Brizzi 0000 0000 0000 0000 sebesar Rp20.000,00 BERHASIL. Info lebih lanjut hubungi Call Center BRI 1500017',20000,'out',{merchant:'Brizzi'}],
 ['SeaBank','SeaBank Bayar Instan Berhasil','SeaBank Bayar Instan: Pembayaran ShopeePay kamu sebesar Rp 10.000 pada 1 Jan 2026 21:05 WIB berhasil. Segera hubungi 1500130 jika merasa tidak melakukan hal ini.',10000,'out',{merchant:'ShopeePay'}],
 ['Mandiri','Liburan Akhir Tahun ke Blok M Aja!',"Flash deals mulai Rp2.800 setiap weekend di Kawasan Kuliner Pagi Malam Blok M dengan pesan Livin' Food",null],
 ['Mandiri','Livin Ingin Mendengar','Isi survei dan dapatkan reward saldo e-wallet Rp50 ribu',null],
 ['Mandiri','Buat yang Mau Liburan Hemat','Diskon Rp50 ribu untuk beli tiket atraksi dan taman hiburan',null],
 ['SeaBank','Bonus Hingga 400RB Menanti','Ajak teman buka rekening SeaBank dan raih bonus hingga 400RB.',null],
 ['Jago','Payment successful',"You've made a payment of Rp55.000 to warung contoh",55000,'out',{merchant:'Warung Contoh'}],
 ['Jago','Money received',"You've received Rp75.000 from BUDI",75000,'in',{merchant:'Budi'}],
 ['GoPay','Refund','Pesanan dibatalkan. Refund Rp15.000 berhasil dikembalikan ke GoPay',15000,'in',{}],
 ['BCA','m-BCA','Transaksi Rp40.000',40000,null,{}],
];
let bad = 0;
for (const [app,title,body,amt,dir,ex] of saring) { const q = P.parse({app,title,body});
 const pass = amt === null ? q.skip : !q.skip && q.amount === amt && q.direction === dir && Object.keys(ex).every(k => q[k] === ex[k]);
 if (!pass) bad++; console.log(pass ? 'OK ' : 'FAIL', app, '|', title, pass ? (q.reason || '') : JSON.stringify(q)); }
const nt = () => P.parseInboxText('@@ARUS\napp: GoPay\ntime: 1 Jan 2026\ntitle:Top up successful\nsubtitle:\nbody: Rp300.000 top up via BRI completed..')[0];
if (!(nt().noTime && P.parseTime(nt().time).getHours() === 12)) { bad++; console.log('FAIL tanpa jam'); }
if (bad || !okReal || ok !== cases.length) process.exit(1);
