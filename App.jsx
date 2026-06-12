import storage from "./storage.js";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  LineChart, Line, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import {
  Wallet, TrendingUp, TrendingDown, Plus, Trash2, X, LayoutDashboard,
  ArrowLeftRight, Target, FileBarChart, ChevronLeft, ChevronRight, Landmark, Download, Upload,
} from "lucide-react";

/* ---------- Konfigurasi ---------- */
const KATEGORI = {
  pengeluaran: [
    { id: "makan", label: "Makan & Minum", color: "#E8743B" },
    { id: "transport", label: "Transportasi", color: "#4A90D9" },
    { id: "tagihan", label: "Tagihan", color: "#7B61FF" },
    { id: "belanja", label: "Belanja", color: "#E0457B" },
    { id: "hiburan", label: "Hiburan", color: "#19A974" },
    { id: "kesehatan", label: "Kesehatan", color: "#00A3A3" },
    { id: "cicilan", label: "Cicilan", color: "#C0392B" },
    { id: "lainnya", label: "Lainnya", color: "#8A8A8A" },
  ],
  pemasukan: [
    { id: "gaji", label: "Gaji", color: "#19A974" },
    { id: "bonus", label: "Bonus", color: "#C99700" },
    { id: "usaha", label: "Usaha", color: "#4A90D9" },
    { id: "lain_masuk", label: "Lainnya", color: "#8A8A8A" },
  ],
};
const semuaKategori = [...KATEGORI.pengeluaran, ...KATEGORI.pemasukan];
const katInfo = (id) => semuaKategori.find((k) => k.id === id) || { label: id, color: "#8A8A8A" };

