'use client'
import { useMemo, useState } from 'react'
import MultiSelectFilter from '@/components/MultiSelectFilter'
import GoogleSheetsConnect from '@/components/GoogleSheetsConnect'

const fmt = (v) => Number(v || 0).toLocaleString('id-ID')
const rp = (v) => `Rp ${fmt(v)}`
const tgl = (v) => v ? new Date(`${v}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export default function LeaderKeuangan({ periode, data, err }) {
  const [tab, setTab] = useState('rab')
  const [program, setProgram] = useState([])
  const [status, setStatus] = useState([])
  const [q, setQ] = useState('')
  const [buka, setBuka] = useState(null)

  const rows = tab === 'rab' ? (data?.rab || []) : (data?.lpd || [])
  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    return rows.filter((r) => (!program.length || program.includes(r.program)) && (!status.length || status.includes(r.status))
      && (!term || [r.judul,r.lokasi,r.no_lpd,r.kegiatan,r.program,r.template_nama].join(' ').toLowerCase().includes(term)))
  }, [rows, program, status, q])
  if (err) return <div className="card err" style={{ marginTop: 14 }}>{err}</div>
  if (!data) return <div className="card m" style={{ marginTop: 14 }}>Memuat RAB dan LPD…</div>
  const totalRab = (data.rab || []).reduce((n, r) => n + Number(r.total_anggaran || 0), 0)
  const totalLpd = (data.lpd || []).reduce((n, r) => n + Number(r.total_realisasi || 0), 0)
  const docsFinal = (data.lpd || []).filter((r) => r.status === 'final').length

  return (
    <div className="card leader-module" style={{ marginTop: 14 }}>
      <div className="leader-module-head"><div><h2>Anggaran &amp; pertanggungjawaban</h2><p className="m">RAB dan LPD hanya dapat dilihat oleh Leaders · {periode.label}</p></div></div>
      <GoogleSheetsConnect />
      <div className="leader-module-stats finance-stats">
        <button type="button" onClick={() => { setTab('rab'); setProgram([]); setStatus([]); setQ(''); setBuka(null) }}><span>Dokumen RAB</span><b>{fmt(data.rab?.length)}</b><small>{rp(totalRab)} total rencana</small></button>
        <button type="button" onClick={() => { setTab('lpd'); setProgram([]); setStatus([]); setQ(''); setBuka(null) }}><span>Dokumen LPD</span><b>{fmt(data.lpd?.length)}</b><small>{fmt(docsFinal)} final</small></button>
        <button type="button" onClick={() => { setTab('lpd'); setProgram([]); setStatus([]); setQ(''); setBuka(null) }}><span>Realisasi LPD</span><b>{rp(totalLpd)}</b><small>Transaksi periode terpilih</small></button>
      </div>
      <div className="leader-module-tabs" role="tablist" aria-label="Dokumen keuangan">
        <button type="button" role="tab" aria-selected={tab==='rab'} className={tab==='rab'?'active':''} onClick={() => { setTab('rab'); setProgram([]); setStatus([]); setQ(''); setBuka(null) }}>RAB</button>
        <button type="button" role="tab" aria-selected={tab==='lpd'} className={tab==='lpd'?'active':''} onClick={() => { setTab('lpd'); setProgram([]); setStatus([]); setQ(''); setBuka(null) }}>LPD</button>
      </div>
      <div className="leader-module-filters">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'rab' ? 'Cari judul RAB, lokasi…' : 'Cari nomor LPD, kegiatan…'} aria-label="Cari dokumen" />
        <MultiSelectFilter label="Program" allLabel="Semua program" options={[['FFC','FFC'],['BUYD','BUYD']]} value={program} onChange={setProgram} />
        <MultiSelectFilter label="Status" allLabel="Semua status" options={tab === 'rab' ? [['draft','Draft'],['diperiksa','Diperiksa'],['disetujui','Disetujui'],['final','Final']] : [['draft','Draft'],['final','Final']]} value={status} onChange={setStatus} />
        <span className="m">{list.length} dokumen</span>
      </div>
      <div className="leader-module-list">
        {list.map((r) => {
          const id = `${tab}-${r.id}`
          const open = buka === id
          const title = tab === 'rab' ? r.judul : `${r.no_lpd} · ${r.kegiatan}`
          const meta = tab === 'rab' ? `${r.program} · ${tgl(r.periode_mulai)} – ${tgl(r.periode_akhir)} · Revisi ${r.revisi || 1}` : `${r.program} · ${tgl(r.tanggal)} · ${fmt(r.jumlah_pm)} PM · Revisi ${r.revisi || 1}`
          const value = tab === 'rab' ? rp(r.total_anggaran) : rp(r.total_realisasi)
          return (
            <article className="leader-module-item" key={id}>
              <button type="button" className="leader-module-row" onClick={() => setBuka(open ? null : id)} aria-expanded={open}>
                <span><b>{title}</b><small>{meta}</small><small>Template: {r.template_nama || 'Versi lama'} {r.template_versi ? `· v${r.template_versi}` : ''}</small></span>
                <strong>{value}</strong><span className={`rec-status status-${r.status}`}>{r.status}</span><span className="leader-chevron">{open ? '−' : '+'}</span>
              </button>
              {open && <div className="leader-module-detail">
                {tab === 'rab' ? (
                  <>
                    <dl className="dl"><dt>Lokasi</dt><dd>{r.lokasi || '—'}</dd><dt>Sumber dana</dt><dd>{r.sumber_dana || '—'}</dd><dt>Nilai SPT</dt><dd>{rp(r.nilai_spt)}</dd><dt>Total RAB</dt><dd>{rp(r.total_anggaran)}</dd><dt>Perlu ditinjau</dt><dd>{r.butuh_tinjau ? 'Ya' : 'Tidak'}</dd></dl>
                    <GoogleSheetsConnect rabId={r.id} rabTitle={r.judul} />
                    <h3>Rincian anggaran</h3>
                    <div className="sc"><table><thead><tr><th>Jenis</th><th>Uraian</th><th>Tanggal</th><th>Qty</th><th>PM</th><th>Harga satuan</th><th>Jumlah</th></tr></thead><tbody>
                      {(r.items || []).map((i) => <tr key={i.id}><td>{i.jenis}</td><td>{i.uraian}</td><td>{tgl(i.tanggal)}</td><td>{fmt(i.qty)} {i.satuan || ''} × {fmt(i.frekuensi)}</td><td>{fmt(i.jumlah_pm)}</td><td>{rp(i.harga_satuan)}</td><td>{rp(i.jumlah)}</td></tr>)}
                    </tbody></table></div>
                  </>
                ) : (
                  <>
                    <dl className="dl"><dt>Divisi</dt><dd>{r.divisi || '—'}</dd><dt>Penerima manfaat</dt><dd>{fmt(r.jumlah_pm)}</dd><dt>Dana Bank</dt><dd>{rp(r.dana_bank)}</dd><dt>Dana Petty Cash</dt><dd>{rp(r.dana_petty_cash)}</dd><dt>Total realisasi</dt><dd>{rp(r.total_realisasi)}</dd><dt>RAB terhubung</dt><dd>{r.rab_id || '—'}</dd><dt>Jadwal terkait</dt><dd>{r.jadwal_id || '—'}</dd></dl>
                    <h3>Rincian transaksi</h3>
                    <div className="sc"><table><thead><tr><th>Kanal</th><th>Tanggal</th><th>Deskripsi</th><th>Nominal</th></tr></thead><tbody>
                      {(r.transaksi || []).map((i) => <tr key={i.id}><td>{i.kanal === 'bank' ? 'Bank' : 'Petty Cash'}</td><td>{tgl(i.tanggal)}</td><td>{i.deskripsi}</td><td>{rp(i.jumlah)}</td></tr>)}
                    </tbody></table></div>
                  </>
                )}
              </div>}
            </article>
          )
        })}
        {!list.length && <div className="leader-module-empty">Tidak ada dokumen yang sesuai dengan periode, pencarian, atau filter.</div>}
      </div>
    </div>
  )
}
