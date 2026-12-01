'use client'
import { Fragment, useMemo, useState } from 'react'
import { useLeaderData } from '@/lib/leader'
import { fmt, iso } from '@/lib/util'
import { STATUS_TUGAS, PRIORITAS } from '@/lib/tugas'
import { buatRekap, hitungRekap, excelRekapLengkap } from '@/lib/rekap'
import { excelJadwal, excelRows, excelWorkbook } from '@/lib/ekspor'
import { rekapRelawan } from '@/lib/relawan'
import TombolUnduh from '@/components/TombolUnduh'
import Bars from '@/components/Bars'
import InfografisRelawan from '@/components/InfografisRelawan'

// Halaman tambahan dashboard leaders: sama isinya dengan menu PIC, tetapi HANYA LIHAT dan UNDUH (tidak ada tombol tambah, edit, atau hapus).
const rp = (n) => 'Rp ' + fmt(n || 0)
const tglP = (s) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-')
const Kabar = ({ err, muat }) => (err ? <div className="err card">{err}</div> : muat ? <div className="card m">Memuat…</div> : null)

export function PeriodeBar({ jenis, setJenis, off, setOff, per }) {
  return (
    <div className="card">
      <div className="f" style={{ margin: 0 }}>
        <select value={jenis} onChange={(e) => { setJenis(e.target.value); setOff(0) }} aria-label="Jenis periode">
          <option value="mingguan">Mingguan</option><option value="bulanan">Bulanan</option><option value="semester">Per 6 bulan</option><option value="tahunan">Tahunan</option>
        </select>
        <button className="sec" onClick={() => setOff((o) => o - 1)} aria-label="Periode sebelumnya">◀</button>
        <b style={{ flex: '1 1 auto', textAlign: 'center' }}>{per.label}</b>
        <button className="sec" onClick={() => setOff((o) => o + 1)} aria-label="Periode berikutnya">▶</button>
        {off !== 0 && <button className="sec" onClick={() => setOff(0)}>Periode ini</button>}
      </div>
    </div>
  )
}