const STORAGE_KEY = "keuangan:data:v2";
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/* ---------- Util ---------- */
const rupiah = (n) => (n < 0 ? "−" : "") + "Rp " + Math.abs(Math.round(n || 0)).toLocaleString("id-ID");
const rupiahPendek = (n) => {
  const a = Math.abs(n), s = n < 0 ? "−" : "";
  if (a >= 1e9) return s + "Rp " + (a / 1e9).toFixed(1).replace(".0", "") + "M";
  if (a >= 1e6) return s + "Rp " + (a / 1e6).toFixed(1).replace(".0", "") + "jt";
  if (a >= 1e3) return s + "Rp " + Math.round(a / 1e3) + "rb";
  return s + "Rp " + a;
};
const todayStr = () => new Date().toISOString().slice(0, 10);
const fmtTanggal = (s) => new Date(s + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- Data awal ---------- */
function dataAwal() {
  return {
    kantong: [
      { id: "gopay", nama: "GoPay", grup: null, saldoAwal: 53058 },
      { id: "jago_utama", nama: "Kantong Utama", grup: "Bank Jago", saldoAwal: 40388 },
      { id: "jago_cicilan", nama: "Cicilan Motor", grup: "Bank Jago", saldoAwal: 1118 },
      { id: "jago_baterai", nama: "Sewa Baterai", grup: "Bank Jago", saldoAwal: 50024 },
      { id: "bri", nama: "Bank BRI", grup: null, saldoAwal: 0 },
      { id: "ovo", nama: "OVO", grup: null, saldoAwal: 0 },
    ],
    transaksi: [],
    anggaran: {},
    target: { nama: "", targetJumlah: 0, terkumpul: 0 },
  };
}

/* ---------- Perhitungan saldo ---------- */
function saldoKantong(data, id) {
  const k = data.kantong.find((x) => x.id === id);
  let s = k ? k.saldoAwal : 0;
  for (const t of data.transaksi) {
    if (t.tipe === "pemasukan" && t.kantongId === id) s += t.jumlah;
    else if (t.tipe === "pengeluaran" && t.kantongId === id) s -= t.jumlah;
    else if (t.tipe === "transfer") {
      if (t.dariKantong === id) s -= t.jumlah;
      if (t.keKantong === id) s += t.jumlah;
    }
  }
  return s;
}
const totalSaldo = (data) => data.kantong.reduce((s, k) => s + saldoKantong(data, k.id), 0);
const namaKantong = (data, id) => data.kantong.find((k) => k.id === id)?.nama || "—";

function ringkasBulan(transaksi, tahun, bulan) {
  let masuk = 0, keluar = 0;
  for (const t of transaksi) {
    if (t.tipe === "transfer") continue;
    const d = new Date(t.tanggal + "T00:00:00");
    if (d.getFullYear() === tahun && d.getMonth() === bulan) {
      if (t.tipe === "pemasukan") masuk += t.jumlah; else keluar += t.jumlah;
    }
  }
  return { masuk, keluar };
}

/* ====================================================== */
export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);          // transaksi: {} atau {edit}
  const [modalKantong, setModalKantong] = useState(null); // kantong: {} atau {edit}

  useEffect(() => {
    (async () => {
      try {
        const res = await storage.get(STORAGE_KEY);
        if (res && res.value) setData(JSON.parse(res.value));
        else { const seed = dataAwal(); setData(seed); await storage.set(STORAGE_KEY, JSON.stringify(seed)); }
      } catch {
        const seed = dataAwal(); setData(seed);
        try { await storage.set(STORAGE_KEY, JSON.stringify(seed)); } catch {}
      } finally { setLoading(false); }
    })();
  }, []);

  const simpan = useCallback(async (next) => {
    setData(next);
    try { await storage.set(STORAGE_KEY, JSON.stringify(next)); setError(null); }
    catch { setError("Gagal menyimpan. Perubahan mungkin tidak tersimpan permanen."); }
  }, []);

  const simpanTrx = (trx) => {
    let list;
    if (trx.id && data.transaksi.some((x) => x.id === trx.id)) list = data.transaksi.map((x) => (x.id === trx.id ? trx : x));
    else list = [{ ...trx, id: uid() }, ...data.transaksi];
    simpan({ ...data, transaksi: list }); setModal(null);
  };
  const hapusTrx = (id) => simpan({ ...data, transaksi: data.transaksi.filter((x) => x.id !== id) });

  const simpanKantong = (k) => {
    let list;
    if (k.id && data.kantong.some((x) => x.id === k.id)) list = data.kantong.map((x) => (x.id === k.id ? k : x));
    else list = [...data.kantong, { ...k, id: uid() }];
    simpan({ ...data, kantong: list }); setModalKantong(null);
  };
  const hapusKantong = (id) => {
    simpan({ ...data, kantong: data.kantong.filter((x) => x.id !== id) }); setModalKantong(null);
  };

  const eksporData = () => {
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `uang-saya-${todayStr()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch { setError("Gagal mengekspor data."); }
  };
  const imporData = (file) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = JSON.parse(reader.result);
        if (p && Array.isArray(p.kantong) && Array.isArray(p.transaksi)) {
          if (window.confirm("Ganti semua data sekarang dengan isi file cadangan ini? Data yang ada akan ditimpa.")) simpan(p);
        } else setError("File cadangan tidak dikenali.");
      } catch { setError("File rusak atau bukan cadangan Uang Saya."); }
    };
    reader.readAsText(file);
  };

  if (loading)
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center"><div className="text-slate-400 text-sm animate-pulse">Memuat data…</div></div>;

  const NAV = [
    { id: "dashboard", label: "Beranda", icon: LayoutDashboard },
    { id: "transaksi", label: "Transaksi", icon: ArrowLeftRight },
    { id: "anggaran", label: "Anggaran", icon: Target },
    { id: "laporan", label: "Laporan", icon: FileBarChart },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800" style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');`}</style>

      <header className="bg-emerald-900 text-white px-5 pt-7 pb-5 sticky top-0 z-20">
        <div className="max-w-md mx-auto flex items-center gap-2">
          <Wallet size={22} className="text-emerald-300" />
          <h1 className="text-lg font-extrabold tracking-tight">Uang Saya</h1>
        </div>
      </header>

      {error && <div className="max-w-md mx-auto px-5 mt-3"><div className="bg-amber-100 text-amber-800 text-xs rounded-lg px-3 py-2">{error}</div></div>}

      <main className="max-w-md mx-auto px-5 py-5 pb-28">
        {tab === "dashboard" && <Dashboard data={data} buka={(trx) => setModal({ edit: trx })} bukaKantong={(k) => setModalKantong(k ? { edit: k } : {})} />}
        {tab === "transaksi" && <Transaksi data={data} onEdit={(t) => setModal({ edit: t })} />}
        {tab === "anggaran" && <Anggaran data={data} onSimpan={(a) => simpan({ ...data, anggaran: a })} onTarget={(tg) => simpan({ ...data, target: tg })} onEkspor={eksporData} onImpor={imporData} />}
        {tab === "laporan" && <Laporan data={data} />}
      </main>

      <button onClick={() => setModal({})}
        className="fixed bottom-24 z-30 bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition text-white rounded-full w-14 h-14 flex items-center justify-center shadow-lg"
        style={{ left: "50%", transform: "translateX(calc(min(28rem,100vw)/2 - 5rem))" }} aria-label="Tambah transaksi">
        <Plus size={26} />
      </button>

      <nav className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200">
        <div className="max-w-md mx-auto grid grid-cols-4">
          {NAV.map((n) => { const Icon = n.icon; const aktif = tab === n.id;
            return <button key={n.id} onClick={() => setTab(n.id)}
              className={`flex flex-col items-center gap-1 py-3 text-xs font-medium transition ${aktif ? "text-emerald-700" : "text-slate-400"}`}>
              <Icon size={20} strokeWidth={aktif ? 2.4 : 2} />{n.label}</button>; })}
        </div>
      </nav>

      {modal && <ModalTransaksi awal={modal.edit} kantong={data.kantong} onTutup={() => setModal(null)} onSimpan={simpanTrx}
        onHapus={modal.edit ? () => { hapusTrx(modal.edit.id); setModal(null); } : null} />}
      {modalKantong && <ModalKantong awal={modalKantong.edit} onTutup={() => setModalKantong(null)} onSimpan={simpanKantong}
        onHapus={modalKantong.edit ? () => hapusKantong(modalKantong.edit.id) : null} saldoSekarang={modalKantong.edit ? saldoKantong(data, modalKantong.edit.id) : 0} />}
    </div>
  );
}

