'use client'
import { useEffect, useMemo, useState } from 'react'
import { fmt } from '@/lib/util'

const K = 'fpms_email_tujuan'
const NAMA = { mingguan: 'Mingguan', bulanan: 'Bulanan', semester: 'Per 6 Bulan', tahunan: 'Tahunan' }
const valid = (s) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s)

// Ringkasan laporan sebagai teks email. Lampiran (PPT / Excel) tidak bisa disisipkan otomatis oleh browser,
// jadi file diunduh dulu lalu dilampirkan manual ke email yang terbuka.
export function teksLaporan(st, jenis, label, kendalaManual = '') {
  const baris = [
    `Rekap ${NAMA[jenis] || ''} Program Pangan`, `Periode: ${label}`, '',
    `• Total aksi: ${st.aksi.length} (terlaksana ${st.terlaksana}, terjadwal ${st.terjadwal}, terkendala ${st.kendala.length})`,
    `• FFC ${st.ffc.length} aksi | BUYD ${st.buyd.length} aksi`,
    `• Tersalurkan: ${fmt(st.porsi)} porsi dan ${fmt(st.kg)} kg beras`,
    `• Penerima manfaat: ${fmt(st.pm)}`,
    `• Relawan terlibat: ${st.relawan.length}`,
    `• Aset baru periode ini: ${st.asetBaru.length} (total aset ${st.totalAset})`,
    `• Aktivitas Data Aset: ${st.rekapAset?.jumlahRiwayat || 0} catatan dari ${st.rekapAset?.jumlahAsetTerlibat || 0} aset`,
    `• Akumulasi penerima manfaat dari riwayat aset: ${fmt(st.rekapAset?.totalPm || 0)}`,
    `• To-do selesai: ${st.tugasStat.selesai}, terlambat: ${st.tugasStat.terlambat}`,
  ]
  if (st.perKota.length) baris.push('', 'Kota terbanyak: ' + st.perKota.slice(0, 5).map((k) => `${k[0]} (${k[1]})`).join(', '))
  if (st.kendala.length) baris.push('', 'Kendala utama:', ...st.kendala.slice(0, 5).map((k) => `- ${k.tanggal} ${k.lokasi}: ${k.alasan}`))
  if (String(kendalaManual || '').trim()) baris.push('', 'Catatan kendala tambahan dari PIC:', String(kendalaManual).trim())
  baris.push('', 'Rincian lengkap ada pada lampiran (PPT / Excel).', '', 'Salam,')
  return baris.join('\n')
}

export default function LaporanEmail({ st, jenis, label, kendalaManual = '' }) {
  const [buka, setBuka] = useState(false)
  const [tujuan, setTujuan] = useState('')
  const subjek0 = `Rekap ${NAMA[jenis] || ''} Program Pangan - ${label}`
  const isi0 = useMemo(() => teksLaporan(st, jenis, label, kendalaManual), [st, jenis, label, kendalaManual])
  const [subjek, setSubjek] = useState(subjek0)
  const [isi, setIsi] = useState(isi0)
  const [salin, setSalin] = useState('')
  useEffect(() => { try { setTujuan(localStorage.getItem(K) || '') } catch {} }, [])
  useEffect(() => { setSubjek(subjek0); setIsi(isi0) }, [subjek0, isi0])
  const daftar = tujuan.split(/[,;\s]+/).filter(Boolean)
  const ok = daftar.length > 0 && daftar.every(valid)
  const ubah = (v) => { setTujuan(v); try { localStorage.setItem(K, v) } catch {} }
  const q = `subject=${encodeURIComponent(subjek)}&body=${encodeURIComponent(isi.slice(0, 1700))}`
  const mailto = `mailto:${daftar.join(',')}?${q}`
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(daftar.join(','))}&su=${encodeURIComponent(subjek)}&body=${encodeURIComponent(isi.slice(0, 1700))}`

  if (!buka) return <button type="button" className="sec" onClick={() => setBuka(true)}>✉ Kirim ke email</button>
  return (
    <div className="card" style={{ background: 'var(--a2)', margin: '10px 0 0', flex: '1 1 100%' }}>
      <div className="f" style={{ justifyContent: 'space-between', margin: 0 }}>
        <h3 style={{ margin: 0 }}>✉ Kirim laporan ke email</h3>
        <button type="button" className="sec" onClick={() => setBuka(false)}>Tutup</button>
      </div>
      <label>Email tujuan (pisahkan dengan koma; diingat di browser ini)
        <input value={tujuan} onChange={(e) => ubah(e.target.value)} inputMode="email" placeholder="nama@contoh.org, atasan@contoh.org" />
      </label>
      {tujuan && !ok && <div className="err">Ada alamat email yang belum valid.</div>}
      <label>Subjek<input value={subjek} onChange={(e) => setSubjek(e.target.value)} /></label>
      <label>Isi email (boleh diedit)<textarea rows={9} value={isi} onChange={(e) => setIsi(e.target.value)} /></label>
      <div className="f">
        <a href={ok ? mailto : undefined} onClick={(e) => !ok && e.preventDefault()}><button type="button" disabled={!ok}>Buka aplikasi email</button></a>
        <a href={ok ? gmail : undefined} target="_blank" rel="noreferrer" onClick={(e) => !ok && e.preventDefault()}><button type="button" className="sec" disabled={!ok}>Gmail (web)</button></a>
        <button type="button" className="sec" onClick={async () => { try { await navigator.clipboard.writeText(`${subjek}\n\n${isi}`); setSalin('Tersalin') } catch { setSalin('Gagal menyalin') } setTimeout(() => setSalin(''), 2000) }}>Salin isi</button>
        {salin && <span className="m">{salin}</span>}
      </div>
      <div className="m">💡 Unduh PPT / Excel di atas lebih dulu, lalu lampirkan ke email yang terbuka (browser tidak bisa melampirkan file otomatis).</div>
    </div>
  )
}