export function LeaderMitraDana({ per }) {
  const { rows: kol, err: e1 } = useLeaderData('leader_kolaborasi')
  const { rows: dana, err: e2 } = useLeaderData('leader_dana')
  const [cakup, setCakup] = useState('periode')
  if (e1 || e2 || !kol || !dana) return <Kabar err={e1 || e2} muat />
  const dlm = (r) => cakup === 'semua' || (r.tanggal >= per.mulai && r.tanggal <= per.akhir)
  const K = kol.filter(dlm), D = dana.filter(dlm)
  const m = {}
  D.forEach((d) => { const k = d.kategori || 'Lainnya'; m[k] = (m[k] || 0) + Number(d.jumlah || 0) })
  const perKat = Object.entries(m).sort((a, b) => b[1] - a[1])
  const kpi = [['Kolaborasi', K.length], ['Mitra terlibat', new Set(K.map((x) => String(x.mitra).trim().toLowerCase())).size], ['Nilai kontribusi mitra', rp(K.reduce((n, x) => n + Number(x.nilai || 0), 0))], ['Dana digunakan', rp(D.reduce((n, x) => n + Number(x.jumlah || 0), 0))]]
  const unduh = () => excelWorkbook([
    { nama: 'Kolaborasi mitra', data: K.map((k) => ({ Tanggal: k.tanggal, Mitra: k.mitra, Jenis: k.jenis, Program: k.program, 'Nilai (Rp)': k.nilai, Keterangan: k.deskripsi })) },
    { nama: 'Penggunaan dana', data: D.map((d) => ({ Tanggal: d.tanggal, Uraian: d.uraian, Kategori: d.kategori, Sumber: d.sumber, Program: d.program, 'Jumlah (Rp)': d.jumlah })) },
  ], `Mitra_Dana_${cakup === 'semua' ? 'semua' : per.mulai}.xlsx`)
  return (
    <>
      <div className="card">
        <div className="f" style={{ margin: 0 }}>
          <select value={cakup} onChange={(e) => setCakup(e.target.value)}><option value="periode">Periode: {per.label}</option><option value="semua">Semua data</option></select>
          <TombolUnduh label="⬇ Excel" onRun={unduh} />
        </div>
        <div className="grid" style={{ marginTop: 10 }}>{kpi.map(([n, v]) => <div className="card kpi" key={n}><b>{v}</b><span>{n}</span></div>)}</div>
      </div>
      <div className="grid2">
        <div className="card"><h3>Dana per kategori (Rp)</h3>{perKat.length ? <Bars data={perKat} /> : <div className="m">Belum ada dana tercatat.</div>}</div>
        <div className="card">
          <h3>🤝 Kolaborasi mitra ({K.length})</h3>
          <div className="sc scy"><table>
            <thead><tr><th>Tanggal</th><th>Mitra</th><th>Jenis</th><th>Nilai</th><th>Keterangan</th></tr></thead>
            <tbody>{K.length === 0 && <tr><td colSpan={5} className="m">Tidak ada data.</td></tr>}{K.map((k) => <tr key={k.id}><td>{tglP(k.tanggal)}</td><td>{k.mitra}</td><td>{k.jenis || '-'}</td><td>{k.nilai ? rp(k.nilai) : '-'}</td><td style={{ whiteSpace: 'normal' }}>{k.deskripsi || '-'}</td></tr>)}</tbody>
          </table></div>
        </div>
      </div>
      <div className="card">
        <h3>💰 Penggunaan dana ({D.length})</h3>
        <div className="sc scy"><table>
          <thead><tr><th>Tanggal</th><th>Uraian</th><th>Kategori</th><th>Sumber</th><th>Program</th><th>Jumlah</th></tr></thead>
          <tbody>{D.length === 0 && <tr><td colSpan={6} className="m">Tidak ada data.</td></tr>}{D.map((d) => <tr key={d.id}><td>{tglP(d.tanggal)}</td><td style={{ whiteSpace: 'normal' }}>{d.uraian}</td><td>{d.kategori || '-'}</td><td>{d.sumber || '-'}</td><td>{d.program || '-'}</td><td>{rp(d.jumlah)}</td></tr>)}</tbody>
        </table></div>
      </div>
    </>
  )
}