/* ====================== DASHBOARD ====================== */
function Dashboard({ data, buka, bukaKantong }) {
  const now = new Date();
  const { masuk, keluar } = ringkasBulan(data.transaksi, now.getFullYear(), now.getMonth());
  const saldo = totalSaldo(data);

  const tren = useMemo(() => {
    const arr = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const r = ringkasBulan(data.transaksi, d.getFullYear(), d.getMonth());
      arr.push({ nama: BULAN[d.getMonth()], Pemasukan: r.masuk, Pengeluaran: r.keluar });
    } return arr;
  }, [data.transaksi]);

  const pie = useMemo(() => {
    const map = {};
    for (const t of data.transaksi) {
      const d = new Date(t.tanggal + "T00:00:00");
      if (t.tipe === "pengeluaran" && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth())
        map[t.kategori] = (map[t.kategori] || 0) + t.jumlah;
    }
    return Object.entries(map).map(([k, v]) => ({ name: katInfo(k).label, value: v, color: katInfo(k).color })).sort((a, b) => b.value - a.value);
  }, [data.transaksi]);

  // Kelompokkan kantong per grup
  const grupKantong = useMemo(() => {
    const out = []; const byGrup = {};
    for (const k of data.kantong) {
      if (k.grup) { (byGrup[k.grup] = byGrup[k.grup] || []).push(k); }
      else out.push({ tunggal: true, k });
    }
    for (const [g, list] of Object.entries(byGrup)) out.push({ grup: g, list });
    return out;
  }, [data.kantong]);

  const terbaru = data.transaksi.slice(0, 5);

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 text-white rounded-2xl p-5 shadow-sm">
        <p className="text-emerald-200 text-xs font-medium">Total Saldo</p>
        <p className="text-3xl font-extrabold mt-1 tracking-tight">{rupiah(saldo)}</p>
        <div className="flex gap-3 mt-5">
          <div className="flex-1 bg-white/10 rounded-xl p-3"><div className="flex items-center gap-1 text-emerald-200 text-xs"><TrendingUp size={13} /> Masuk</div><p className="font-bold mt-0.5">{rupiahPendek(masuk)}</p></div>
          <div className="flex-1 bg-white/10 rounded-xl p-3"><div className="flex items-center gap-1 text-emerald-200 text-xs"><TrendingDown size={13} /> Keluar</div><p className="font-bold mt-0.5">{rupiahPendek(keluar)}</p></div>
        </div>
      </div>

      {/* Kantong */}
      <Kartu judul="Kantong">
        <div className="space-y-3">
          {grupKantong.map((item, i) => item.tunggal ? (
            <RowKantong key={item.k.id} k={item.k} saldo={saldoKantong(data, item.k.id)} onClick={() => bukaKantong(item.k)} />
          ) : (
            <div key={item.grup} className="border border-slate-150 rounded-xl p-2.5 bg-slate-50/60">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 mb-1.5 px-1">
                <Landmark size={13} /> {item.grup}
                <span className="ml-auto text-emerald-700">{rupiah(item.list.reduce((s, k) => s + saldoKantong(data, k.id), 0))}</span>
              </div>
              <div className="space-y-0.5">
                {item.list.map((k) => <RowKantong key={k.id} k={k} saldo={saldoKantong(data, k.id)} sub onClick={() => bukaKantong(k)} />)}
              </div>
            </div>
          ))}
        </div>
        <button onClick={() => bukaKantong(null)} className="w-full mt-3 text-sm font-semibold text-emerald-700 bg-emerald-50 rounded-xl py-2.5 flex items-center justify-center gap-1">
          <Plus size={16} /> Tambah kantong
        </button>
      </Kartu>

      <Kartu judul="Tren 6 Bulan">
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={tren} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#eef0f2" vertical={false} />
            <XAxis dataKey="nama" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} tickFormatter={rupiahPendek} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => rupiah(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "none", boxShadow: "0 4px 16px rgba(0,0,0,.1)" }} />
            <Line type="monotone" dataKey="Pemasukan" stroke="#19A974" strokeWidth={2.5} dot={false} />
            <Line type="monotone" dataKey="Pengeluaran" stroke="#E8743B" strokeWidth={2.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </Kartu>

      <Kartu judul="Pengeluaran Bulan Ini">
        {pie.length === 0 ? <Kosong pesan="Belum ada pengeluaran bulan ini." /> : (
          <div className="flex items-center gap-3">
            <ResponsiveContainer width="45%" height={150}>
              <PieChart><Pie data={pie} dataKey="value" innerRadius={38} outerRadius={62} paddingAngle={2}>{pie.map((e, i) => <Cell key={i} fill={e.color} />)}</Pie>
                <Tooltip formatter={(v) => rupiah(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "none", boxShadow: "0 4px 16px rgba(0,0,0,.1)" }} /></PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-1.5">
              {pie.slice(0, 5).map((e, i) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600"><span className="w-2.5 h-2.5 rounded-full" style={{ background: e.color }} />{e.name}</span>
                  <span className="font-semibold text-slate-700">{rupiahPendek(e.value)}</span>
                </div>))}
            </div>
          </div>)}
      </Kartu>

      <Kartu judul="Transaksi Terbaru">
        {terbaru.length === 0 ? <Kosong pesan="Belum ada transaksi. Tekan tombol + untuk menambah." /> :
          <div className="divide-y divide-slate-100">{terbaru.map((t) => <BarisTransaksi key={t.id} t={t} data={data} onClick={() => buka(t)} />)}</div>}
      </Kartu>
    </div>
  );
}

