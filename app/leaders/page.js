'use client'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import RiwayatImplementasi from '@/components/RiwayatImplementasi'
import { bangunRiwayat, KOSONG } from '@/lib/riwayat'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { mapsLink, fmt } from '@/lib/util'
import { periodeDari, useDataPeriode } from '@/lib/dashboard'
import DashboardTerpadu from '@/components/DashboardTerpadu'
import TombolUnduh from '@/components/TombolUnduh'
import { unduhPptLeaders, unduhExcelLeaders } from '@/lib/laporanLeaders'
import { excelRekomendasiKegiatan } from '@/lib/ekspor'
import PetaSemua from '@/components/PetaSemua'
import JadwalBulan from '@/components/JadwalBulan'
import DetailAksi from '@/components/DetailAksi'
import { ProfilIsi } from '@/components/DetailAset'
import MultiSelectFilter from '@/components/MultiSelectFilter'
import LeaderOperasional from '@/components/LeaderOperasional'
import LeaderKeuangan from '@/components/LeaderKeuangan'

function Login() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  async function masuk(e) {
    e.preventDefault()
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw })
    if (error) setErr('Email atau kata sandi salah')
  }
  return (
    <div className="wrap" style={{ maxWidth: 400 }}>
      <Link href="/" className="btn-line" style={{ marginBottom: 14 }}>← Halaman awal</Link>
      <Link href="/" className="brand-t brand-lockup login-brand" aria-label="FPMS — halaman utama">
        <img className="brand-mark-image" src="/icon.svg" alt="" width="38" height="38" aria-hidden="true" />
        <span className="brand-copy"><strong>FPMS</strong><small>Food Program Management System</small></span>
      </Link>
      <h1>Dashboard Leaders</h1>
      <form className="card" onSubmit={masuk}>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label>Kata sandi<input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></label>
        <div className="f"><button style={{ width: '100%' }}>Masuk</button></div>
        {err && <div className="err">{err}</div>}
      </form>
    </div>
  )
}

const BAGIAN = ['Umum', 'Aset', 'Usulan Aset', 'Rekomendasi Kegiatan', 'Aksi / jadwal', 'Kendala', 'To-do', 'Stok alat', 'Mitra & dana', 'Peta']
const LABEL_KOMENTAR = { baru: 'Terkirim', dibaca: 'Sudah dibaca PIC', ditanggapi: 'Ditanggapi' }
const wktu = (s) => new Date(s).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// Leaders hanya bisa MENULIS komentar baru dan MEMBACA balasan PIC; tidak ada tombol ubah/hapus.
function Komentar({ profil, periode }) {
  const [rows, setRows] = useState([])
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [bagian, setBagian] = useState('Umum')
  const [isi, setIsi] = useState('')
  const [busy, setBusy] = useState(false)

  const muat = useCallback(async () => {
    const { data, error } = await supabase.from('komentar_leader').select('*').order('id', { ascending: false }).limit(100)
    if (error) setErr(/komentar_leader/.test(error.message) ? 'Fitur komentar belum aktif. Jalankan migrasi_v9.sql di Supabase.' : error.message)
    else { setErr(''); setRows(data || []) }
  }, [])
  useEffect(() => {
    muat()
    const t = setInterval(muat, 60000)
    return () => clearInterval(t)
  }, [muat])

  async function kirim(e) {
    e.preventDefault(); setMsg('')
    const teks = isi.trim()
    if (!teks) return setErr('Tulis komentar terlebih dahulu')
    setBusy(true)
    const { error } = await supabase.from('komentar_leader').insert({ bagian, isi: teks, periode })
    setBusy(false)
    if (error) return setErr(error.message)
    setIsi(''); setErr(''); setMsg('Komentar terkirim ke PIC.'); muat()
  }

  return (
    <>
      <div className="sect"><h2>Komentar &amp; masukan</h2></div>
      <div className="card" style={{ marginTop: 8 }}>
        {profil?.leader ? (
          <form onSubmit={kirim}>
            <div className="m" style={{ marginBottom: 8 }}>Tulis masukan untuk tim PIC. Data di dashboard ini hanya bisa dilihat, tidak bisa diubah.</div>
            <label>Bagian yang dikomentari
              <select value={bagian} onChange={(e) => setBagian(e.target.value)}>{BAGIAN.map((b) => <option key={b}>{b}</option>)}</select>
            </label>
            <label>Komentar
              <textarea rows={3} maxLength={2000} value={isi} onChange={(e) => setIsi(e.target.value)} placeholder="Contoh: mohon dicek kendala aksi di Cianjur pekan ini" />
            </label>
            <div className="f"><button disabled={busy}>{busy ? 'Mengirim…' : '💬 Kirim komentar'}</button></div>
            {msg && <div className="ok">{msg}</div>}
          </form>
        ) : (
          <div className="m">Kamu masuk sebagai PIC (pratinjau). Komentar hanya bisa ditulis oleh leaders; balas komentar di <Link href="/pic/komentar">PIC › Komentar</Link>.</div>
        )}
        {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}
      </div>

      {rows.length === 0 && !err && <div className="m" style={{ marginTop: 10 }}>Belum ada komentar.</div>}
      {rows.map((k) => (
        <div className="kom" key={k.id}>
          <div className="row" style={{ margin: 0 }}>
            <b>{k.leader_nama}</b><span className="m">· {k.bagian}{k.periode ? ` · ${k.periode}` : ''} · {wktu(k.dibuat_pada)}</span>
            <span className="sp" /><span className={`tag ${k.status}`}>{LABEL_KOMENTAR[k.status] || k.status}</span>
          </div>
          <div className="tx">{k.isi}</div>
          {k.balasan && <div className="bl"><b>Balasan PIC</b>{k.dibalas_pada ? <span className="m"> · {wktu(k.dibalas_pada)}</span> : null}<div className="tx">{k.balasan}</div></div>}
        </div>
      ))}
    </>
  )
}

