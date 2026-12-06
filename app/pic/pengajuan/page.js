'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { waLink } from '@/lib/util'
import TombolUnduh from '@/components/TombolUnduh'
import DokumenList from '@/components/DokumenList'
import { excelPengajuan, profilPengajuan, unduhDocx, unduhPaket } from '@/lib/ekspor'
import { StatusJadwalAset } from '@/components/StatusJadwalAset'
import MultiSelectFilter from '@/components/MultiSelectFilter'
import FormJadwal, { JADWAL_KOSONG } from '@/components/FormJadwal'

export default function PengajuanPage() {
  const { rows, reload, error } = useTable('pengajuan', { order: 'id', asc: false })
  const { rows: asetRows, reload: reloadAset } = useTable('aset')
  const { rows: jadwalRows, reload: reloadJadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: rekomendasiRows } = useTable('rekomendasi_kegiatan', { order: 'dibuat_pada', asc: false })
  const [filter, setFilter] = useState(['baru'])
  const [msg, setMsg] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [jadwalModal, setJadwalModal] = useState(null)
  const kenal = useMemo(() => [...new Set(jadwalRows.flatMap((r) => r.relawan || []))], [jadwalRows])
  const list = rows.filter((p) => !filter.length || filter.includes(p.status))

  async function setujui(id) {
    const { error } = await supabase.rpc('setujui_pengajuan', { p_id: id })
    setMsg(error ? (/aset_unik_nama_kota/.test(error.message) ? 'Gagal: aset dengan nama dan kota yang sama sudah ada di Data Aset. Tolak usulan aset ini, atau perbarui aset lama lewat Data Aset.' : 'Gagal: ' + error.message.replace(/pengajuan/gi, 'usulan aset')) : 'ok')
    reload()
  }
  async function tolak(id) {
    if (!confirm('Tolak usulan aset ini?')) return
    await supabase.from('pengajuan').update({ status: 'ditolak' }).eq('id', id)
    reload()
  }

  // Usulan baru disetujui terlebih dahulu agar memiliki record Data Aset dan aset_id.
  // Setelah itu FormJadwal dibuka otomatis dengan identitas aset sudah terisi.
  async function mulaiJadwalkan(p) {
    if (p.status === 'baru' && !confirm(`Setujui usulan "${p.nama_pondok}" menjadi Data Aset, lalu buka formulir Jadwal Aksi?`)) return
    setBusyId(p.id)
    setMsg('')
    try {
      let asetId = p.aset_id
      if (p.status === 'baru') {
        const { data, error } = await supabase.rpc('setujui_pengajuan', { p_id: p.id })
        if (error) {
          if (/aset_unik_nama_kota/.test(error.message)) {
            // Hindari duplikasi: bila nama+kota cocok dengan aset yang sudah ada,
            // tautkan usulan ke aset tersebut lalu lanjutkan ke formulir jadwal.
            const { data: semuaAset, error: errDaftarAset } = await supabase.from('aset').select('*').limit(5000)
            if (errDaftarAset) throw errDaftarAset
            const normal = (v) => String(v || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
            const cocok = (semuaAset || []).find((a) => normal(a.nama) === normal(p.nama_pondok) && normal(a.kota) === normal(p.kota))
            if (!cocok) throw new Error('Nama dan kota terdeteksi duplikat, tetapi aset yang cocok tidak ditemukan. Periksa Data Aset sebelum melanjutkan.')
            const { error: errTautkan } = await supabase.from('pengajuan').update({ status: 'disetujui', aset_id: cocok.id }).eq('id', p.id).eq('status', 'baru')
            if (errTautkan) throw errTautkan
            asetId = cocok.id
          } else throw error
        } else asetId = data
        await reload()
      }
      if (!asetId) throw new Error('Usulan ini belum terhubung dengan Data Aset. Setujui usulan terlebih dahulu.')
      const { data: a, error: errAset } = await supabase.from('aset').select('*').eq('id', asetId).maybeSingle()
      if (errAset) throw errAset
      if (!a) throw new Error('Data aset terkait tidak ditemukan. Muat ulang halaman dan coba kembali.')

      const asetPilihan = [...asetRows.filter((x) => String(x.id) !== String(a.id)), a]
      const jadwalAwal = {
        ...JADWAL_KOSONG,
        aset_id: String(a.id),
        lokasi: a.nama || p.nama_pondok || '',
        kota: a.kota || p.kota || '',
        jumlah_pm: a.jumlah_pm ?? p.jumlah_penghuni ?? '',
        program: a.program || p.program || 'FFC',
        satuan: (a.program || p.program) === 'BUYD' ? 'kg' : 'porsi',
        latitude: a.latitude ?? p.latitude ?? '',
        longitude: a.longitude ?? p.longitude ?? '',
        lokasi_maps: a.lokasi_maps || p.lokasi_maps || '',
      }
      setJadwalModal({ j: jadwalAwal, aset: asetPilihan, nama: a.nama || p.nama_pondok })
      if (p.status === 'baru') setMsg(`Usulan ${a.nama || p.nama_pondok} sudah disetujui dan masuk ke Data Aset. Lengkapi tanggal serta rincian kegiatan untuk menyimpan jadwal.`)
    } catch (e) {
      setMsg(`Gagal membuka penjadwalan: ${e.message || 'Terjadi kesalahan.'}`)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <h1>Usulan Aset dari Relawan</h1>
      <div className="m">Masuk otomatis dari form relawan. Setelah disetujui, aset muncul di Data Aset dan infografis dashboard.</div>
      {error && <div className="err">{error}</div>}
      <div className="f">
        <MultiSelectFilter label="Status usulan" allLabel="Semua status" options={[["baru", 'Menunggu'], ["disetujui", 'Disetujui'], ["ditolak", 'Ditolak']]} value={filter} onChange={setFilter} />
        <span className="m">{list.length} usulan aset</span>
        <TombolUnduh label="⬇ Excel (sesuai filter)" onRun={() => excelPengajuan(list)} />
      </div>
      {msg === 'ok' && <div className="ok">Usulan aset disetujui dan masuk ke <Link href="/pic/aset">Data Aset</Link>.</div>}
      {msg && msg !== 'ok' && <div className={msg.startsWith('Gagal:') ? 'err' : 'ok'}>{msg}</div>}
      {list.length === 0 && <div className="card m">Tidak ada usulan aset.</div>}
      {list.map((p) => {
        const kegiatanRekomendasi = rekomendasiRows.filter((r) => r.pengajuan_id === p.id || (p.aset_id && r.aset_id === p.aset_id))
        const peta = p.latitude && p.longitude ? `https://www.google.com/maps?q=${p.latitude},${p.longitude}` : p.lokasi_maps
        const wa = waLink(p.no_telp, `Assalamu'alaikum ${p.nama_pengaju}, kami dari Program Pangan Sekolah Relawan. Terima kasih atas usulan aset ${p.nama_pondok}.`)
        return (
          <div className="card" key={p.id}>
            <b>{p.nama_pondok}</b> <span className={`tag ${p.program}`}>{p.program}</span><br/><StatusJadwalAset asetId={p.aset_id} jadwal={jadwalRows} dariPengajuan />{' '}
            <span className="m">{p.status} - {new Date(p.dibuat_pada).toLocaleString('id-ID')}</span>
            <div className="m" style={{ marginTop: 6 }}>{p.jenis ? `${p.jenis} - ` : ''}{p.kota} - {p.alamat_pondok}</div>
            <div style={{ marginTop: 6 }}>
              Penghuni: {p.jumlah_penghuni ?? '-'} - Beras: {p.konsumsi_beras_kg ?? '-'} kg/hari - Pimpinan: {p.pimpinan || '-'} - Kategori: {p.kategori || '-'}
            </div>
            {p.story && <p>{p.story}</p>}
            {p.rekomendasi && <p><b>Keterangan / rekomendasi:</b> {p.rekomendasi}</p>}
            {kegiatanRekomendasi.length > 0 && <div className="rec-linked-chips"><b>Direkomendasikan untuk:</b> {kegiatanRekomendasi.map((r) => <span key={r.id}>{r.nama_kegiatan} · {r.status}</span>)}</div>}
            {p.foto_urls?.length > 0 && (
              <div className="thumbs">{p.foto_urls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="dokumentasi" /></a>)}</div>)}
            {p.dokumen_santri?.length > 0 && (<><div className="m" style={{ marginTop: 8 }}>Dokumen data santri (privat):</div><DokumenList dokumen={p.dokumen_santri} /></>)}
            <div className="m" style={{ marginTop: 8 }}>
              Pengusul: {p.nama_pengaju} ({p.organisasi || '-'}) - {p.alamat_pengaju || ''}
            </div>
            <div className="f">
              {peta && <a href={peta} target="_blank" rel="noreferrer"><button type="button" className="sec">📍 Buka Google Maps</button></a>}
              {wa && <a href={wa} target="_blank" rel="noreferrer"><button type="button" className="sec">💬 WhatsApp pengusul</button></a>}
              <TombolUnduh label="⬇ Word" onRun={() => unduhDocx(profilPengajuan(p))} />
              <TombolUnduh label="⬇ Paket ZIP" onRun={() => unduhPaket(profilPengajuan(p))} />
              <Link href={`/pic/rekomendasi?pengajuan=${p.id}`} className="btn-line">🌾 Rekomendasikan untuk kegiatan</Link>
              {p.status === 'baru' && (<>
                <button disabled={busyId === p.id} onClick={() => mulaiJadwalkan(p)}>{busyId === p.id ? 'Memproses…' : '📅 Setujui & Jadwalkan'}</button>
                <button className="sec" disabled={busyId === p.id} onClick={() => setujui(p.id)}>Setujui saja</button>
                <button className="red" disabled={busyId === p.id} onClick={() => tolak(p.id)}>Tolak</button>
              </>)}
              {p.status === 'disetujui' && (
                <button disabled={busyId === p.id} onClick={() => mulaiJadwalkan(p)}>{busyId === p.id ? 'Memuat…' : '📅 Jadwalkan Aksi'}</button>
              )}
            </div>
          </div>)
      })}
      {jadwalModal && <FormJadwal
        j={jadwalModal.j}
        aset={jadwalModal.aset}
        kenal={kenal}
        close={() => setJadwalModal(null)}
        reload={() => { reloadJadwal(); reloadAset(); reload() }}
        onSaved={(j) => {
          setMsg(`✅ Jadwal aksi untuk ${j.lokasi} berhasil dibuat pada ${j.tanggal}.`)
          reloadJadwal(); reloadAset(); reload()
        }}
      />}
    </>
  )
}
