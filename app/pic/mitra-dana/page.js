'use client'
import { useState } from 'react'
import CrudSederhana from '@/components/CrudSederhana'
import { fmt, sum } from '@/lib/util'
import { useTable } from '@/lib/useTable'

const rp = (n) => (n == null ? '-' : 'Rp ' + fmt(n))
const PROG = ['FFC', 'BUYD', 'Umum']

export default function MitraDana() {
  const { rows: rabs } = useTable('rab_dokumen', { order: 'dibuat_pada', asc: false })
  const rabOptions = [['', '- Tidak ditautkan ke RAB -'], ...rabs.map((r) => [String(r.id), `${r.program} · ${r.judul} (${r.periode_mulai} – ${r.periode_akhir})`])]
  const [tab, setTab] = useState('dana')
  return (
    <>
      <h1>Mitra &amp; Dana</h1>
      <div className="m">Catat kolaborasi mitra dan dana yang digunakan. Otomatis masuk ke halaman Laporan.</div>
      <div className="f">
        <button type="button" className={tab === 'dana' ? '' : 'sec'} onClick={() => setTab('dana')}>💰 Penggunaan dana</button>
        <button type="button" className={tab === 'mitra' ? '' : 'sec'} onClick={() => setTab('mitra')}>🤝 Kolaborasi mitra</button>
      </div>
      {tab === 'mitra' && <CrudSederhana bisaEdit tabel="kolaborasi" judul="🤝 Kolaborasi mitra"
        fields={[
          { k: 'tanggal', l: 'Tanggal', t: 'date', wajib: true },
          { k: 'mitra', l: 'Nama mitra', wajib: true },
          { k: 'jenis', l: 'Jenis kolaborasi', t: 'select', opsi: ['Pendanaan', 'Logistik / armada', 'SDM / relawan', 'Bahan pangan', 'Publikasi / media', 'Lainnya'] },
          { k: 'program', l: 'Program', t: 'select', opsi: PROG },
          { k: 'nilai', l: 'Nilai kontribusi (Rp, opsional)', t: 'number' },
          { k: 'deskripsi', l: 'Keterangan', t: 'textarea' },
        ]}
        kolom={[{ k: 'tanggal', l: 'Tanggal' }, { k: 'mitra', l: 'Mitra' }, { k: 'jenis', l: 'Jenis' }, { k: 'program', l: 'Program' },
          { l: 'Nilai', f: (r) => rp(r.nilai) }, { k: 'deskripsi', l: 'Keterangan' }]}
        ringkas={(r) => `${r.length} kolaborasi, ${new Set(r.map((x) => x.mitra.trim().toLowerCase())).size} mitra, total nilai ${rp(sum(r, 'nilai'))}`} />}
      {tab === 'dana' && <CrudSederhana bisaEdit pilahProgram tabel="penggunaan_dana" judul="💰 Penggunaan dana"
        fields={[
          { k: 'tanggal', l: 'Tanggal', t: 'date', wajib: true },
          { k: 'jumlah', l: 'Jumlah (Rp)', t: 'number', wajib: true },
          { k: 'uraian', l: 'Uraian penggunaan', wajib: true },
          { k: 'kategori', l: 'Kategori', t: 'select', opsi: ['Bahan pangan', 'Transportasi / BBM', 'Operasional armada', 'Perlengkapan / alat', 'Konsumsi relawan', 'Dokumentasi', 'Lainnya'] },
          { k: 'sumber', l: 'Sumber dana (donatur / mitra / internal)' },
          { k: 'program', l: 'Program', t: 'select', opsi: PROG },
          { k: 'rab_id', l: 'Tautkan ke RAB (opsional)', t: 'select', opsi: rabOptions, num: true },
        ]}
        kolom={[{ k: 'tanggal', l: 'Tanggal' }, { k: 'uraian', l: 'Uraian' }, { k: 'kategori', l: 'Kategori' }, { k: 'sumber', l: 'Sumber' },
          { k: 'program', l: 'Program' }, { l: 'RAB', f: (r) => rabs.find((d) => String(d.id) === String(r.rab_id))?.judul || (r.rab_id ? `RAB #${r.rab_id}` : '-') }, { l: 'Jumlah', f: (r) => rp(r.jumlah) }]}
        ringkas={(r, fp) => `Total dana digunakan (${fp ? (fp === '_kosong' ? 'tanpa program' : fp) : 'semua data'}): ${rp(sum(r, 'jumlah'))}`} />}
    </>
  )
}