// ---- Data lengkap (hanya baca): jadwal aksi, data aset, usulan aset. Semua lewat fungsi database khusus leaders.
function useLeaderData(fn) {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let batal = false
    const muat = async () => {
      const { data, error } = await supabase.rpc(fn)
      if (batal) return
      if (error) setErr(error.message.includes(fn) ? (fn === 'leader_rekomendasi_kegiatan' ? 'Data rekomendasi belum tersedia di Dashboard Leaders. Jalankan migrasi_v25.sql di Supabase.' : `Fungsi ${fn} belum ada di Supabase. Jalankan migrasi terbaru (v10 untuk aset dan jadwal, v13 untuk riwayat implementasi).`) : error.message)
      else { setErr(''); setRows(Array.isArray(data) ? data : []) }
    }
    muat()
    const t = setInterval(muat, 60000)
    return () => { batal = true; clearInterval(t) }
  }, [fn])
  return { rows, err }
}

function useLeaderDataArgs(fn, args) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const signature = JSON.stringify(args || {})
  const stableArgs = useMemo(() => JSON.parse(signature), [signature])
  useEffect(() => {
    let batal = false
    const muat = async () => {
      const { data: hasil, error } = await supabase.rpc(fn, stableArgs)
      if (batal) return
      if (error) {
        setErr(error.message.includes(fn) ? `Fungsi ${fn} belum tersedia. Jalankan database/migrasi_v26.sql di Supabase.` : error.message)
        setData(null)
      } else { setErr(''); setData(hasil || {}) }
    }
    muat()
    const timer = setInterval(muat, 60000)
    return () => { batal = true; clearInterval(timer) }
  }, [fn, stableArgs])
  return { data, err }
}

const linkPeta = (a) => (a.latitude != null && a.longitude != null ? mapsLink(a.latitude, a.longitude) : a.lokasi_maps || '')
const tglPanjang = (s) => (s ? new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-')

function Foto({ urls }) {
  if (!urls || urls.length === 0) return null
  return (
    <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {urls.slice(0, 10).map((u) => (
        <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Foto dokumentasi" loading="lazy" style={{ height: 84, borderRadius: 8, border: '1px solid var(--b)' }} /></a>
      ))}
    </div>
  )
}

function Rinci({ baris }) {
  return (
    <dl className="dl">
      {baris.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (<div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>))}
    </dl>
  )
}

function LeaderJadwal() {
  const { rows, err } = useLeaderData('leader_jadwal')
  const [sel, setSel] = useState(null)
  if (err) return <div className="err card" style={{ marginTop: 14 }}>{err}</div>
  if (!rows) return <div className="card m" style={{ marginTop: 14 }}>Memuat…</div>
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="m" style={{ marginBottom: 8 }}>Klik jadwal untuk melihat detail. Tampilan ini hanya untuk dilihat.</div>
      <JadwalBulan events={rows} onEvent={setSel} />
      {sel && <DetailAksi e={sel} close={() => setSel(null)} />}
    </div>
  )
}

