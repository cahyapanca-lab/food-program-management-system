'use client'
import { statusAksi } from '@/lib/util'

const tgl = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

// Pilih dokumentasi kegiatan (aksi Terlaksana yang punya foto / link dokumentasi) untuk dimasukkan ke PPT dan Excel laporan
export default function LaporanKegiatan({ aksi, label, pilih, setPilih }) {
  const ada = aksi.filter((j) => statusAksi(j) === 'terlaksana' && ((j.foto_dokumentasi || []).length || j.link_dokumentasi))
  const tanpa = aksi.filter((j) => statusAksi(j) === 'terlaksana').length - ada.length
  const ubah = (id) => setPilih((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const terpilih = ada.filter((j) => pilih.has(j.id)).length
  return (
    <div className="card">
      <h2>Dokumentasi kegiatan</h2>
      <div className="m">Centang kegiatan yang ingin ditampilkan di laporan ({label}). Yang dipilih ikut masuk ke PPT (foto, cerita, dan link) dan sheet Excel lengkap. Foto dan link diisi saat menandai aksi Terlaksana di Jadwal Aksi.</div>
      <div className="f">
        <button type="button" className="sec" disabled={!ada.length} onClick={() => setPilih(new Set(ada.map((j) => j.id)))}>Pilih semua ({ada.length})</button>
        <button type="button" className="sec" disabled={!terpilih} onClick={() => setPilih(new Set())}>Kosongkan</button>
        <b>{terpilih} dipilih</b>
        {tanpa > 0 && <span className="m">· {tanpa} aksi terlaksana belum punya dokumentasi</span>}
      </div>
      {ada.length === 0 ? <div className="m">Belum ada kegiatan terlaksana dengan dokumentasi pada periode ini.</div> : (
        <div className="scy" style={{ maxHeight: 460, padding: 8 }}>
          <div className="sgrid" style={{ marginTop: 0 }}>
            {ada.map((j) => (
              <label key={j.id} className="card" style={{ cursor: 'pointer', outline: pilih.has(j.id) ? '2px solid var(--a)' : 'none', margin: 0 }}>
                <div className="f" style={{ margin: 0, alignItems: 'flex-start' }}>
                  <input type="checkbox" checked={pilih.has(j.id)} onChange={() => ubah(j.id)} aria-label={`Pilih ${j.lokasi}`} />
                  <div style={{ flex: 1 }}>
                    <b>{j.lokasi}</b> <span className={`tag ${j.program}`}>{j.program}</span>
                    <div className="m">{tgl(j.tanggal)}{j.kota ? ` · ${j.kota}` : ''}</div>
                  </div>
                </div>
                {j.story_implementasi && <div className="story-q">{j.story_implementasi}</div>}
                {(j.foto_dokumentasi || []).length > 0 && <div className="thumbs">{j.foto_dokumentasi.slice(0, 3).map((u, i) => <img key={u} src={u} alt={`dokumentasi ${i + 1}`} loading="lazy" />)}</div>}
                {j.link_dokumentasi && <a href={j.link_dokumentasi} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>📎 Link dokumentasi ↗</a>}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