function RowKantong({ k, saldo, sub, onClick }) {
  return (
    <button onClick={onClick} className="w-full flex items-center justify-between py-1.5 px-1 rounded-lg active:bg-slate-100 transition text-left">
      <span className={`flex items-center gap-2 ${sub ? "text-sm text-slate-600" : "text-sm font-semibold text-slate-700"}`}>
        {!sub && <Wallet size={16} className="text-slate-400" />}{k.nama}
      </span>
      <span className={`font-bold text-sm ${saldo < 0 ? "text-red-600" : "text-slate-700"}`}>{rupiah(saldo)}</span>
    </button>
  );
}

/* ====================== TRANSAKSI ====================== */
function Transaksi({ data, onEdit }) {
  const [fTipe, setFTipe] = useState("semua");
  const [fKantong, setFKantong] = useState("semua");

  const list = useMemo(() => data.transaksi
    .filter((t) => fTipe === "semua" ? true : t.tipe === fTipe)
    .filter((t) => fKantong === "semua" ? true : (t.kantongId === fKantong || t.dariKantong === fKantong || t.keKantong === fKantong))
    .sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1)), [data.transaksi, fTipe, fKantong]);

  const grup = useMemo(() => { const g = {}; for (const t of list) (g[t.tanggal] = g[t.tanggal] || []).push(t); return Object.entries(g); }, [list]);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Select value={fTipe} onChange={setFTipe} options={[{ v: "semua", l: "Semua tipe" }, { v: "pemasukan", l: "Pemasukan" }, { v: "pengeluaran", l: "Pengeluaran" }, { v: "transfer", l: "Transfer" }]} />
        <Select value={fKantong} onChange={setFKantong} options={[{ v: "semua", l: "Semua kantong" }, ...data.kantong.map((k) => ({ v: k.id, l: k.nama }))]} />
      </div>
      {grup.length === 0 ? <Kartu><Kosong pesan="Tidak ada transaksi yang cocok." /></Kartu> :
        grup.map(([tgl, items]) => (
          <Kartu key={tgl} judul={fmtTanggal(tgl)}>
            <div className="divide-y divide-slate-100">{items.map((t) => <BarisTransaksi key={t.id} t={t} data={data} onClick={() => onEdit(t)} />)}</div>
          </Kartu>))}
    </div>
  );
}