function LeaderAset() {
  const { rows, err } = useLeaderData('leader_aset')
  const { rows: jad } = useLeaderData('leader_jadwal')
  const { rows: impl, err: errImpl } = useLeaderData('leader_implementasi')
  const AWAL_FILTER = { program: [], kota: [], cluster: [], status: [], tahun: [], impl: [], sejarah: [], dok: [] }
  const [q, setQ] = useState('')
  const [fl, setFl] = useState(AWAL_FILTER)
  const [urut, setUrut] = useState('nama')
  const [mode, setMode] = useState('tabel')
  const [buka, setBuka] = useState(null)
  const set = (k) => (values) => setFl((c) => ({ ...c, [k]: values }))
  const rw = useMemo(() => bangunRiwayat(rows || [], jad || [], impl || []), [rows, jad, impl])
  const r = (a) => rw.get(a.id) || KOSONG
  const opsi = (k) => [...new Set((rows || []).map((a) => a[k]).filter((v) => v !== null && v !== undefined && v !== ''))].sort((x, y) => String(x).localeCompare(String(y), 'id', { numeric: true }))
  const adaFilter = q || urut !== 'nama' || Object.values(fl).some((v) => v.length > 0)
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    const L = (rows || []).filter((a) => (!fl.program.length || fl.program.includes(a.program || '')) && (!fl.kota.length || fl.kota.includes(String(a.kota || ''))) && (!fl.cluster.length || fl.cluster.includes(String(a.cluster || '')))
      && (!fl.status.length || fl.status.includes(a.status || '')) && (!fl.tahun.length || fl.tahun.includes(String(a.tahun_aset || '')))
      && (!fl.impl.length || fl.impl.some((v) => (v === 'ya') === !!a.sudah_implementasi))
      && (!fl.sejarah.length || fl.sejarah.some((v) => (v === 'ada') === ((rw.get(a.id) || KOSONG).tahunIni > 0)))
      && (!fl.dok.length || fl.dok.some((v) => (v === 'ada') === !!a.link_dokumentasi))
      && (!t || [a.nama, a.kota, a.cluster, a.pic, a.pimpinan].some((v) => (v || '').toLowerCase().includes(t))))
    const rr = (a) => rw.get(a.id) || KOSONG
    return L.sort((a, b) => (urut === 'pm' ? (b.jumlah_pm || 0) - (a.jumlah_pm || 0)
      : urut === 'tahun' ? (b.tahun_aset || 0) - (a.tahun_aset || 0)
      : urut === 'impl' ? rr(b).tahunIni - rr(a).tahunIni || rr(b).total - rr(a).total
      : urut === 'terakhir' ? String(rr(b).terakhir || '').localeCompare(String(rr(a).terakhir || ''))
      : String(a[urut] || '').localeCompare(String(b[urut] || ''), 'id')) || a.id - b.id)
  }, [rows, rw, q, fl, urut])
  if (err) return <div className="err card" style={{ marginTop: 14 }}>{err}</div>
  if (!rows) return <div className="card m" style={{ marginTop: 14 }}>Memuat…</div>
  const titik = list.filter((a) => a.latitude != null && a.longitude != null)
  const implTahunIni = list.reduce((n, a) => n + r(a).tahunIni, 0)
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="leader-module-stats leader-assets-stats">
        <button type="button" onClick={() => { setQ(''); setFl(AWAL_FILTER); setUrut('nama') }}><span>Total aset</span><b>{fmt(rows.length)}</b><small>Klik untuk melihat semua</small></button>
        <button type="button" onClick={() => { setQ(''); setFl({ ...AWAL_FILTER, program: ['FFC'] }); setUrut('nama') }}><span>Aset FFC</span><b>{fmt(rows.filter((a) => a.program === 'FFC').length)}</b><small>Filter FFC</small></button>
        <button type="button" onClick={() => { setQ(''); setFl({ ...AWAL_FILTER, program: ['BUYD'] }); setUrut('nama') }}><span>Aset BUYD</span><b>{fmt(rows.filter((a) => a.program === 'BUYD').length)}</b><small>Filter BUYD</small></button>
        <button type="button" onClick={() => { setQ(''); setFl({ ...AWAL_FILTER, impl: ['ya'] }); setUrut('nama') }}><span>Sudah implementasi</span><b>{fmt(rows.filter((a) => a.sudah_implementasi).length)}</b><small>Filter implementasi</small></button>
        <button type="button" onClick={() => { setQ(''); setFl({ ...AWAL_FILTER, dok: ['ada'] }); setUrut('nama') }}><span>Memiliki dokumentasi</span><b>{fmt(rows.filter((a) => !!a.link_dokumentasi).length)}</b><small>Filter dokumentasi</small></button>
      </div>
      <div className="f" style={{ margin: 0 }}>
        <input placeholder="Cari nama, kota, cluster, PIC…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 220px' }} />
        <button className={mode === 'tabel' ? '' : 'sec'} onClick={() => setMode('tabel')}>Tabel</button>
        <button className={mode === 'peta' ? '' : 'sec'} onClick={() => setMode('peta')}>Peta</button>
      </div>
      <div className="f">
        <MultiSelectFilter label="Program" allLabel="Semua program" options={[["FFC", 'FFC'], ["BUYD", 'BUYD']]} value={fl.program} onChange={set('program')} />
        <MultiSelectFilter label="Kota" allLabel="Semua kota" options={opsi('kota').map((v) => [v, v])} value={fl.kota} onChange={set('kota')} />
        <MultiSelectFilter label="Cluster" allLabel="Semua cluster" options={opsi('cluster').map((v) => [v, v])} value={fl.cluster} onChange={set('cluster')} />
        <MultiSelectFilter label="Status data" allLabel="Semua status data" options={[["terbaru", 'Terbaru'], ["perlu_update", 'Perlu update']]} value={fl.status} onChange={set('status')} />
        <MultiSelectFilter label="Tahun perolehan" allLabel="Semua tahun perolehan" options={opsi('tahun_aset').reverse().map((v) => [String(v), String(v)])} value={fl.tahun} onChange={set('tahun')} />
        <MultiSelectFilter label="Implementasi" allLabel="Semua implementasi" options={[["ya", 'Sudah implementasi'], ["belum", 'Belum implementasi']]} value={fl.impl} onChange={set('impl')} />
        <MultiSelectFilter label="Riwayat implementasi" allLabel="Implementasi tahun ini: semua" options={[["ada", 'Ada implementasi tahun ini'], ["belum", 'Belum ada tahun ini']]} value={fl.sejarah} onChange={set('sejarah')} />
        <MultiSelectFilter label="Dokumentasi" allLabel="Semua dokumentasi" options={[["ada", 'Punya link dokumentasi'], ["belum", 'Belum ada link']]} value={fl.dok} onChange={set('dok')} align="end" />
        <select value={urut} onChange={(e) => setUrut(e.target.value)} aria-label="Urutkan">
          <option value="nama">Urutkan: Nama A-Z</option><option value="kota">Urutkan: Kota A-Z</option><option value="pm">Urutkan: Penerima manfaat terbanyak</option>
          <option value="tahun">Urutkan: Tahun perolehan terbaru</option><option value="impl">Urutkan: Implementasi tahun ini terbanyak</option><option value="terakhir">Urutkan: Implementasi terakhir terbaru</option>
        </select>
        {adaFilter && <button className="sec" onClick={() => { setQ(''); setFl(AWAL_FILTER); setUrut('nama') }}>Reset filter</button>}
      </div>
      <div className="m" style={{ margin: '8px 0' }}>Menampilkan {list.length} dari {rows.length} aset · {list.filter((a) => a.program === 'FFC').length} FFC · {list.filter((a) => a.program === 'BUYD').length} BUYD · {list.filter((a) => a.sudah_implementasi).length} sudah implementasi · {implTahunIni}× implementasi tahun {new Date().getFullYear()}</div>
      {errImpl && <div className="m" style={{ color: 'var(--r)', marginBottom: 6 }}>Catatan implementasi manual belum aktif (jalankan migrasi_v13.sql). Yang tampil baru dari Jadwal Aksi.</div>}
      {mode === 'peta' ? (
        <>
          <PetaSemua height={460} items={titik.map((a) => ({ id: a.id, lat: a.latitude, lng: a.longitude, title: a.nama, program: a.program, sub: `${a.kota || ''}${a.jumlah_pm ? ' - ' + a.jumlah_pm + ' PM' : ''}` }))} />
          <div className="m" style={{ marginTop: 8 }}>{titik.length} dari {list.length} aset punya titik lokasi.</div>
        </>
      ) : (
        <div className="sc scy tinggi"><table>
          <thead><tr><th>Nama</th><th>Kota</th><th>Cluster</th><th>Program</th><th>PM</th><th>Beras kg/hari</th><th>PIC</th><th>Status</th><th>Tahun</th><th>Implementasi</th><th>Tahun ini / total</th><th>Dokumentasi</th><th>Peta</th></tr></thead>
          <tbody>
            {list.map((a) => (
              <Fragment key={a.id}>
                <tr style={{ cursor: 'pointer' }} onClick={() => setBuka(buka === a.id ? null : a.id)}>
                  <td>{buka === a.id ? '▾ ' : '▸ '}{a.nama}{a.dari_pengajuan && <span className="badge">baru</span>}</td>
                  <td>{a.kota}</td><td>{a.cluster}</td>
                  <td>{a.program ? <span className={`tag ${a.program}`}>{a.program}</span> : '-'}</td>
                  <td>{a.jumlah_pm ?? '-'}</td><td>{a.kg_beras_per_hari ?? '-'}</td><td>{a.pic || '-'}</td>
                  <td>{a.status === 'perlu_update' ? 'Perlu update' : a.status === 'terbaru' ? 'Terbaru' : '-'}</td>
                  <td>{a.tahun_aset || '-'}{a.tahun_pembaruan ? ` / ${a.tahun_pembaruan}` : ''}</td>
                  <td>{a.sudah_implementasi ? '✅ Sudah' : 'Belum'}</td>
                  <td>{r(a).tahunIni}× / {r(a).total}×</td>
                  <td>{a.link_dokumentasi ? <a target="_blank" rel="noreferrer" href={a.link_dokumentasi} onClick={(e) => e.stopPropagation()}>📎 Buka</a> : '-'}</td>
                  <td>{linkPeta(a) ? <a target="_blank" rel="noreferrer" href={linkPeta(a)} onClick={(e) => e.stopPropagation()}>Buka</a> : '-'}</td>
                </tr>
                {buka === a.id && (
                  <tr><td colSpan={13} style={{ whiteSpace: 'normal' }}>
                    <ProfilIsi a={a} riwayat={r(a)} ringkas />
                  </td></tr>
                )}
              </Fragment>
            ))}
            {list.length === 0 && <tr><td colSpan={13} className="m" style={{ textAlign: 'center', padding: 24 }}>Tidak ada aset yang cocok.</td></tr>}
          </tbody>
        </table></div>
      )}
    </div>
  )
}

