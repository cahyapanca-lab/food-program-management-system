'use client'
import { useMemo, useState } from 'react'
import { useTable } from '@/lib/useTable'
import JadwalBulan from '@/components/JadwalBulan'
import GeoTombol from '@/components/GeoTombol'
import TugasForm from '@/components/TugasForm'
import FormJadwal, { JADWAL_KOSONG } from '@/components/FormJadwal'
import { statusAksi, bermasalah, iso } from '@/lib/util'
import SinkronAset from '@/components/SinkronAset'

export default function JadwalPage() {
  const { rows, reload, error } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: aset, reload: reloadAset } = useTable('aset')
  const { rows: impl } = useTable('implementasi_aset', { order: 'id' })
  const { rows: tugas, reload: reloadTugas } = useTable('tugas')
  const [edit, setEdit] = useState(null)
  const [editTugas, setEditTugas] = useState(null)
  const kenal = [...new Set(rows.flatMap((r) => r.relawan || []))]
  const hari = iso(new Date())
  const ring = useMemo(() => {
    const bln = hari.slice(0, 7)
    const b = rows.filter((j) => j.tanggal.startsWith(bln))
    const akan = rows.filter((j) => statusAksi(j) === 'terjadwal' && j.tanggal >= hari).sort((x, y) => x.tanggal.localeCompare(y.tanggal))
    return { total: b.length, selesai: b.filter((j) => statusAksi(j) === 'terlaksana').length, akan: akan.length, masalah: rows.filter((j) => bermasalah(j, hari)).length, berikut: akan[0] }
  }, [rows, hari])
  const pj = [...new Set(tugas.map((t) => t.penanggung_jawab).filter(Boolean))]
  // to-do bertanda "tampilkan di jadwal" muncul di kalender sebagai item tambahan (tidak masuk hitungan aksi)
  const extra = tugas.filter((t) => t.tampil_di_jadwal && t.tenggat).map((t) => ({ id: `t${t.id}`, tipe: 'tugas', tanggal: t.tenggat, program: 'TUGAS', lokasi: `☑ ${t.judul}`, selesai: t.status === 'selesai', _t: t }))
  return (
    <>
      <h1>Jadwal Aksi</h1>
      <div className="m">Klik tanggal kosong untuk menambah aksi, klik jadwal untuk mengubah atau menandai terlaksana.</div>
      {error && <div className="err">{error}</div>}
      <div className="chipkpi">
        <button type="button" style={{ cursor: 'default' }}><b>{ring.total}</b><span>Aksi bulan ini</span></button>
        <button type="button" style={{ cursor: 'default' }}><b>{ring.selesai}</b><span>Terlaksana</span></button>
        <button type="button" style={{ cursor: 'default' }}><b>{ring.akan}</b><span>Akan datang</span></button>
        <button type="button" style={{ cursor: 'default' }}><b style={{ color: ring.masalah ? 'var(--r)' : undefined }}>{ring.masalah}</b><span>Perlu tindak lanjut</span></button>
        {ring.berikut && <button type="button" className="on" onClick={() => setEdit({ ...JADWAL_KOSONG, ...ring.berikut, aset_id: ring.berikut.aset_id ?? '' })}><b style={{ fontSize: 14 }}>⏭ {new Date(`${ring.berikut.tanggal}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</b><span>{ring.berikut.lokasi}</span></button>}
      </div>
      <div className="card">
        <div className="f" style={{ margin: '0 0 8px' }}>
          <button onClick={() => setEdit({ ...JADWAL_KOSONG })}>+ Tambah jadwal</button>
          <button className="sec" onClick={() => setEditTugas({ tampil_di_jadwal: true })}>+ To-do</button>
          <details className="menu-o"><summary><span className="btn-line" style={{ cursor: 'pointer' }}>⚙ Alat bantu ▾</span></summary>
            <div className="pop" style={{ padding: 10, minWidth: 260 }}>
              <SinkronAset jadwal={rows} aset={aset} impl={impl} reload={() => { reload(); reloadAset() }} />
              <GeoTombol table="jadwal_aksi" rows={rows} query={(j) => `${j.lokasi}, ${j.kota || ''}, Indonesia`} onDone={reload} />
            </div>
          </details>
        </div>
        <JadwalBulan events={rows} extra={extra} onDay={(d) => setEdit({ ...JADWAL_KOSONG, tanggal: d })}
          onEvent={(e) => (e.tipe === 'tugas' ? setEditTugas(e._t) : setEdit({ ...JADWAL_KOSONG, ...e, aset_id: e.aset_id ?? '' }))} />
      </div>
      {edit && (
        <FormJadwal j={edit} aset={aset} kenal={kenal} close={() => setEdit(null)} reload={reload} reloadTugas={reloadTugas}
          tugasTerkait={edit.id ? tugas.filter((t) => t.jadwal_id === edit.id) : []}
          onTambahTugas={(j) => { setEdit(null); setEditTugas({ jadwal_id: j.id, tenggat: j.tanggal, tampil_di_jadwal: true, judul: `Tindak lanjut: ${j.lokasi}` }) }} />
      )}
      {editTugas && <TugasForm t={editTugas} aset={aset} jadwal={rows} pj={pj} close={() => setEditTugas(null)} reload={reloadTugas} />}
    </>
  )
}
