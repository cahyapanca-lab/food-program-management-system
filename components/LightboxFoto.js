'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'

const tgl = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

// Penampil foto layar penuh untuk SEMUA galeri foto (kontainer .thumbs / .gal): klik foto -> tampil besar, geser/panah untuk berikutnya/sebelumnya.
// Di area PIC ada tombol untuk menambahkan foto ke dokumentasi sebuah jadwal aksi. Dipasang sekali di layout.
export default function LightboxFoto() {
  const [v, setV] = useState(null) // { urls, i }
  const [panel, setPanel] = useState(false)
  const [jadwal, setJadwal] = useState(null)
  const [pilih, setPilih] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const sentuh = useRef(null)
  const pic = typeof window !== 'undefined' && window.location.pathname.startsWith('/pic')

  useEffect(() => {
    const klik = (e) => {
      const img = e.target.closest?.('.thumbs img, .gal img')
      if (!img || e.target.closest('button')) return
      const kontainer = img.closest('.thumbs, .gal')
      const urls = [...new Set([...kontainer.querySelectorAll('img')].map((x) => x.currentSrc || x.src).filter(Boolean))]
      const i = Math.max(0, urls.indexOf(img.currentSrc || img.src))
      e.preventDefault(); e.stopPropagation()
      setPanel(false); setInfo(''); setV({ urls, i })
    }
    document.addEventListener('click', klik, true)
    return () => document.removeEventListener('click', klik, true)
  }, [])

  const geser = useCallback((d) => setV((x) => (x ? { ...x, i: (x.i + d + x.urls.length) % x.urls.length } : x)), [])
  const tutup = useCallback(() => { setV(null); setPanel(false) }, [])
  useEffect(() => {
    if (!v) return
    const k = (e) => {
      if (e.target.closest?.('.ddc')) return
      if (e.key === 'Escape') tutup()
      else if (e.key === 'ArrowRight') geser(1)
      else if (e.key === 'ArrowLeft') geser(-1)
    }
    document.addEventListener('keydown', k)
    const lama = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = lama }
  }, [v, geser, tutup])
  // muat foto sebelah lebih dulu agar next/back terasa instan
  useEffect(() => { if (v) [1, -1].forEach((d) => { const im = new Image(); im.src = v.urls[(v.i + d + v.urls.length) % v.urls.length] }) }, [v])

  async function bukaPanel() {
    setPanel(true); setInfo('')
    if (jadwal) return
    const { data, error } = await supabase.from('jadwal_aksi').select('id,tanggal,lokasi,kota,program,status_aksi,foto_dokumentasi').order('tanggal', { ascending: false }).limit(400)
    if (error) return setInfo('Gagal memuat jadwal: ' + error.message)
    setJadwal(data || [])
  }
  async function tambah() {
    const j = jadwal.find((x) => String(x.id) === pilih)
    if (!j) return setInfo('Pilih jadwal aksinya dulu.')
    const url = v.urls[v.i]
    const ada = j.foto_dokumentasi || []
    if (ada.includes(url)) return setInfo('Foto ini sudah ada di dokumentasi jadwal tersebut.')
    if (ada.length >= 10) return setInfo('Dokumentasi jadwal itu sudah 10 foto (maksimal).')
    setBusy(true)
    const baru = [...ada, url]
    const { error } = await supabase.from('jadwal_aksi').update({ foto_dokumentasi: baru }).eq('id', j.id)
    setBusy(false)
    if (error) return setInfo('Gagal menambahkan: ' + error.message)
    setJadwal((L) => L.map((x) => (x.id === j.id ? { ...x, foto_dokumentasi: baru } : x)))
    setInfo(`✅ Ditambahkan ke ${j.lokasi} (${tgl(j.tanggal)}), ${baru.length}/10 foto.`)
  }

  if (!v) return null
  const url = v.urls[v.i]
  return (
    <div className="fxv" role="dialog" aria-modal="true" aria-label="Penampil foto" onClick={tutup}
      onTouchStart={(e) => { sentuh.current = e.touches[0].clientX }}
      onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - (sentuh.current ?? 0); if (Math.abs(d) > 50) geser(d < 0 ? 1 : -1); sentuh.current = null }}>
      <div className="fxv-top" onClick={(e) => e.stopPropagation()}>
        <span>{v.i + 1} / {v.urls.length}</span>
        <span className="fxv-aksi">
          {pic && <button type="button" onClick={bukaPanel}>＋ Jadwal aksi</button>}
          <a href={url} target="_blank" rel="noreferrer">Buka asli ↗</a>
          <button type="button" onClick={tutup} aria-label="Tutup">✕</button>
        </span>
      </div>
      {v.urls.length > 1 && <button type="button" className="fxv-nav kiri" onClick={(e) => { e.stopPropagation(); geser(-1) }} aria-label="Foto sebelumnya">‹</button>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={`Foto ${v.i + 1} dari ${v.urls.length}`} className="fxv-img" onClick={(e) => e.stopPropagation()} />
      {v.urls.length > 1 && <button type="button" className="fxv-nav kanan" onClick={(e) => { e.stopPropagation(); geser(1) }} aria-label="Foto berikutnya">›</button>}
      {v.urls.length > 1 && (
        <div className="fxv-strip" onClick={(e) => e.stopPropagation()}>
          {v.urls.map((u, n) => <img key={u} src={u} alt="" className={n === v.i ? 'on' : ''} onClick={() => setV({ ...v, i: n })} />)}
        </div>
      )}
      {panel && (
        <div className="fxv-panel" onClick={(e) => e.stopPropagation()}>
          <b>Tambahkan foto ini ke jadwal aksi</b>
          {!jadwal ? <div className="m">{info || 'Memuat jadwal…'}</div> : (
            <>
              <select value={pilih} onChange={(e) => { setPilih(e.target.value); setInfo('') }} aria-label="Pilih jadwal aksi">
                <option value="">- pilih jadwal aksi -</option>
                {jadwal.map((j) => <option key={j.id} value={j.id}>{tgl(j.tanggal)} · {j.lokasi} ({j.program}{j.status_aksi === 'terlaksana' ? ', terlaksana' : ''}) · {(j.foto_dokumentasi || []).length} foto</option>)}
              </select>
              <div className="f" style={{ margin: '8px 0 0' }}>
                <button type="button" disabled={busy || !pilih} onClick={tambah}>{busy ? 'Menambahkan…' : 'Tambahkan'}</button>
                <button type="button" className="sec" onClick={() => setPanel(false)}>Tutup</button>
              </div>
              {info && <div className="m" style={{ marginTop: 6 }}>{info}</div>}
            </>
          )}
        </div>
      )}
    </div>
  )
}