const STATUS_PGJ = { baru: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak' }
const TAG_PGJ = { baru: 'baru', disetujui: 'ditanggapi', ditolak: 'dibaca' }

function LeaderPengajuan() {
  const { rows, err } = useLeaderData('leader_pengajuan')
  const [st, setSt] = useState(['baru'])
  const [q, setQ] = useState('')
  const [buka, setBuka] = useState(null)
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (rows || []).filter((p) => (!st.length || st.includes(p.status))
      && (!t || [p.nama_pondok, p.kota, p.jenis, p.nama_pengaju, p.organisasi].some((v) => (v || '').toLowerCase().includes(t))))
  }, [rows, st, q])
  if (err) return <div className="err card" style={{ marginTop: 14 }}>{err}</div>
  if (!rows) return <div className="card m" style={{ marginTop: 14 }}>Memuat…</div>
  const n = (s) => rows.filter((p) => p.status === s).length
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="leader-module-stats leader-pengajuan-stats">
        <button type="button" onClick={() => { setSt([]); setQ(''); setBuka(null) }}><span>Total usulan</span><b>{fmt(rows.length)}</b><small>Lihat semua</small></button>
        <button type="button" onClick={() => { setSt(['baru']); setQ(''); setBuka(null) }}><span>Menunggu</span><b>{fmt(n('baru'))}</b><small>Filter menunggu</small></button>
        <button type="button" onClick={() => { setSt(['disetujui']); setQ(''); setBuka(null) }}><span>Disetujui</span><b>{fmt(n('disetujui'))}</b><small>Filter disetujui</small></button>
        <button type="button" onClick={() => { setSt(['ditolak']); setQ(''); setBuka(null) }}><span>Ditolak</span><b>{fmt(n('ditolak'))}</b><small>Filter ditolak</small></button>
      </div>
      <div className="f" style={{ margin: 0 }}>
        <MultiSelectFilter label="Status usulan" allLabel="Semua status" options={[["baru", `Menunggu (${n('baru')})`], ["disetujui", `Disetujui (${n('disetujui')})`], ["ditolak", `Ditolak (${n('ditolak')})`]]} value={st} onChange={setSt} />
        <input placeholder="Cari pondok, kota, pengusul…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 220px' }} />
      </div>
      <div className="m" style={{ margin: '8px 0' }}>Hanya untuk dilihat. Persetujuan dilakukan PIC; nomor telepon dan dokumen santri tidak ditampilkan.</div>
      <div className="sc scy tinggi"><table>
        <thead><tr><th>Tanggal</th><th>Pondok / panti</th><th>Kota</th><th>Jenis</th><th>Program</th><th>Penghuni</th><th>Pengusul</th><th>Status</th></tr></thead>
        <tbody>
          {list.map((p) => (
            <Fragment key={p.id}>
              <tr style={{ cursor: 'pointer' }} onClick={() => setBuka(buka === p.id ? null : p.id)}>
                <td>{tglPanjang(p.dibuat_pada)}</td>
                <td>{buka === p.id ? '▾ ' : '▸ '}{p.nama_pondok}</td>
                <td>{p.kota || '-'}</td><td>{p.jenis || '-'}</td>
                <td><span className={`tag ${p.program}`}>{p.program}</span></td>
                <td>{p.jumlah_penghuni ?? '-'}</td>
                <td>{p.nama_pengaju}{p.organisasi ? ` (${p.organisasi})` : ''}</td>
                <td><span className={`tag ${TAG_PGJ[p.status] || ''}`}>{STATUS_PGJ[p.status] || p.status}</span></td>
              </tr>
              {buka === p.id && (
                <tr><td colSpan={8} style={{ whiteSpace: 'normal' }}>
                  <Rinci baris={[
                    ['Alamat pondok', p.alamat_pondok], ['Pimpinan', p.pimpinan],
                    ['Konsumsi beras (kg)', p.konsumsi_beras_kg], ['Kategori', p.kategori],
                    ['Cerita / latar belakang', p.story], ['Rekomendasi', p.rekomendasi],
                  ]} />
                  {linkPeta(p) && <div style={{ marginTop: 6 }}><a target="_blank" rel="noreferrer" href={linkPeta(p)}>Buka lokasi di peta</a></div>}
                  <Foto urls={p.foto_urls} />
                </td></tr>
              )}
            </Fragment>
          ))}
          {list.length === 0 && <tr><td colSpan={8} className="m" style={{ textAlign: 'center', padding: 24 }}>Tidak ada usulan aset.</td></tr>}
        </tbody>
      </table></div>
    </div>
  )
}

