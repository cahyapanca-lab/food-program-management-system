'use client'
import { useMemo, useState } from 'react'
import { useTable } from '@/lib/useTable'
import JadwalBulan from '@/components/JadwalBulan'
import GeoTombol from '@/components/GeoTombol'
import TugasForm from '@/components/TugasForm'
import FormJadwal, { JADWAL_KOSONG } from '@/components/FormJadwal'
import { statusAksi, bermasalah, iso } from '@/lib/util'
import SinkronAset from '@/components/SinkronAset'
import { supabase } from '@/lib/supabase'

export default function JadwalPage() {
  const { rows, reload, error } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: aset, reload: reloadAset } = useTable('aset')
  const { rows: impl, reload: reloadImpl } = useTable('implementasi_aset', { order: 'id' })
  const { rows: tugas, reload: reloadTugas } = useTable('tugas')
  const { rows: rabDokumen } = useTable('rab_dokumen', { order: 'dibuat_pada', asc: false })
  const [edit, setEdit] = useState(null)
  const [editTugas, setEditTugas] = useState(null)
  const [riwayatModal, setRiwayatModal] = useState(false)
  const [riwayatBusy, setRiwayatBusy] = useState(false)
  const [riwayatError, setRiwayatError] = useState('')
  const [riwayatHasil, setRiwayatHasil] = useState(null)
  const [focusMonth, setFocusMonth] = useState('')
  const kenal = [...new Set(rows.flatMap((r) => r.relawan || []))]
  const hari = iso(new Date())
  const ring = useMemo(() => {
    const bln = hari.slice(0, 7)
    const b = rows.filter((j) => j.tanggal.startsWith(bln))
    const akan = rows.filter((j) => statusAksi(j) === 'terjadwal' && j.tanggal >= hari).sort((x, y) => x.tanggal.localeCompare(y.tanggal))
    return { total: b.length, selesai: b.filter((j) => statusAksi(j) === 'terlaksana').length, akan: akan.length, masalah: rows.filter((j) => bermasalah(j, hari)).length, berikut: akan[0] }
  }, [rows, hari])
  const jadwalDenganEstimasi = useMemo(() => {
    const dokumenTerpilih = new Map()
    rabDokumen.filter((d) => ['FFC', 'BUYD'].includes(d.program) && d.periode_mulai && d.periode_akhir && d.nilai_spt != null)
      .forEach((d) => {
        const k = d.program + '|' + d.periode_mulai + '|' + d.periode_akhir
        const prev = dokumenTerpilih.get(k)
        if (!prev || Number(d.revisi || 1) > Number(prev.revisi || 1) ||
          (Number(d.revisi || 1) === Number(prev.revisi || 1) && String(d.dibuat_pada || '') > String(prev.dibuat_pada || ''))) dokumenTerpilih.set(k, d)
      })
    return rows.map((j) => {
      if (!['FFC', 'BUYD'].includes(j.program) || !j.tanggal || j.status_aksi === 'dibatalkan') return j
      const dok = [...dokumenTerpilih.values()].find((x) => x.program === j.program && j.tanggal >= x.periode_mulai && j.tanggal <= x.periode_akhir)
      if (!dok || Number(dok.nilai_spt) < 0) return j
      const kegiatan = rows.filter((x) => x.program === j.program && x.tanggal >= dok.periode_mulai &&
        x.tanggal <= dok.periode_akhir && x.status_aksi !== 'dibatalkan')
      if (!kegiatan.length) return j
      const pagu = Number(dok.nilai_spt) || 0
      const perAksi = pagu / kegiatan.length
      return { ...j, estimasi_bantuan: perAksi * 0.95, estimasi_operasional: perAksi * 0.05,
        estimasi_total: perAksi, estimasi_jumlah_aksi: kegiatan.length, estimasi_pagu: pagu, estimasi_rab_id: dok.id }
    })
  }, [rows, rabDokumen])
  const pj = [...new Set(tugas.map((t) => t.penanggung_jawab).filter(Boolean))]
  const riwayatBertanggal = impl.filter((x) => !!x.tanggal && x.tanggal <= hari)
  const asetTanggalTerakhir = aset.filter((a) => a.implementasi_terakhir && a.implementasi_terakhir <= hari && ['FFC', 'BUYD'].includes(a.program) && !impl.some((x) => String(x.aset_id) === String(a.id) && x.tanggal === a.implementasi_terakhir)).length

  async function isiJadwalDariRiwayat() {
    setRiwayatBusy(true)
    setRiwayatError('')
    try {
      const { data, error } = await supabase.rpc('sinkron_riwayat_lama_ke_jadwal')
      if (error) {
        const pesan = /sinkron_riwayat_lama_ke_jadwal|function.*does not exist/i.test(error.message)
          ? 'Fitur belum aktif. Jalankan migrasi_v21.sql di Supabase SQL Editor, lalu coba lagi.'
          : error.message
        setRiwayatError(pesan)
        return
      }
      setRiwayatHasil(data || {})
      setRiwayatModal(false)
      const tanggalTerbaru = [...riwayatBertanggal.map((x) => x.tanggal), ...aset.map((x) => x.implementasi_terakhir).filter(Boolean)].filter((d) => d && d <= hari).sort().at(-1)
      if (tanggalTerbaru) setFocusMonth(tanggalTerbaru.slice(0, 7))
      await Promise.all([reload(), reloadAset(), reloadImpl()])
    } catch (e) {
      setRiwayatError(e?.message || 'Terjadi kesalahan saat mengisi Jadwal Aksi dari riwayat lama.')
    } finally {
      setRiwayatBusy(false)
    }
  }
  // to-do bertanda "tampilkan di jadwal" muncul di kalender sebagai item tambahan (tidak masuk hitungan aksi)
  const extra = tugas.filter((t) => t.tampil_di_jadwal && t.tenggat).map((t) => ({ id: `t${t.id}`, tipe: 'tugas', tanggal: t.tenggat, program: 'TUGAS', lokasi: `☑ ${t.judul}`, selesai: t.status === 'selesai', _t: t }))
  return (
    <>
      <h1>Jadwal Aksi</h1>
      <div className="m">Klik tanggal kosong untuk menambah aksi. Riwayat implementasi lama dapat dimasukkan sebagai jadwal Terlaksana agar kalender bulan sebelumnya terisi.</div>
      {error && <div className="err">{error}</div>}
      {riwayatHasil && (
        <div className="card ok" style={{ marginTop: 12 }}>
          <b>Riwayat lama berhasil disinkronkan ke Jadwal Aksi.</b>
          <div className="grid" style={{ marginTop: 10 }}>
            <div><b>{riwayatHasil.jadwal_dibuat_dari_riwayat || 0}</b><div className="m">Jadwal baru dari riwayat</div></div>
            <div><b>{riwayatHasil.jadwal_lama_diperbarui_dan_ditautkan || 0}</b><div className="m">Jadwal lama ditautkan</div></div>
            <div><b>{riwayatHasil.jadwal_dibuat_dari_tanggal_aset || 0}</b><div className="m">Dari tanggal terakhir aset</div></div>
            <div><b>{riwayatHasil.jadwal_lama_dari_tanggal_aset_diperbarui || 0}</b><div className="m">Jadwal aset diperbarui</div></div>
          </div>
          {(riwayatHasil.arsip_tanpa_tanggal || 0) > 0 && <div className="m" style={{ marginTop: 8 }}>{riwayatHasil.arsip_tanpa_tanggal} baris arsip tidak memiliki tanggal, jadi tidak dimasukkan ke kalender.</div>}
          {(riwayatHasil.riwayat_tanpa_program_valid || 0) > 0 && <div className="m" style={{ marginTop: 4 }}>{riwayatHasil.riwayat_tanpa_program_valid} catatan riwayat belum dimasukkan karena program FFC/BUYD belum tersedia di riwayat maupun profil aset.</div>}
          {(riwayatHasil.jadwal_cocok_ambigu || 0) > 0 && <div className="m" style={{ marginTop: 4 }}>{riwayatHasil.jadwal_cocok_ambigu} catatan memiliki lebih dari satu jadwal kandidat; data riwayat tetap dibuat sebagai entri terpisah dan perlu diperiksa agar tidak ada duplikasi.</div>}
          {(riwayatHasil.aset_tanggal_terakhir_ambigu || 0) > 0 && <div className="m" style={{ marginTop: 4 }}>{riwayatHasil.aset_tanggal_terakhir_ambigu} aset memiliki lebih dari satu jadwal pada tanggal terakhirnya; sistem tidak memilih secara otomatis untuk menghindari salah taut.</div>}
        </div>
      )}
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
          <button type="button" className="sec" onClick={() => { setRiwayatError(''); setRiwayatModal(true) }}>↪ Isi / sinkronkan bulan sebelumnya</button>
          <button className="sec" onClick={() => setEditTugas({ tampil_di_jadwal: true })}>+ To-do</button>
          <details className="menu-o"><summary><span className="btn-line" style={{ cursor: 'pointer' }}>⚙ Alat bantu ▾</span></summary>
            <div className="pop" style={{ padding: 10, minWidth: 260 }}>
              <SinkronAset jadwal={rows} aset={aset} impl={impl} reload={() => { reload(); reloadAset() }} />
              <GeoTombol table="jadwal_aksi" rows={rows} query={(j) => `${j.lokasi}, ${j.kota || ''}, Indonesia`} onDone={reload} />
            </div>
          </details>
        </div>
        <JadwalBulan events={jadwalDenganEstimasi} extra={extra} focusMonth={focusMonth} onDay={(d) => setEdit({ ...JADWAL_KOSONG, tanggal: d })}
          onEvent={(e) => (e.tipe === 'tugas' ? setEditTugas(e._t) : setEdit({ ...JADWAL_KOSONG, ...e, aset_id: e.aset_id ?? '' }))} />
      </div>
      {edit && (
        <FormJadwal j={edit} aset={aset} kenal={kenal} close={() => setEdit(null)} reload={reload} reloadTugas={reloadTugas}
          tugasTerkait={edit.id ? tugas.filter((t) => t.jadwal_id === edit.id) : []}
          onTambahTugas={(j) => { setEdit(null); setEditTugas({ jadwal_id: j.id, tenggat: j.tanggal, tampil_di_jadwal: true, judul: `Tindak lanjut: ${j.lokasi}` }) }} />
      )}
      {editTugas && <TugasForm t={editTugas} aset={aset} jadwal={rows} pj={pj} close={() => setEditTugas(null)} reload={reloadTugas} />}
      {riwayatModal && (
        <div className="modal" onClick={() => !riwayatBusy && setRiwayatModal(false)}><div onClick={(e) => e.stopPropagation()}>
          <h2>Isi Jadwal Aksi dari data lama</h2>
          <p className="m">FPMS akan mengambil tanggal dan rincian dari Riwayat Implementasi Data Aset, lalu membuat entri Jadwal Aksi berstatus <b>Terlaksana</b>. Jika ada jadwal yang cocok secara unik, jadwal itu akan ditautkan dan dilengkapi—bukan dibuat ganda.</p>
          <div className="grid" style={{ margin: '12px 0' }}>
            <div className="card"><b>{riwayatBertanggal.length}</b><div className="m">Riwayat bertanggal</div></div>
            <div className="card"><b>{asetTanggalTerakhir}</b><div className="m">Aset dengan tanggal terakhir tanpa riwayat rinci</div></div>
          </div>
          <div className="m">Data tanpa tanggal tidak bisa ditempatkan pada bulan tertentu. FPMS tidak akan menebak tanggal. Untuk aset yang hanya memiliki tanggal implementasi terakhir, sistem hanya membuat satu entri ringkas tanpa mengarang jumlah penerima manfaat, jumlah bantuan, atau dokumentasi. Tombol ini aman dijalankan ulang untuk memperbarui jadwal setelah sumber riwayat diperbaiki.</div>
          {riwayatError && <div className="err" style={{ marginTop: 10 }}>{riwayatError}</div>}
          <div className="f" style={{ marginTop: 14 }}>
            <button type="button" disabled={riwayatBusy || (!riwayatBertanggal.length && !asetTanggalTerakhir)} onClick={isiJadwalDariRiwayat}>{riwayatBusy ? 'Memproses riwayat…' : 'Masukkan ke Jadwal Aksi'}</button>
            <button type="button" className="sec" disabled={riwayatBusy} onClick={() => setRiwayatModal(false)}>Batal</button>
          </div>
        </div></div>
      )}
    </>
  )
}