/* ====================== ANGGARAN ====================== */
function Anggaran({ data, onSimpan, onTarget, onEkspor, onImpor }) {
  const now = new Date();
  const terpakai = useMemo(() => {
    const m = {};
    for (const t of data.transaksi) {
      const d = new Date(t.tanggal + "T00:00:00");
      if (t.tipe === "pengeluaran" && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth())
        m[t.kategori] = (m[t.kategori] || 0) + t.jumlah;
    } return m;
  }, [data.transaksi]);

  const ubahAnggaran = (id, val) => { const a = { ...data.anggaran }; const n = parseInt((val || "").toString().replace(/\D/g, ""), 10); if (!n) delete a[id]; else a[id] = n; onSimpan(a); };
  const tg = data.target || { nama: "", targetJumlah: 0, terkumpul: 0 };
  const persen = tg.targetJumlah ? Math.min(100, Math.round((tg.terkumpul / tg.targetJumlah) * 100)) : 0;

  return (
    <div className="space-y-5">
      <Kartu judul="Target Tabungan">
        <input className="w-full text-sm font-semibold bg-slate-50 rounded-lg px-3 py-2 mb-3 outline-none focus:ring-2 ring-emerald-200" value={tg.nama} placeholder="Nama target (mis. Dana Darurat)" onChange={(e) => onTarget({ ...tg, nama: e.target.value })} />
        <div className="flex justify-between text-xs text-slate-500 mb-1"><span>{rupiah(tg.terkumpul)} terkumpul</span><span>dari {rupiah(tg.targetJumlah)}</span></div>
        <div className="h-3 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: persen + "%" }} /></div>
        <p className="text-right text-xs font-bold text-emerald-700 mt-1">{persen}%</p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <LabeledRupiah label="Terkumpul" value={tg.terkumpul} onChange={(n) => onTarget({ ...tg, terkumpul: n })} />
          <LabeledRupiah label="Target" value={tg.targetJumlah} onChange={(n) => onTarget({ ...tg, targetJumlah: n })} />
        </div>
      </Kartu>

      <Kartu judul="Anggaran Bulanan">
        <p className="text-xs text-slate-400 mb-3">Atur batas pengeluaran tiap kategori. Kosongkan untuk menonaktifkan.</p>
        <div className="space-y-4">
          {KATEGORI.pengeluaran.map((k) => {
            const budget = data.anggaran[k.id] || 0; const used = terpakai[k.id] || 0;
            const p = budget ? Math.min(100, Math.round((used / budget) * 100)) : 0; const lewat = budget && used > budget;
            return (
              <div key={k.id}>
                <div className="flex items-center justify-between mb-1">
                  <span className="flex items-center gap-2 text-sm font-medium text-slate-700"><span className="w-2.5 h-2.5 rounded-full" style={{ background: k.color }} /> {k.label}</span>
                  <RupiahInput value={budget} onChange={(v) => ubahAnggaran(k.id, v)} />
                </div>
                {budget > 0 && (<>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: p + "%", background: lewat ? "#dc2626" : k.color }} /></div>
                  <p className={`text-xs mt-1 ${lewat ? "text-red-600 font-semibold" : "text-slate-400"}`}>{rupiah(used)} terpakai{lewat ? " — melebihi batas!" : ` · sisa ${rupiah(budget - used)}`}</p>
                </>)}
              </div>);
          })}
        </div>
      </Kartu>

      <Kartu judul="Cadangan Data">
        <p className="text-xs text-slate-400 mb-3">Simpan semua data ke sebuah file, atau pulihkan dari file cadangan. Berguna saat ganti HP atau sebelum membersihkan browser.</p>
        <div className="flex gap-2">
          <button onClick={onEkspor} className="flex-1 bg-emerald-50 text-emerald-700 rounded-xl py-3 font-semibold text-sm flex items-center justify-center gap-2">
            <Download size={17} /> Ekspor
          </button>
          <label className="flex-1 bg-slate-100 text-slate-600 rounded-xl py-3 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer">
            <Upload size={17} /> Impor
            <input type="file" accept="application/json,.json" className="hidden"
              onChange={(e) => { if (e.target.files[0]) onImpor(e.target.files[0]); e.target.value = ""; }} />
          </label>
        </div>
      </Kartu>
    </div>
  );
}