const STATUS_REKOM = [
  ['direkomendasikan', 'Direkomendasikan'], ['ditinjau', 'Sedang ditinjau'],
  ['disetujui', 'Disetujui'], ['ditugaskan', 'Ditugaskan'],
  ['terjadwal', 'Terjadwal'], ['selesai', 'Selesai'], ['ditolak', 'Tidak dipilih'],
]
const KATEGORI_REKOM = [
  ['iftar_ramadhan', 'Iftar Ramadhan'], ['sahur_ramadhan', 'Sahur Ramadhan'],
  ['hatay', 'HATAY'], ['ulang_tahun_sr', 'Ulang Tahun SR'], ['lainnya', 'Kegiatan lainnya'],
]
const labelTanggalRekom = (v) => v ? new Date(`${v}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Tanggal belum ditentukan'

function LeaderRekomendasi() {
  const { rows, err } = useLeaderData('leader_rekomendasi_kegiatan')
  const [kategori, setKategori] = useState([])
  const [status, setStatus] = useState([])
  const [q, setQ] = useState('')
  const [buka, setBuka] = useState(null)
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (rows || []).filter((r) => (!kategori.length || kategori.includes(r.kategori))
      && (!status.length || status.includes(r.status))
      && (!t || [r.nama_kegiatan, r.penanggung_jawab, r.catatan, r.kebutuhan, r.profil?.nama, r.profil?.kota, r.profil?.program]
        .some((v) => String(v || '').toLowerCase().includes(t))))
  }, [rows, kategori, status, q])
  if (err) return <div className="err card" style={{ marginTop: 14 }}>{err}</div>
  if (!rows) return <div className="card m" style={{ marginTop: 14 }}>Memuat rekomendasi kegiatan…</div>
  const n = (s) => rows.filter((r) => r.status === s).length
  return (
    <div className="card leader-rekom" style={{ marginTop: 14 }}>
      <div className="leader-rekom-head">
        <div><h2>Rekomendasi &amp; penugasan aset</h2><p className="m">Daftar aset dan usulan relawan yang direkomendasikan untuk berbagai kegiatan Sekolah Relawan. Dashboard ini hanya untuk dilihat.</p></div>
        <TombolUnduh label="⬇ Excel lengkap" onRun={() => excelRekomendasiKegiatan(list)} />
      </div>
      <div className="leader-rekom-stats">
        <button type="button" className="leader-rekom-stat" onClick={() => { setKategori([]); setStatus([]); setQ(''); setBuka(null) }}><span>Total rekomendasi</span><b>{rows.length}</b><small>Klik untuk semua</small></button>
        <button type="button" className="leader-rekom-stat" onClick={() => { setKategori([]); setStatus(['direkomendasikan','ditinjau']); setQ(''); setBuka(null) }}><span>Menunggu</span><b>{n('direkomendasikan') + n('ditinjau')}</b><small>Lihat yang menunggu</small></button>
        <button type="button" className="leader-rekom-stat" onClick={() => { setKategori([]); setStatus(['ditugaskan','terjadwal']); setQ(''); setBuka(null) }}><span>Ditugaskan</span><b>{n('ditugaskan') + n('terjadwal')}</b><small>Lihat penugasan</small></button>
        <button type="button" className="leader-rekom-stat" onClick={() => { setKategori([]); setStatus(['selesai']); setQ(''); setBuka(null) }}><span>Selesai</span><b>{n('selesai')}</b><small>Lihat yang selesai</small></button>
      </div>
      <div className="f leader-rekom-filters">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama aset, kegiatan, kota…" aria-label="Cari rekomendasi kegiatan" />
        <MultiSelectFilter label="Jenis kegiatan" allLabel="Semua kegiatan" options={KATEGORI_REKOM} value={kategori} onChange={setKategori} />
        <MultiSelectFilter label="Status" allLabel="Semua status" options={STATUS_REKOM} value={status} onChange={setStatus} />
        <span className="m">{list.length} hasil</span>
      </div>
      {list.length === 0 && <div className="m" style={{ padding: 20, textAlign: 'center' }}>Belum ada rekomendasi yang sesuai dengan filter.</div>}
      <div className="leader-rekom-list">
        {list.map((r) => {
          const p = r.profil || {}
          const open = buka === r.id
          const map = linkPeta(p)
          return (
            <article className="leader-rekom-item" key={r.id}>
              <button type="button" className="leader-rekom-main" aria-expanded={open} onClick={() => setBuka(open ? null : r.id)}>
                <span className="leader-rekom-symbol">{r.kategori === 'iftar_ramadhan' ? '🌙' : r.kategori === 'sahur_ramadhan' ? '🌅' : r.kategori === 'hatay' ? '🤝' : r.kategori === 'ulang_tahun_sr' ? '🎉' : '🌾'}</span>
                <span className="leader-rekom-copy"><b>{r.nama_kegiatan}</b><small>{p.nama || 'Sumber aset'} · {p.kota || 'Kota belum diisi'} · {p.sumber || '-'}</small></span>
                <span className={`rec-status status-${r.status}`}>{(STATUS_REKOM.find(([v]) => v === r.status) || [null, r.status])[1]}</span>
              </button>
              <div className="leader-rekom-meta"><span>{(KATEGORI_REKOM.find(([v]) => v === r.kategori) || [null, r.kategori])[1]}</span><span>{labelTanggalRekom(r.tanggal_mulai)}{r.tanggal_selesai ? ` – ${labelTanggalRekom(r.tanggal_selesai)}` : ''}</span><span>{r.jumlah_pm ?? p.jumlah_pm ?? '—'} PM</span><span>PIC: {r.penanggung_jawab || '-'}</span></div>
              {open && (
                <div className="leader-rekom-detail">
                  <Rinci baris={[
                    ['Sumber', p.sumber], ['Program asal', p.program], ['Nama aset / lembaga', p.nama],
                    ['Kota', p.kota], ['Cluster / jenis', p.cluster], ['Alamat', p.alamat], ['Pimpinan', p.pimpinan],
                    ['Penerima manfaat profil', p.jumlah_pm], ['Kebutuhan beras (kg/hari)', p.kg_beras_per_hari],
                    ['Kondisi', p.kondisi || p.keterangan], ['Kebutuhan aset', p.kebutuhan],
                    ['Story', p.story], ['Rekomendasi profil', p.rekomendasi], ['Alasan rekomendasi kegiatan', r.kebutuhan],
                    ['Catatan PIC', r.catatan], ['Prioritas', r.prioritas],
                  ]} />
                  <Foto urls={p.foto_urls || []} />
                  <div className="f" style={{ marginTop: 10 }}>
                    {map && <a href={map} target="_blank" rel="noreferrer" className="btn-line">📍 Buka lokasi</a>}
                    {p.link_dokumentasi && <a href={p.link_dokumentasi} target="_blank" rel="noreferrer" className="btn-line">📎 Folder dokumentasi</a>}
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}

function Isi({ user }) {
  const [jenis, setJenis] = useState('bulanan')
  const [off, setOff] = useState(0)
  const [profil, setProfil] = useState(undefined)
  const [tab, setTab] = useState('ringkasan')
  const per = useMemo(() => periodeDari(jenis, off), [jenis, off])
  const { d, err } = useDataPeriode(per)
  const { rows: asetL, err: errAset } = useLeaderData('leader_aset')
  const { rows: jadL, err: errJad } = useLeaderData('leader_jadwal')
  const { data: operasional, err: errOperasional } = useLeaderDataArgs('leader_operasional_detail', { p_mulai: per.mulai, p_akhir: per.akhir })
  const { data: keuangan, err: errKeuangan } = useLeaderDataArgs('leader_keuangan_detail', { p_mulai: per.mulai, p_akhir: per.akhir })

  useEffect(() => {
    supabase.rpc('profil_akses').then(({ data }) => setProfil(data || null))
  }, [user?.id])

  // Batasi halaman Leaders hanya untuk akun yang terdaftar sebagai Leaders.
  // Proteksi data utama tetap ditegakkan oleh pemeriksaan role pada RPC Supabase.
  if (profil === undefined) return <div className="wrap">Memeriksa akses akun…</div>
  if (!profil?.leader) return (
    <div className="wrap" style={{ maxWidth: 520 }}>
      <div className="card">
        <h2>Akses Dashboard Leaders tidak tersedia</h2>
        <p className="m">Akun ini tidak terdaftar sebagai Leaders. Silakan gunakan dashboard sesuai hak akses.</p>
        <div className="f">
          {profil?.pic && <Link href="/pic" className="btn-line">Buka Dashboard PIC</Link>}
          <button className="sec" onClick={() => supabase.auth.signOut()}>Keluar</button>
        </div>
      </div>
    </div>
  )

  // Unduh laporan (hanya membaca): isinya persis data yang tampil di dashboard ini.
  const unduh = d && asetL && jadL ? (
    <>
      <TombolUnduh className="" label="⬇ PowerPoint (.pptx)" onRun={() => unduhPptLeaders({ jenis, per, d, aset: asetL, jadwal: jadL })} />
      <TombolUnduh className="" label="⬇ Excel (.xlsx)" onRun={() => unduhExcelLeaders({ jenis, per, d, aset: asetL, jadwal: jadL })} />
    </>
  ) : <span className="m">Menunggu data selesai dimuat…</span>

  return (
    <div className="wrap">
      <div className="hero">
        <div>
          <h1>Dashboard Leaders</h1>
          <div>Program Pangan - Sekolah Relawan (BUYD &amp; FFC)</div>
          <div className="hd">{profil?.nama ? `${profil.nama} · ` : ''}{user?.email}</div>
        </div>
        <div className="f" style={{ margin: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {profil?.pic && <Link href="/pic" className="btn-line">Buka Dashboard PIC →</Link>}
          <button onClick={() => supabase.auth.signOut()}>Keluar</button>
        </div>
      </div>

      <div className="leaders-tabs-wrap">
        <div className="leaders-tabs" role="tablist" aria-label="Bagian Dashboard Leaders">
          {[['ringkasan', '📊 Ringkasan'], ['aset', '🏠 Data Aset'], ['pengajuan', '📝 Usulan Aset'], ['rekomendasi', '🌾 Rekomendasi'], ['jadwal', '🗓 Jadwal Aksi'], ['operasional', '🧰 Operasional'], ['keuangan', '💰 RAB & LPD']].map(([v, l]) => (
            <button type="button" role="tab" aria-selected={tab === v} key={v} className={tab === v ? 'active' : ''} onClick={() => setTab(v)}>{l}</button>
          ))}
        </div>
      </div>

      {tab === 'jadwal' && <LeaderJadwal />}
      {tab === 'aset' && <LeaderAset />}
      {tab === 'pengajuan' && <LeaderPengajuan />}
      {tab === 'rekomendasi' && <LeaderRekomendasi />}
      {tab === 'operasional' && <LeaderOperasional periode={per} data={operasional} err={errOperasional} />}
      {tab === 'keuangan' && <LeaderKeuangan periode={per} data={keuangan} err={errKeuangan} />}

      {tab === 'ringkasan' && (
        <DashboardTerpadu mode="leader" jenis={jenis} onJenis={(v) => { setJenis(v); setOff(0) }} off={off} onOff={setOff}
          per={per} d={d} err={err} aset={asetL} jadwal={jadL} operasional={operasional} errSumber={[errAset, errJad, errOperasional].filter(Boolean).join(' · ')} unduh={unduh} />
      )}

      <Komentar profil={profil} periode={tab === 'ringkasan' ? per.label : null} />
    </div>
  )
}

export default function Leaders() {
  const [ses, setSes] = useState(undefined)
  // aksen warna biru khusus leaders (berbeda dari PIC yang hijau); dipasang di body agar jendela dan dropdown ikut
  useEffect(() => { document.body.classList.add('tema-leader'); return () => document.body.classList.remove('tema-leader') }, [])
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSes(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSes(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (ses === undefined) return <div className="wrap">Memuat…</div>
  if (!ses) return <Login />
  return <Isi user={ses.user} />
}
