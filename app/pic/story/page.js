'use client'
import Link from 'next/link'
import { useTable } from '@/lib/useTable'
import StoryAset from '@/components/StoryAset'

export default function StoryPage() {
  const { rows: aset, error } = useTable('aset', { order: 'nama' })
  const { rows: jadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: impl, error: errImpl } = useTable('implementasi_aset', { order: 'id' })
  return (
    <>
      <h1>Story Aset</h1>
      <div className="m">Cerita, dokumentasi, aksi terakhir, dan jumlah aksi di setiap aset. Diambil otomatis dari Jadwal Aksi (Terlaksana) dan catatan implementasi.</div>
      {error && <div className="err">{error}</div>}
      {errImpl && <div className="err">Catatan implementasi belum terbaca ({errImpl}). Jalankan migrasi_v13.sql bila belum.</div>}
      <div style={{ marginTop: 10 }}>
        <StoryAset aset={aset} jadwal={jadwal} impl={impl} aksiExtra={<Link href="/pic/impor" className="btn-line">⬆ Impor data lama</Link>} />
      </div>
    </>
  )
}