/* ====================== LAPORAN ====================== */
function Laporan({ data }) {
  const [mode, setMode] = useState("bulanan");
  const [tahun, setTahun] = useState(new Date().getFullYear());
  const [bulan, setBulan] = useState(new Date().getMonth());

  const { chart, masuk, keluar, judulPeriode } = useMemo(() => {
    let chart = [], masuk = 0, keluar = 0, judulPeriode = "";
    const adalah = (t) => t.tipe === "pemasukan" || t.tipe === "pengeluaran";
    if (mode === "harian") {
      judulPeriode = `${BULAN[bulan]} ${tahun}`;
      const hari = new Date(tahun, bulan + 1, 0).getDate();
      const arr = Array.from({ length: hari }, (_, i) => ({ nama: i + 1, Pemasukan: 0, Pengeluaran: 0 }));
      for (const t of data.transaksi) { if (!adalah(t)) continue; const d = new Date(t.tanggal + "T00:00:00");
        if (d.getFullYear() === tahun && d.getMonth() === bulan) { const r = arr[d.getDate() - 1]; if (t.tipe === "pemasukan") { r.Pemasukan += t.jumlah; masuk += t.jumlah; } else { r.Pengeluaran += t.jumlah; keluar += t.jumlah; } } }
      chart = arr;
    } else if (mode === "bulanan") {
      judulPeriode = `Tahun ${tahun}`;
      const arr = BULAN.map((b) => ({ nama: b, Pemasukan: 0, Pengeluaran: 0 }));
      for (const t of data.transaksi) { if (!adalah(t)) continue; const d = new Date(t.tanggal + "T00:00:00");
        if (d.getFullYear() === tahun) { const r = arr[d.getMonth()]; if (t.tipe === "pemasukan") { r.Pemasukan += t.jumlah; masuk += t.jumlah; } else { r.Pengeluaran += t.jumlah; keluar += t.jumlah; } } }
      chart = arr;
    } else {
      judulPeriode = "Per Tahun"; const m = {};
      for (const t of data.transaksi) { if (!adalah(t)) continue; const y = new Date(t.tanggal + "T00:00:00").getFullYear();
        m[y] = m[y] || { nama: y, Pemasukan: 0, Pengeluaran: 0 }; if (t.tipe === "pemasukan") { m[y].Pemasukan += t.jumlah; masuk += t.jumlah; } else { m[y].Pengeluaran += t.jumlah; keluar += t.jumlah; } }
      chart = Object.values(m).sort((a, b) => a.nama - b.nama);
    }
    return { chart, masuk, keluar, judulPeriode };
  }, [data.transaksi, mode, tahun, bulan]);

  return (
    <div className="space-y-4">
      <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
        {[["harian", "Harian"], ["bulanan", "Bulanan"], ["tahunan", "Tahunan"]].map(([v, l]) => (
          <button key={v} onClick={() => setMode(v)} className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${mode === v ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}>{l}</button>))}
      </div>
      {mode !== "tahunan" && (
        <div className="flex items-center justify-between bg-white rounded-xl px-2 py-2 shadow-sm">
          <button onClick={() => mode === "harian" ? (bulan === 0 ? (setBulan(11), setTahun(tahun - 1)) : setBulan(bulan - 1)) : setTahun(tahun - 1)} className="p-2 text-slate-500"><ChevronLeft size={20} /></button>
          <span className="font-bold text-slate-700">{judulPeriode}</span>
          <button onClick={() => mode === "harian" ? (bulan === 11 ? (setBulan(0), setTahun(tahun + 1)) : setBulan(bulan + 1)) : setTahun(tahun + 1)} className="p-2 text-slate-500"><ChevronRight size={20} /></button>
        </div>)}
      <div className="grid grid-cols-3 gap-2">
        <StatKecil label="Pemasukan" value={masuk} warna="text-emerald-600" />
        <StatKecil label="Pengeluaran" value={keluar} warna="text-orange-600" />
        <StatKecil label="Selisih" value={masuk - keluar} warna={masuk - keluar >= 0 ? "text-emerald-600" : "text-red-600"} />
      </div>
      <Kartu judul={`Arus Kas — ${judulPeriode}`}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chart} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#eef0f2" vertical={false} />
            <XAxis dataKey="nama" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} interval={mode === "harian" ? 2 : 0} />
            <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} tickFormatter={rupiahPendek} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => rupiah(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "none", boxShadow: "0 4px 16px rgba(0,0,0,.1)" }} />
            <Bar dataKey="Pemasukan" fill="#19A974" radius={[3, 3, 0, 0]} />
            <Bar dataKey="Pengeluaran" fill="#E8743B" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Kartu>
    </div>
  );
}

