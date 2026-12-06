'use client'
import { useEffect } from 'react'
import PetaEmbed from '@/components/PetaEmbed'
import { IkonTutup } from '@/components/Ikon'
import { statusAksi, STATUS_LABEL, STATUS_IKON } from '@/lib/util'

// Detail satu jadwal aksi (modal). Kolom internal (pelaksana, kendala, relawan, dll) hanya muncul bila datanya ada (PIC).
export default function DetailAksi({ e, close }) {
  useEffect(() => {
    const k = (ev) => { if (ev.key === 'Escape') close() }
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [close])
  const s = statusAksi(e)
  const baris = [
    ['Tanggal', new Date(`${e.tanggal}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })],
    ['Status', `${STATUS_IKON[s]} ${STATUS_LABEL[s]}`],
    ['Kota', e.kota],
    ['Bantuan', e.jumlah_bantuan ? `${Number(e.jumlah_bantuan).toLocaleString('id-ID')} ${e.satuan || ''}` : ''],
    ['Penerima manfaat', e.jumlah_pm ? Number(e.jumlah_pm).toLocaleString('id-ID') : ''],
    ['Estimasi dana bantuan', e.estimasi_bantuan != null ? 'Rp' + Math.round(e.estimasi_bantuan).toLocaleString('id-ID') : ''],
    ['Estimasi dana operasional', e.estimasi_operasional != null ? 'Rp' + Math.round(e.estimasi_operasional).toLocaleString('id-ID') : ''],
    ['Total estimasi per aksi', e.estimasi_total != null ? 'Rp' + Math.round(e.estimasi_total).toLocaleString('id-ID') : ''],
    ['Dasar perhitungan', e.estimasi_jumlah_aksi ? 'Pagu RAB Rp' + Number(e.estimasi_pagu || 0).toLocaleString('id-ID') + ' dibagi rata ke ' + e.estimasi_jumlah_aksi + ' aksi dalam periode RAB (' + e.program + ')' : ''],
    ['Segmentasi', e.segmentasi],
    ['Pelaksana', e.pelaksana], ['Jejaring', e.jejaring], ['Sumber dana', e.sumber_dana], ['Armada', e.armada], ['PIC / Driver', e.pic_driver],
    ['Relawan', (e.relawan || []).join(', ')],
    ['Kendala', [e.kendala_kategori, e.kendala_alasan].filter(Boolean).join(' - ')],
    ['Keterangan', e.keterangan],
    ['Tersalurkan', e.jumlah_tersalur != null ? `${Number(e.jumlah_tersalur).toLocaleString('id-ID')} ${e.satuan || ''}` : ''],
    ['Story implementasi', e.story_implementasi],
    ['Link dokumentasi', e.link_dokumentasi ? <a href={e.link_dokumentasi} target="_blank" rel="noreferrer">📎 Buka link dokumentasi ↗</a> : ''],
  ].filter(([, v]) => v)
  return (
    <div className="modal" onClick={close}>
      <div onClick={(ev) => ev.stopPropagation()} role="dialog" aria-modal="true" aria-label="Detail jadwal aksi">
        <div className="f" style={{ justifyContent: 'space-between', alignItems: 'flex-start', margin: 0 }}>
          <div>
            <span className={`tag ${e.program}`}>{e.program}</span>
            <h2 style={{ margin: '6px 0 0' }}>{e.lokasi}</h2>
          </div>
          <button type="button" className="ib" onClick={close} aria-label="Tutup"><IkonTutup /></button>
        </div>
        <dl className="dl">
          {baris.map(([k, v]) => (<div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>))}
        </dl>
        {(e.foto_dokumentasi || []).length > 0 && <div className="thumbs">{e.foto_dokumentasi.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`dokumentasi ${i + 1}`} loading="lazy" /></a>)}</div>}
        <PetaEmbed lat={e.latitude} lng={e.longitude} q={`${e.lokasi} ${e.kota || ''}`} />
      </div>
    </div>
  )
}
