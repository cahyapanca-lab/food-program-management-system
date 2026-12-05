'use client'
import { useMemo, useState } from 'react'
import MultiSelectFilter from '@/components/MultiSelectFilter'

const fmt = (v) => Number(v || 0).toLocaleString('id-ID')
const rp = (v) => `Rp ${fmt(v)}`
const tgl = (v) => v ? new Date(`${v}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const TAB = [['tugas','To-do'],['alat','Stok alat'],['kolaborasi','Mitra'],['dana','Penggunaan dana']]

export default function LeaderOperasional({ periode, data, err }) {
  const [tab, setTab] = useState('tugas')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState([])
  const [buka, setBuka] = useState(null)

  const rows = data?.[tab] || []
  const options = tab === 'tugas' ? [['todo','To-do'],['proses','Dikerjakan'],['menunggu','Menunggu'],['selesai','Selesai']]
    : tab === 'kolaborasi' || tab === 'dana' ? [...new Set(rows.map((r) => r.program || 'Umum'))].map((v) => [v,v])
      : [['aman','Aman'],['perhatian','Perlu perhatian'],['belum','Belum dicek']]
  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    return rows.filter((r) => {
      const statusAlat = !r.tanggal ? 'belum' : (Number(r.rusak || 0) + Number(r.hilang || 0) > 0 || (r.standar != null && Number(r.baik || 0) < Number(r.standar)) ? 'perhatian' : 'aman')
      const status = tab === 'alat' ? statusAlat : (tab === 'kolaborasi' || tab === 'dana' ? (r.program || 'Umum') : r.status)
      const hay = [r.judul,r.nama, r.pj,r.penanggung_jawab,r.mitra,r.uraian,r.deskripsi,r.kategori,r.lokasi,r.aset_nama,r.jadwal_lokasi].join(' ').toLowerCase()
      return (!filter.length || filter.includes(status)) && (!term || hay.includes(term))
    })
  }, [rows, q, filter, tab])

  if (err) return <div className="card err" style={{ marginTop: 14 }}>{err}</div>
  if (!data) return <div className="card m" style={{ marginTop: 14 }}>Memuat data operasional…</div>

  const alatPerhatian = (data.alat || []).filter((r) => Number(r.rusak || 0) + Number(r.hilang || 0) > 0 || (r.standar != null && Number(r.baik || 0) < Number(r.standar))).length
  return (
    <div className="card leader-module" style={{ marginTop: 14 }}>
      <div className="leader-module-head">
        <div><h2>Operasional &amp; dukungan program</h2><p className="m">Data baca-saja untuk Leaders · {periode.label}</p></div>
      </div>
      <div className="leader-module-stats">
        <button type="button" onClick={() => { setTab('tugas'); setFilter(['todo','proses','menunggu','selesai']); setQ(''); setBuka(null) }}><span>Total to-do</span><b>{fmt(data.tugas?.length)}</b></button>
        <button type="button" onClick={() => { setTab('alat'); setFilter(['perhatian']); setQ(''); setBuka(null) }}><span>Stok perlu perhatian</span><b>{fmt(alatPerhatian)}</b></button>
        <button type="button" onClick={() => { setTab('kolaborasi'); setFilter([]); setQ(''); setBuka(null) }}><span>Kolaborasi mitra</span><b>{fmt(data.kolaborasi?.length)}</b></button>
        <button type="button" onClick={() => { setTab('dana'); setFilter([]); setQ(''); setBuka(null) }}><span>Transaksi dana</span><b>{fmt(data.dana?.length)}</b></button>
      </div>
      <div className="leader-module-tabs" role="tablist" aria-label="Jenis data operasional">
        {TAB.map(([v,l]) => <button type="button" role="tab" aria-selected={tab===v} className={tab===v?'active':''} key={v} onClick={() => { setTab(v); setFilter([]); setBuka(null) }}>{l}</button>)}
      </div>
      <div className="leader-module-filters">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari data…" aria-label="Cari data operasional" />
        <MultiSelectFilter label={tab === 'alat' ? 'Kondisi stok' : tab === 'tugas' ? 'Status' : 'Program'} allLabel="Semua" options={options} value={filter} onChange={setFilter} />
        <span className="m">{list.length} dari {rows.length} data</span>
      </div>
      <div className="leader-module-list">
        {list.map((r) => {
          const id = `${tab}-${r.id}`
          const open = buka === id
          const title = tab === 'tugas' ? r.judul : tab === 'alat' ? r.nama : tab === 'kolaborasi' ? r.mitra : r.uraian
          const meta = tab === 'tugas' ? `${r.status} · ${r.prioritas} · ${r.pj || 'Tanpa PJ'}`
            : tab === 'alat' ? `${r.lokasi || '-'} · ${r.kategori || 'Tanpa kategori'}`
              : `${r.program || 'Umum'} · ${tgl(r.tanggal)}`
          const value = tab === 'kolaborasi' ? rp(r.nilai) : tab === 'dana' ? rp(r.jumlah) : null
          return (
            <article className="leader-module-item" key={id}>
              <button type="button" className="leader-module-row" onClick={() => setBuka(open ? null : id)} aria-expanded={open}>
                <span><b>{title || 'Tanpa judul'}</b><small>{meta}</small></span>
                {value && <strong>{value}</strong>}
                <span className="leader-chevron">{open ? '−' : '+'}</span>
              </button>
              {open && <div className="leader-module-detail">
                {tab === 'tugas' && <dl className="dl"><dt>Deskripsi</dt><dd>{r.deskripsi || '—'}</dd><dt>Tenggat</dt><dd>{tgl(r.tenggat)}</dd><dt>Aset</dt><dd>{r.aset_nama || '—'}</dd><dt>Jadwal terkait</dt><dd>{r.jadwal_lokasi ? `${r.jadwal_lokasi} · ${tgl(r.jadwal_tanggal)}` : '—'}</dd></dl>}
                {tab === 'alat' && <dl className="dl"><dt>Jumlah standar</dt><dd>{r.standar ?? '—'} {r.satuan || ''}</dd><dt>Baik</dt><dd>{r.baik ?? 'Belum dicek'}</dd><dt>Rusak</dt><dd>{r.rusak ?? '—'}</dd><dt>Hilang</dt><dd>{r.hilang ?? '—'}</dd><dt>Tanggal cek</dt><dd>{tgl(r.tanggal)}</dd><dt>Petugas</dt><dd>{r.petugas || '—'}</dd><dt>Catatan</dt><dd>{r.catatan || '—'}</dd></dl>}
                {tab === 'kolaborasi' && <dl className="dl"><dt>Jenis</dt><dd>{r.jenis || '—'}</dd><dt>Program</dt><dd>{r.program || 'Umum'}</dd><dt>Tanggal</dt><dd>{tgl(r.tanggal)}</dd><dt>Deskripsi</dt><dd>{r.deskripsi || '—'}</dd></dl>}
                {tab === 'dana' && <dl className="dl"><dt>Sumber</dt><dd>{r.sumber || '—'}</dd><dt>Kategori</dt><dd>{r.kategori || 'Lainnya'}</dd><dt>Program</dt><dd>{r.program || 'Umum'}</dd><dt>Tanggal</dt><dd>{tgl(r.tanggal)}</dd><dt>Uraian</dt><dd>{r.uraian || '—'}</dd><dt>Nominal</dt><dd>{rp(r.jumlah)}</dd></dl>}
              </div>}
            </article>
          )
        })}
        {!list.length && <div className="leader-module-empty">Tidak ada data yang sesuai dengan pencarian atau filter.</div>}
      </div>
    </div>
  )
}
