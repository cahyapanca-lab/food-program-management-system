'use client'
import { useEffect, useState } from 'react'
import { ambilPrefWa, simpanPrefWa, pesanLaporan, linkLaporanWa } from '@/lib/wa'
import { waNumber } from '@/lib/util'

// Blok "Kirim ke WhatsApp" di dalam form laporan implementasi.
// Nomor tujuan bisa diubah kapan saja dan diingat di browser ini. "Otomatis" = WhatsApp langsung terbuka setelah laporan disimpan.
export default function WaKirim({ j }) {
  const [nomor, setNomor] = useState('')
  const [auto, setAuto] = useState(true)
  const [riwayat, setRiwayat] = useState([])
  useEffect(() => { const p = ambilPrefWa(); setNomor(p.nomor); setAuto(p.auto); setRiwayat(p.riwayat) }, [])
  const valid = !!waNumber(nomor)
  const ubahNomor = (v) => { setNomor(v); simpanPrefWa({ nomor: v }) }
  const ubahAuto = (v) => { setAuto(v); simpanPrefWa({ auto: v }) }
  const kirim = () => { const u = linkLaporanWa(nomor, j); if (u) { simpanPrefWa({ nomor }); window.open(u, '_blank') } }
  return (
    <div className="card" style={{ margin: '10px 0', background: 'var(--a2)' }}>
      <h3 style={{ marginTop: 0 }}>💬 Kirim laporan ke WhatsApp</h3>
      <label style={{ marginTop: 0 }}>Nomor WhatsApp tujuan
        <input value={nomor} onChange={(e) => ubahNomor(e.target.value)} list="wa-riwayat" inputMode="tel" placeholder="08xxxxxxxxxx atau 628xxxxxxxxxx" />
      </label>
      <datalist id="wa-riwayat">{riwayat.map((n) => <option key={n} value={n} />)}</datalist>
      <div className="m">{nomor ? (valid ? `Akan dikirim ke wa.me/${waNumber(nomor)}` : 'Nomor belum valid') : 'Isi nomor untuk mengaktifkan pengiriman. Nomor diingat di browser ini.'}</div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--t)' }}>
        <input type="checkbox" checked={auto} onChange={(e) => ubahAuto(e.target.checked)} /> Buka WhatsApp otomatis setelah laporan disimpan
      </label>
      <div className="f" style={{ marginBottom: 0 }}>
        <button type="button" className="sec" disabled={!valid} onClick={kirim}>Kirim sekarang</button>
      </div>
      <details style={{ marginTop: 6 }}><summary className="m" style={{ cursor: 'pointer' }}>Lihat isi pesan</summary>
        <pre style={{ whiteSpace: 'pre-wrap', font: 'inherit', fontSize: 13, margin: '6px 0 0' }}>{pesanLaporan(j)}</pre>
      </details>
    </div>
  )
}