/* ====================== MODAL TRANSAKSI ====================== */
function ModalTransaksi({ awal, kantong, onTutup, onSimpan, onHapus }) {
  const [tipe, setTipe] = useState(awal?.tipe || "pengeluaran");
  const [jumlah, setJumlah] = useState(awal?.jumlah ? awal.jumlah.toString() : "");
  const [kategori, setKategori] = useState(awal?.kategori || "makan");
  const [tanggal, setTanggal] = useState(awal?.tanggal || todayStr());
  const [catatan, setCatatan] = useState(awal?.catatan || "");
  const [kantongId, setKantongId] = useState(awal?.kantongId || kantong[0]?.id);
  const [dariKantong, setDariKantong] = useState(awal?.dariKantong || kantong[0]?.id);
  const [keKantong, setKeKantong] = useState(awal?.keKantong || kantong[1]?.id || kantong[0]?.id);

  useEffect(() => { if (tipe !== "transfer") { const opsi = KATEGORI[tipe]; if (!opsi.some((k) => k.id === kategori)) setKategori(opsi[0].id); } }, [tipe]); // eslint-disable-line

  const simpan = () => {
    const n = parseInt(jumlah.toString().replace(/\D/g, ""), 10); if (!n) return;
    if (tipe === "transfer") {
      if (dariKantong === keKantong) return;
      onSimpan({ id: awal?.id, tipe, jumlah: n, tanggal, catatan: catatan.trim(), dariKantong, keKantong });
    } else {
      onSimpan({ id: awal?.id, tipe, jumlah: n, kategori, tanggal, catatan: catatan.trim(), kantongId });
    }
  };
  const valid = jumlah && (tipe !== "transfer" || dariKantong !== keKantong);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onTutup}>
      <div className="bg-white w-full max-w-md rounded-t-3xl p-5 pb-8 max-h-[92vh] overflow-y-auto animate-[slideUp_.2s_ease]" onClick={(e) => e.stopPropagation()}>
        <style>{`@keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}`}</style>
        <div className="flex items-center justify-between mb-4"><h3 className="font-bold text-lg">{awal ? "Edit Transaksi" : "Transaksi Baru"}</h3><button onClick={onTutup} className="text-slate-400 p-1"><X size={22} /></button></div>

        <div className="flex gap-1 bg-slate-100 p-1 rounded-xl mb-4">
          {[["pengeluaran", "Keluar", "bg-orange-500"], ["pemasukan", "Masuk", "bg-emerald-600"], ["transfer", "Transfer", "bg-slate-700"]].map(([v, l, c]) => (
            <button key={v} onClick={() => setTipe(v)} className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition ${tipe === v ? c + " text-white" : "text-slate-500"}`}>{l}</button>))}
        </div>

        <label className="text-xs font-medium text-slate-500">Jumlah</label>
        <div className="flex items-center bg-slate-50 rounded-xl px-3 mt-1 mb-4 focus-within:ring-2 ring-emerald-200">
          <span className="text-slate-400 font-semibold">Rp</span>
          <input autoFocus inputMode="numeric" className="flex-1 bg-transparent px-2 py-3 text-xl font-bold outline-none" placeholder="0"
            value={jumlah ? parseInt(jumlah.toString().replace(/\D/g, "") || "0", 10).toLocaleString("id-ID") : ""}
            onChange={(e) => setJumlah(e.target.value.replace(/\D/g, ""))} />
        </div>

        {tipe === "transfer" ? (
          <div className="grid grid-cols-2 gap-2 mb-4">
            <div><label className="text-xs font-medium text-slate-500">Dari</label><SelectKantong kantong={kantong} value={dariKantong} onChange={setDariKantong} /></div>
            <div><label className="text-xs font-medium text-slate-500">Ke</label><SelectKantong kantong={kantong} value={keKantong} onChange={setKeKantong} /></div>
            {dariKantong === keKantong && <p className="col-span-2 text-xs text-red-500">Pilih kantong asal dan tujuan yang berbeda.</p>}
          </div>
        ) : (<>
          <label className="text-xs font-medium text-slate-500">Kantong</label>
          <div className="mt-1 mb-4"><SelectKantong kantong={kantong} value={kantongId} onChange={setKantongId} /></div>
          <label className="text-xs font-medium text-slate-500">Kategori</label>
          <div className="flex flex-wrap gap-2 mt-1 mb-4">
            {KATEGORI[tipe].map((k) => (
              <button key={k.id} onClick={() => setKategori(k.id)} className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${kategori === k.id ? "text-white border-transparent" : "text-slate-600 border-slate-200 bg-white"}`}
                style={kategori === k.id ? { background: k.color } : {}}>{k.label}</button>))}
          </div>
        </>)}

        <label className="text-xs font-medium text-slate-500">Tanggal</label>
        <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="w-full bg-slate-50 rounded-xl px-3 py-3 mt-1 mb-4 outline-none focus:ring-2 ring-emerald-200" />
        <label className="text-xs font-medium text-slate-500">Catatan (opsional)</label>
        <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="mis. Makan siang" className="w-full bg-slate-50 rounded-xl px-3 py-3 mt-1 mb-5 outline-none focus:ring-2 ring-emerald-200" />

        <div className="flex gap-2">
          {onHapus && <button onClick={onHapus} className="bg-red-50 text-red-600 rounded-xl px-4 py-3 font-semibold flex items-center gap-1"><Trash2 size={18} /></button>}
          <button onClick={simpan} disabled={!valid} className="flex-1 bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl py-3 font-bold transition">Simpan</button>
        </div>
      </div>
    </div>
  );
}

/* ====================== MODAL KANTONG ====================== */
function ModalKantong({ awal, onTutup, onSimpan, onHapus, saldoSekarang }) {
  const [nama, setNama] = useState(awal?.nama || "");
  const [grup, setGrup] = useState(awal?.grup || "");
  const [saldoAwal, setSaldoAwal] = useState(awal?.saldoAwal || 0);

  const simpan = () => { if (!nama.trim()) return; onSimpan({ id: awal?.id, nama: nama.trim(), grup: grup.trim() || null, saldoAwal: saldoAwal || 0 }); };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onTutup}>
      <div className="bg-white w-full max-w-md rounded-t-3xl p-5 pb-8 animate-[slideUp_.2s_ease]" onClick={(e) => e.stopPropagation()}>
        <style>{`@keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}`}</style>
        <div className="flex items-center justify-between mb-4"><h3 className="font-bold text-lg">{awal ? "Edit Kantong" : "Kantong Baru"}</h3><button onClick={onTutup} className="text-slate-400 p-1"><X size={22} /></button></div>
        {awal && <p className="text-xs text-slate-400 mb-3">Saldo sekarang: <span className="font-bold text-slate-600">{rupiah(saldoSekarang)}</span></p>}
        <label className="text-xs font-medium text-slate-500">Nama kantong</label>
        <input autoFocus value={nama} onChange={(e) => setNama(e.target.value)} placeholder="mis. GoPay" className="w-full bg-slate-50 rounded-xl px-3 py-3 mt-1 mb-4 outline-none focus:ring-2 ring-emerald-200" />
        <label className="text-xs font-medium text-slate-500">Grup (opsional)</label>
        <input value={grup} onChange={(e) => setGrup(e.target.value)} placeholder="mis. Bank Jago — kosongkan jika berdiri sendiri" className="w-full bg-slate-50 rounded-xl px-3 py-3 mt-1 mb-4 outline-none focus:ring-2 ring-emerald-200" />
        <label className="text-xs font-medium text-slate-500">Saldo awal</label>
        <div className="flex items-center bg-slate-50 rounded-xl px-3 mt-1 mb-5 focus-within:ring-2 ring-emerald-200">
          <span className="text-slate-400 font-semibold">Rp</span>
          <input inputMode="numeric" className="flex-1 bg-transparent px-2 py-3 font-bold outline-none" placeholder="0"
            value={saldoAwal ? saldoAwal.toLocaleString("id-ID") : ""} onChange={(e) => setSaldoAwal(parseInt(e.target.value.replace(/\D/g, ""), 10) || 0)} />
        </div>
        <div className="flex gap-2">
          {onHapus && <button onClick={onHapus} className="bg-red-50 text-red-600 rounded-xl px-4 py-3 font-semibold flex items-center gap-1"><Trash2 size={18} /></button>}
          <button onClick={simpan} disabled={!nama.trim()} className="flex-1 bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl py-3 font-bold transition">Simpan</button>
        </div>
      </div>
    </div>
  );
}