const perhatian = (a, o) => !!o && (o.jumlah_rusak + o.jumlah_hilang > 0 || (a.jumlah_standar != null && o.jumlah_baik < a.jumlah_standar))
export function LeaderStok() {
  const { rows: alat, err: e1 } = useLeaderData('leader_alat')
  const { rows: opn, err: e2 } = useLeaderData('leader_opname')
  const [fl, setFl] = useState('')
  const [q, setQ] = useState('')
  const [buka, setBuka] = useState(null)
  const data = useMemo(() => (alat || []).map((a) => {
    const riwayat = (opn || []).filter((x) => x.alat_id === a.id).sort((p, r) => r.tanggal.localeCompare(p.tanggal) || r.id - p.id)
    return { a, o: riwayat[0], riwayat }
  }), [alat, opn])
  if (e1 || e2 || !alat || !opn) return <Kabar err={e1 || e2} muat />
  const n = { semua: data.length, aman: data.filter(({ a, o }) => o && !perhatian(a, o)).length, perhatian: data.filter(({ a, o }) => perhatian(a, o)).length, belum: data.filter(({ o }) => !o).length }
  const list = data.filter(({ a, o }) => (!fl || (fl === 'aman' ? o && !perhatian(a, o) : fl === 'perhatian' ? perhatian(a, o) : !o)) && (!q.trim() || `${a.nama} ${a.kategori} ${a.lokasi}`.toLowerCase().includes(q.trim().toLowerCase())))
  const unduh = () => excelWorkbook([
    { nama: 'Stok alat', data: data.map(({ a, o }) => ({ Alat: a.nama, Kategori: a.kategori, Lokasi: a.lokasi, Standar: a.jumlah_standar, Baik: o?.jumlah_baik, Rusak: o?.jumlah_rusak, Hilang: o?.jumlah_hilang, 'Dicek terakhir': o?.tanggal, Status: !o ? 'Belum dicek' : perhatian(a, o) ? 'Perlu perhatian' : 'Aman' })) },
    { nama: 'Riwayat stok', data: opn.map((o) => ({ Tanggal: o.tanggal, Alat: alat.find((a) => a.id === o.alat_id)?.nama, Jenis: o.periode, Baik: o.jumlah_baik, Rusak: o.jumlah_rusak, Hilang: o.jumlah_hilang, Petugas: o.petugas, Catatan: o.catatan })) },
  ], `Stok_Alat_${iso(new Date())}.xlsx`)
  return (
    <div className="card">
      <div className="f" style={{ margin: 0 }}>
        {[['', `Semua (${n.semua})`], ['aman', `✅ Aman (${n.aman})`], ['perhatian', `⚠ Perlu perhatian (${n.perhatian})`], ['belum', `Belum dicek (${n.belum})`]].map(([v, l]) => <button key={v} className={fl === v ? '' : 'sec'} onClick={() => setFl(v)}>{l}</button>)}
      </div>
      <div className="f"><input placeholder="Cari alat / kategori / lokasi" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 200px' }} /><TombolUnduh label="⬇ Excel" onRun={unduh} /></div>
      <div className="sc scy"><table>
        <thead><tr><th>Alat</th><th>Lokasi</th><th>Baik</th><th>Rusak</th><th>Hilang</th><th>Standar</th><th>Status</th><th>Dicek</th></tr></thead>
        <tbody>
          {list.length === 0 && <tr><td colSpan={8} className="m" style={{ textAlign: 'center', padding: 20 }}>Tidak ada alat yang cocok.</td></tr>}
          {list.map(({ a, o, riwayat }) => (
            <Fragment key={a.id}>
              <tr style={{ cursor: 'pointer' }} onClick={() => setBuka(buka === a.id ? null : a.id)}>
                <td>{buka === a.id ? '▾ ' : '▸ '}<b>{a.nama}</b>{a.kategori && <div className="m" style={{ fontSize: 11 }}>{a.kategori}</div>}</td>
                <td>{a.lokasi || '-'}</td><td>{o ? o.jumlah_baik : '-'}</td><td>{o ? o.jumlah_rusak : '-'}</td><td>{o ? o.jumlah_hilang : '-'}</td><td>{a.jumlah_standar ?? '-'}</td>
                <td>{!o ? <span className="m">Belum dicek</span> : perhatian(a, o) ? '⚠ Perlu perhatian' : '✅ Aman'}</td><td>{o ? tglP(o.tanggal) : '-'}</td>
              </tr>
              {buka === a.id && (
                <tr><td colSpan={8} style={{ whiteSpace: 'normal' }}>
                  {a.catatan && <div className="m">Catatan alat: {a.catatan}</div>}
                  {riwayat.length === 0 ? <div className="m">Belum ada riwayat stok.</div> : (
                    <div className="sc scy"><table>
                      <thead><tr><th>Tanggal</th><th>Jenis</th><th>Baik</th><th>Rusak</th><th>Hilang</th><th>Petugas</th><th>Catatan</th></tr></thead>
                      <tbody>{riwayat.map((c) => <tr key={c.id}><td>{tglP(c.tanggal)}</td><td>{c.periode}</td><td>{c.jumlah_baik}</td><td>{c.jumlah_rusak}</td><td>{c.jumlah_hilang}</td><td>{c.petugas || '-'}</td><td>{c.catatan || '-'}</td></tr>)}</tbody>
                    </table></div>
                  )}
                </td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table></div>
    </div>
  )
}

export function LeaderTugas() {
  const { rows, err } = useLeaderData('leader_tugas')
  const [fl, setFl] = useState('')
  if (err || !rows) return <Kabar err={err} muat />
  const hari = iso(new Date())
  const telat = (t) => t.status !== 'selesai' && !!t.tenggat && t.tenggat < hari
  const n = { semua: rows.length, aktif: rows.filter((t) => t.status !== 'selesai').length, telat: rows.filter(telat).length, selesai: rows.filter((t) => t.status === 'selesai').length }
  const list = rows.filter((t) => !fl || (fl === 'aktif' ? t.status !== 'selesai' : fl === 'telat' ? telat(t) : t.status === 'selesai'))
    .sort((a, b) => Number(telat(b)) - Number(telat(a)) || Number(a.status === 'selesai') - Number(b.status === 'selesai') || String(a.tenggat || '9999').localeCompare(String(b.tenggat || '9999')))
  return (
    <div className="card">
      <div className="f" style={{ margin: 0 }}>
        {[['', `Semua (${n.semua})`], ['aktif', `Aktif (${n.aktif})`], ['telat', `⚠ Terlambat (${n.telat})`], ['selesai', `✅ Selesai (${n.selesai})`]].map(([v, l]) => <button key={v} className={fl === v ? '' : 'sec'} onClick={() => setFl(v)}>{l}</button>)}
      </div>
      <div className="sc scy" style={{ marginTop: 10 }}><table>
        <thead><tr><th>To-do</th><th>Status</th><th>Prioritas</th><th>Tenggat</th><th>Penanggung jawab</th></tr></thead>
        <tbody>
          {list.length === 0 && <tr><td colSpan={5} className="m" style={{ textAlign: 'center', padding: 20 }}>Tidak ada to-do.</td></tr>}
          {list.map((t) => (
            <tr key={t.id}><td style={{ whiteSpace: 'normal' }}><b>{t.judul}</b></td><td>{STATUS_TUGAS[t.status] || t.status}</td><td>{PRIORITAS[t.prioritas]?.label || PRIORITAS[t.prioritas] || t.prioritas}</td>
              <td style={telat(t) ? { color: 'var(--r)', fontWeight: 600 } : undefined}>{t.tenggat ? tglP(t.tenggat) : '-'}{telat(t) ? ' ⚠' : ''}</td><td>{t.penanggung_jawab || '-'}</td></tr>
          ))}
        </tbody>
      </table></div>
    </div>
  )
}

export function LeaderRelawan() {
  const { rows, err } = useLeaderData('leader_jadwal')
  const daftar = useMemo(() => {
    if (!rows) return []
    const jalan = new Map(rekapRelawan(rows, null, true).map((r) => [r.key, r]))
    return rekapRelawan(rows, null, false).map((r) => ({ key: r.key, nama: r.nama, diikuti: r.jumlah, terlaksana: jalan.get(r.key)?.jumlah || 0 }))
      .sort((a, b) => b.terlaksana - a.terlaksana || b.diikuti - a.diikuti || a.nama.localeCompare(b.nama, 'id'))
  }, [rows])
  if (err || !rows) return <Kabar err={err} muat />
  return (
    <>
      <div className="card"><h2>Relawan yang terlibat</h2><InfografisRelawan jadwal={rows} /></div>
      <div className="card">
        <div className="f" style={{ justifyContent: 'space-between', margin: 0 }}>
          <h2 style={{ margin: 0 }}>Semua relawan ({daftar.length})</h2>
          <TombolUnduh label="⬇ Excel rekap relawan" onRun={() => excelRows(daftar.map((r) => ({ Nama: r.nama, 'Aksi terlaksana': r.terlaksana, 'Aksi diikuti (semua status)': r.diikuti })), 'Relawan', `Rekap_Relawan_${iso(new Date())}.xlsx`)} />
        </div>
        <div className="sc scy" style={{ marginTop: 8 }}><table>
          <thead><tr><th>Nama</th><th>Aksi terlaksana</th><th>Aksi diikuti (semua status)</th></tr></thead>
          <tbody>{daftar.length === 0 && <tr><td colSpan={3} className="m">Belum ada relawan tercatat.</td></tr>}{daftar.map((r) => <tr key={r.key}><td>{r.nama}</td><td>{r.terlaksana}</td><td>{r.diikuti}</td></tr>)}</tbody>
        </table></div>
      </div>
    </>
  )
}

// Laporan untuk leaders: ringkasan periode + unduh PPT / Excel (aksen warna leaders). Data sama dengan laporan PIC.
export function LeaderLaporan({ jenis, per }) {
  const h = {
    jad: useLeaderData('leader_jadwal'), aset: useLeaderData('leader_aset'), peng: useLeaderData('leader_pengajuan'), tugas: useLeaderData('leader_tugas'),
    kol: useLeaderData('leader_kolaborasi'), dana: useLeaderData('leader_dana'), alat: useLeaderData('leader_alat'), opn: useLeaderData('leader_opname'),
  }
  const [foto, setFoto] = useState(true)
  const err = Object.values(h).map((x) => x.err).find(Boolean)
  const siap = Object.values(h).every((x) => x.rows)
  const st = useMemo(() => (siap ? hitungRekap({ jenis, ...per, jadwal: h.jad.rows, aset: h.aset.rows, pengajuan: h.peng.rows, tugas: h.tugas.rows }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [siap, jenis, per.mulai, per.akhir, h.jad.rows, h.aset.rows, h.peng.rows, h.tugas.rows])
  if (err || !st) return <Kabar err={err} muat />
  const kegiatan = foto ? st.aksi.filter((j) => j.status_aksi === 'terlaksana' && ((j.foto_dokumentasi || []).length || j.link_dokumentasi)).slice(0, 12) : []
  const data = { jenis, ...per, jadwal: h.jad.rows, aset: h.aset.rows, pengajuan: h.peng.rows, tugas: h.tugas.rows, kolaborasi: h.kol.rows, dana: h.dana.rows, alat: h.alat.rows, opname: h.opn.rows, kegiatan, tema: 'leaders' }
  const nProg = Math.max(1, st.ffc.length + st.buyd.length)
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Laporan {per.label}</h2>
      <div className="rkn">
        <div className="hg">
          <div><b>{st.terlaksana}<small style={{ fontSize: 14, opacity: 0.85 }}> / {st.aksi.length}</small></b><span>Aksi terlaksana</span></div>
          <div><b>{fmt(st.porsi)}</b><span>Porsi tersalurkan</span></div>
          <div><b>{fmt(st.pm)}</b><span>Penerima manfaat</span></div>
          <div><b>{st.relawan.length}</b><span>Relawan terlibat</span></div>
        </div>
        <div className="split"><i style={{ width: `${(st.ffc.length / nProg) * 100}%`, background: '#fff' }} /><i style={{ width: `${(st.buyd.length / nProg) * 100}%`, background: '#ffd89a' }} /></div>
        <span>■ FFC {st.ffc.length} &nbsp; <span style={{ color: '#ffd89a' }}>■</span> BUYD {st.buyd.length}</span>
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0', color: 'inherit' }}>
        <input type="checkbox" checked={foto} onChange={(e) => setFoto(e.target.checked)} style={{ width: 18, height: 18, padding: 0 }} /> Sertakan dokumentasi foto kegiatan di PPT ({kegiatan.length} kegiatan terbaru yang punya foto atau link)
      </label>
      <div className="f">
        <TombolUnduh className="" label="⬇ Unduh PPT" onRun={() => buatRekap(data)} />
        <TombolUnduh label="⬇ Excel lengkap" onRun={() => excelRekapLengkap(data)} />
        <TombolUnduh label="⬇ Daftar aksi (Excel)" onRun={() => excelJadwal(st.aksi, `Aksi_${jenis}_${per.mulai}.xlsx`)} />
      </div>
      <div className="m">Isi PPT: ringkasan, infografis, tren, kendala, relawan, to-do, aset, mitra, dana, stok alat, dan dokumentasi kegiatan. Datanya sama dengan laporan PIC. Dashboard ini hanya untuk melihat dan mengunduh, tidak bisa mengubah data.</div>
    </div>
  )
}
