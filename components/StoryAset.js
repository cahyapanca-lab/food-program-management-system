'use client'
import { useEffect, useMemo, useState } from 'react'
import { bangunRiwayat, KOSONG } from '@/lib/riwayat'
import { IkonTutup } from '@/components/Ikon'
import { fmt, iso } from '@/lib/util'

const tgl = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-')
const cerita = (e) => (e.story || e.keterangan || '').trim()

function lalu(s, hari) {
  const d = Math.round((new Date(`${hari}T00:00:00`) - new Date(`${s}T00:00:00`)) / 86400000)
  if (d <= 0) return 'hari ini'
  if (d < 31) return `${d} hari lalu`
  if (d < 365) return `${Math.floor(d / 30)} bulan lalu`
  return `${Math.floor(d / 365)} tahun lalu`
}

function Detail({ a, r, tutup }) {
  useEffect(() => {
    const k = (ev) => ev.key === 'Escape' && tutup()
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [tutup])
  return (
    <div className="modal" onClick={tutup}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Story ${a.nama}`}>
        <div className="f" style={{ justifyContent: 'space-between', alignItems: 'flex-start', margin: 0 }}>
          <div>
            {a.program && <span className={`tag ${a.program}`}>{a.program}</span>}
            <h2 style={{ margin: '6px 0 0' }}>{a.nama}</h2>
            <div className="m">{[a.kota, a.cluster].filter(Boolean).join(' · ')}</div>
          </div>
          <button type="button" className="ib" onClick={tutup} aria-label="Tutup"><IkonTutup /></button>
        </div>
        {a.story && <div style={{ margin: '10px 0', whiteSpace: 'pre-wrap' }}><b>Tentang aset</b><br />{a.story}</div>}
        {a.link_dokumentasi && <div><a href={a.link_dokumentasi} target="_blank" rel="noreferrer">📎 Dokumentasi aset ↗</a></div>}
        <h3 style={{ marginTop: 14 }}>Perjalanan aksi ({r.total}×)</h3>
        {r.list.length === 0 && <div className="m">Belum ada aksi tercatat di aset ini.</div>}
        {r.list.map((e) => (
          <div className="tl" key={e.key}>
            <b>{tgl(e.tanggal)}</b> {e.program && <span className={`tag ${e.program}`}>{e.program}</span>}
            <div className="m">{[e.pm != null && `${fmt(e.pm)} penerima manfaat`, e.bantuan != null && `${fmt(e.bantuan)} ${e.satuan || ''}`.trim(), e.relawan && `Relawan: ${e.relawan}`].filter(Boolean).join(' · ')}</div>
            {cerita(e) && <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{cerita(e)}</div>}
            {e.link && <div><a href={e.link} target="_blank" rel="noreferrer">📎 Link dokumentasi ↗</a></div>}
            {e.foto.length > 0 && <div className="thumbs">{e.foto.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`dokumentasi ${i + 1}`} loading="lazy" /></a>)}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

// Halaman Story Aset (PIC dan Leaders, hanya lihat): story, dokumentasi, aksi terakhir, dan jumlah aksi 1 bulan / 6 bulan / 1 tahun terakhir.
export default function StoryAset({ aset, jadwal, impl, aksiExtra }) {
  const [q, setQ] = useState('')
  const [prog, setProg] = useState('')
  const [urut, setUrut] = useState('terakhir')
  const [hanyaStory, setHanyaStory] = useState(false)
  const [maks, setMaks] = useState(24)
  const [sel, setSel] = useState(null)
  const hari = iso(new Date())
  const rw = useMemo(() => bangunRiwayat(aset, jadwal, impl), [aset, jadwal, impl])
  const data = useMemo(() => {
    const n = new Date()
    const b1 = iso(new Date(n.getFullYear(), n.getMonth() - 1, n.getDate()))
    const b6 = iso(new Date(n.getFullYear(), n.getMonth() - 6, n.getDate()))
    const b12 = iso(new Date(n.getFullYear() - 1, n.getMonth(), n.getDate()))
    return aset.map((a) => {
      const r = rw.get(a.id) || KOSONG
      const cnt = (dari) => r.list.filter((e) => e.tanggal >= dari && e.tanggal <= hari).length
      const terbaruCerita = r.list.find((e) => cerita(e))
      const foto = r.list.flatMap((e) => e.foto)
      return { a, r, c1: cnt(b1), c6: cnt(b6), c12: cnt(b12), terbaruCerita, foto: foto.length ? foto : (a.foto_urls || []), fotoAset: !foto.length }
    })
  }, [aset, rw, hari])

  const list = useMemo(() => {
    const kw = q.trim().toLowerCase()
    const L = data.filter((d) => (!prog || d.a.program === prog) && (!hanyaStory || d.terbaruCerita || d.a.story)
      && (!kw || `${d.a.nama} ${d.a.kota} ${d.a.cluster}`.toLowerCase().includes(kw)))
    const T = (d) => d.r.terakhir || ''
    return L.sort((x, y) => (urut === 'aktif' ? y.c6 - x.c6 || y.c12 - x.c12 || T(y).localeCompare(T(x))
      : urut === 'lama' ? (T(x) || '9999').localeCompare(T(y) || '9999')
      : urut === 'nama' ? String(x.a.nama).localeCompare(String(y.a.nama), 'id')
      : T(y).localeCompare(T(x))) || x.a.id - y.a.id)
  }, [data, q, prog, urut, hanyaStory])

  const aktif1 = data.filter((d) => d.c1 > 0).length
  const aktif6 = data.filter((d) => d.c6 > 0).length
  const aktif12 = data.filter((d) => d.c12 > 0).length
  const adaFilter = q || prog || hanyaStory || urut !== 'terakhir'

  return (
    <div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}>
        <div className="card kpi"><b>{data.length}</b><span>Total aset</span></div>
        <div className="card kpi"><b>{aktif1}</b><span>Ada aksi 1 bulan terakhir</span></div>
        <div className="card kpi"><b>{aktif6}</b><span>Ada aksi 6 bulan terakhir</span></div>
        <div className="card kpi"><b>{aktif12}</b><span>Ada aksi 1 tahun terakhir</span></div>
      </div>
      <div className="f" style={{ marginTop: 14 }}>
        <input value={q} onChange={(e) => { setQ(e.target.value); setMaks(24) }} placeholder="Cari nama aset / kota…" style={{ flex: '1 1 200px' }} />
        <select value={prog} onChange={(e) => { setProg(e.target.value); setMaks(24) }}><option value="">Semua program</option><option>FFC</option><option>BUYD</option></select>
        <select value={urut} onChange={(e) => setUrut(e.target.value)} aria-label="Urutkan">
          <option value="terakhir">Aksi terakhir terbaru</option><option value="aktif">Paling aktif (6 bulan)</option>
          <option value="lama">Paling lama tidak ada aksi</option><option value="nama">Nama A-Z</option>
        </select>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--t)' }}><input type="checkbox" checked={hanyaStory} onChange={(e) => setHanyaStory(e.target.checked)} /> Hanya yang punya story</label>
        {adaFilter && <button type="button" className="sec" onClick={() => { setQ(''); setProg(''); setUrut('terakhir'); setHanyaStory(false) }}>Reset</button>}
        {aksiExtra}
      </div>
      <div className="m">{list.length} aset ditampilkan · hitungan aksi berjalan mundur dari hari ini (1 bulan, 6 bulan, 1 tahun terakhir).</div>

      <div className="sgrid">
        {list.slice(0, maks).map(({ a, r, c1, c6, c12, terbaruCerita, foto, fotoAset }) => (
          <div className="card" key={a.id}>
            <div className="f" style={{ justifyContent: 'space-between', margin: 0, alignItems: 'flex-start' }}>
              <b style={{ wordBreak: 'break-word' }}>{a.nama}</b>
              {a.program && <span className={`tag ${a.program}`}>{a.program}</span>}
            </div>
            <div className="m">{[a.kota, a.cluster].filter(Boolean).join(' · ')}</div>
            <div style={{ marginTop: 6, fontSize: 13 }}>
              {r.terakhir ? <>🗓 Aksi terakhir: <b>{tgl(r.terakhir)}</b> <span className="m">({lalu(r.terakhir, hari)})</span></> : <span className="m">🗓 Belum ada aksi tercatat</span>}
            </div>
            <div className="pill3">
              <div><b>{c1}×</b><span>1 bulan</span></div>
              <div><b>{c6}×</b><span>6 bulan</span></div>
              <div><b>{c12}×</b><span>1 tahun</span></div>
            </div>
            {(terbaruCerita || a.story) ? (
              <div className="story-q">“{terbaruCerita ? cerita(terbaruCerita) : a.story}”</div>
            ) : <div className="m" style={{ margin: '6px 0' }}>Belum ada story.</div>}
            {foto.length > 0 && (
              <div className="thumbs">
                {foto.slice(0, 4).map((u, i) => <a key={u + i} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`dokumentasi ${a.nama}`} loading="lazy" /></a>)}
              </div>
            )}
            {fotoAset && foto.length > 0 && <div className="m" style={{ fontSize: 11 }}>Foto profil aset</div>}
            <div className="f" style={{ margin: '10px 0 0', marginTop: 'auto', paddingTop: 10 }}>
              <button type="button" onClick={() => setSel(a)}>Buka cerita lengkap</button>
              {(r.list.find((e) => e.link)?.link || a.link_dokumentasi) && <a href={r.list.find((e) => e.link)?.link || a.link_dokumentasi} target="_blank" rel="noreferrer" className="btn-line">📎 Dokumentasi</a>}
            </div>
          </div>
        ))}
      </div>
      {list.length === 0 && <div className="m" style={{ marginTop: 12 }}>Tidak ada aset yang cocok.</div>}
      {list.length > maks && <div className="f" style={{ justifyContent: 'center' }}><button type="button" className="sec" onClick={() => setMaks(maks + 24)}>Tampilkan 24 lagi ({list.length - maks} tersisa)</button></div>}
      {sel && <Detail a={sel} r={rw.get(sel.id) || KOSONG} tutup={() => setSel(null)} />}
    </div>
  )
}