/* ====================== Komponen kecil ====================== */
function Kartu({ judul, children }) { return <div className="bg-white rounded-2xl p-4 shadow-sm">{judul && <h3 className="font-bold text-slate-700 mb-3 text-sm">{judul}</h3>}{children}</div>; }
function Kosong({ pesan }) { return <p className="text-center text-sm text-slate-400 py-6">{pesan}</p>; }

function BarisTransaksi({ t, data, onClick }) {
  if (t.tipe === "transfer") {
    return (
      <button onClick={onClick} className="w-full flex items-center gap-3 py-3 text-left active:bg-slate-50 transition rounded-lg">
        <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-slate-100"><ArrowLeftRight size={16} className="text-slate-500" /></span>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm text-slate-700 truncate">{t.catatan || "Transfer"}</p>
          <p className="text-xs text-slate-400 truncate">{namaKantong(data, t.dariKantong)} → {namaKantong(data, t.keKantong)} · {fmtTanggal(t.tanggal)}</p>
        </div>
        <span className="font-bold text-sm shrink-0 text-slate-500">{rupiahPendek(t.jumlah)}</span>
      </button>);
  }
  const info = katInfo(t.kategori); const masuk = t.tipe === "pemasukan";
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 py-3 text-left active:bg-slate-50 transition rounded-lg">
      <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ background: info.color + "22" }}>
        {masuk ? <TrendingUp size={16} color={info.color} /> : <TrendingDown size={16} color={info.color} />}</span>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm text-slate-700 truncate">{t.catatan || info.label}</p>
        <p className="text-xs text-slate-400 truncate">{info.label} · {namaKantong(data, t.kantongId)} · {fmtTanggal(t.tanggal)}</p>
      </div>
      <span className={`font-bold text-sm shrink-0 ${masuk ? "text-emerald-600" : "text-slate-700"}`}>{masuk ? "+" : "−"}{rupiahPendek(t.jumlah)}</span>
    </button>);
}

function Select({ value, onChange, options }) {
  return <select value={value} onChange={(e) => onChange(e.target.value)} className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 outline-none focus:ring-2 ring-emerald-200">{options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>;
}
function SelectKantong({ kantong, value, onChange }) {
  return <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-slate-50 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 outline-none focus:ring-2 ring-emerald-200">
    {kantong.map((k) => <option key={k.id} value={k.id}>{k.grup ? k.grup + " — " : ""}{k.nama}</option>)}</select>;
}
function StatKecil({ label, value, warna }) { return <div className="bg-white rounded-xl p-3 shadow-sm text-center"><p className="text-xs text-slate-400">{label}</p><p className={`font-bold text-sm mt-0.5 ${warna}`}>{rupiahPendek(value)}</p></div>; }
function RupiahInput({ value, onChange }) {
  return <div className="flex items-center bg-slate-50 rounded-lg px-2 w-32"><span className="text-slate-400 text-xs">Rp</span>
    <input inputMode="numeric" className="w-full bg-transparent px-1 py-1.5 text-sm font-semibold text-right outline-none" placeholder="0" value={value ? value.toLocaleString("id-ID") : ""} onChange={(e) => onChange(e.target.value)} /></div>;
}
function LabeledRupiah({ label, value, onChange }) {
  return <div><label className="text-xs text-slate-400">{label}</label>
    <div className="flex items-center bg-slate-50 rounded-lg px-2 mt-1 focus-within:ring-2 ring-emerald-200"><span className="text-slate-400 text-xs">Rp</span>
      <input inputMode="numeric" className="w-full bg-transparent px-1 py-2 text-sm font-semibold outline-none" placeholder="0" value={value ? value.toLocaleString("id-ID") : ""} onChange={(e) => onChange(parseInt((e.target.value || "").replace(/\D/g, ""), 10) || 0)} /></div></div>;
}
