'use client'

import { useMemo } from 'react'

const bulanIni = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
}

export function StatusJadwalAset({ asetId, jadwal = [], dariPengajuan = false }) {
  const status = useMemo(() => {
    const periode = bulanIni()
    const terkait = (asetId == null || asetId === '') ? [] : jadwal.filter((j) => String(j.aset_id) === String(asetId)
      && String(j.status_aksi || '').toLowerCase() !== 'dibatalkan')
      .filter((j) => String(j.tanggal || '').slice(0,7) === periode)
      .sort((a,b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')))
    if (terkait.some((j) => ['terkendala','bermasalah'].includes(String(j.status_aksi || '').toLowerCase()) || j.kendala_kategori || j.kendala_alasan)) {
      return { label: 'Perlu tindak lanjut', color: '#b42318', bg: '#fee4e2', jadwal: terkait }
    }
    if (terkait.some((j) => ['terlaksana','selesai'].includes(String(j.status_aksi || '').toLowerCase()) || j.selesai)) {
      return { label: 'Terlaksana', color: '#067647', bg: '#dcfae6', jadwal: terkait }
    }
    if (terkait.length) return { label: 'Terjadwal', color: '#175cd3', bg: '#dbeafe', jadwal: terkait }
    return { label: dariPengajuan ? 'Usulan' : 'Belum dijadwalkan', color: '#667085', bg: '#f2f4f7', jadwal: [] }
  }, [asetId, jadwal, dariPengajuan])
  return (
    <span title={status.jadwal.map((j) => `${j.tanggal || ''} · ${j.lokasi || j.kota || 'Jadwal'}`).join('\n') || 'Belum ada jadwal aktif pada periode ini'}
      style={{ display:'inline-flex', alignItems:'center', gap:5, marginTop:4, padding:'3px 7px', borderRadius:999, background:status.bg, color:status.color, fontSize:11, fontWeight:700, whiteSpace:'nowrap' }}>
      {status.label}{status.jadwal.length > 1 ? ` · ${status.jadwal.length}` : ''}
    </span>
  )
}

export function NotifikasiJadwalAset({ aset = [], jadwal = [] }) {
  const total = useMemo(() => {
    const periode = bulanIni()
    const ids = new Set(jadwal.filter((j) => String(j.status_aksi || '').toLowerCase() !== 'dibatalkan'
      && String(j.tanggal || '').slice(0,7) === periode && j.aset_id).map((j) => String(j.aset_id)))
    return aset.filter((a) => ids.has(String(a.id))).length
  }, [aset, jadwal])
  if (!total) return null
  return <div className="card" style={{ borderColor:'#84adff', background:'#eff8ff', marginBottom:10 }}>
    <b style={{ color:'#175cd3' }}>🔔 {total} aset sudah masuk Jadwal Aksi periode {bulanIni()}</b>
    <div className="m">Penanda biru/hijau/merah pada tabel mengikuti status jadwal. Jika jadwal dibatalkan, penanda terjadwal otomatis hilang; master aset tetap.</div>
  </div>
}
