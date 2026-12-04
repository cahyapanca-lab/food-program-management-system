'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { loadLib } from '@/lib/loadlib'
import { excelRows } from '@/lib/ekspor'
import { siapkanDataAsetLama, kePayloadDataAsetLama, KOLOM_TEMPLATE } from '@/lib/impor'
import TombolUnduh from '@/components/TombolUnduh'

const angka = (v) => Number(v || 0).toLocaleString('id-ID')

export default function ImporPage() {
  const { rows: aset, loading: asetLoading } = useTable('aset', { order: 'nama' })
  const [baris, setBaris] = useState(null)
  const [namaFile, setNamaFile] = useState('Impor data lama')
  const [galat, setGalat] = useState('')
  const [busy, setBusy] = useState(false)
  const [hasil, setHasil] = useState(null)

  async function bacaFile(file) {
    if (asetLoading) return setGalat('Data Aset masih dimuat. Tunggu sampai selesai, lalu pilih file kembali.')
    setGalat(''); setHasil(null); setBaris(null)
    if (!file) return
    setNamaFile(file.name || 'Impor data lama')
    try {
      const X = await loadLib('xlsx')
      const ext = (file.name || '').toLowerCase()
      const isi = /\.(csv|tsv|txt)$/.test(ext) ? await file.text() : await file.arrayBuffer()
      const wb = X.read(isi, { type: /\.(csv|tsv|txt)$/.test(ext) ? 'string' : 'array', raw: true, cellDates: true })
      const pertama = wb.Sheets[wb.SheetNames[0]]
      const raw = X.utils.sheet_to_json(pertama, { defval: '', raw: true })
      if (!raw.length) return setGalat('Tidak ada baris data. Pastikan baris pertama berisi judul kolom.')
      const siap = siapkanDataAsetLama(raw, aset)
      if (!siap.length) return setGalat('Tidak ada baris berisi data yang bisa dibaca.')
      setBaris(siap)
    } catch (e) {
      setGalat(e?.message || 'File tidak bisa dibaca. Coba simpan ulang sebagai .xlsx atau .csv.')
    }
  }

  const ubah = (i, patch) => setBaris((b) => b.map((r, k) => k === i ? { ...r, ...patch } : r))
  const dipilih = useMemo(() => (baris || []).filter((r) => r.ikut && !r.galat), [baris])
  const ringkas = useMemo(() => baris ? ({
    total: baris.length,
    siap: baris.filter((r) => r.ikut && !r.galat).length,
    ada: baris.filter((r) => r.ikut && (r.statusAset === 'ada' || r.statusAset === 'ikut') && !r.galat).length,
    baru: baris.filter((r) => r.ikut && r.statusAset === 'baru' && !r.galat).length,
    tanpaTanggal: baris.filter((r) => r.ikut && !r.tanggal && !r.galat).length,
    galat: baris.filter((r) => !!r.galat).length,
  }) : null, [baris])

  async function impor() {
    if (!dipilih.length) return
    setBusy(true); setGalat(''); setHasil(null)
    const payload = dipilih.map(kePayloadDataAsetLama)
    const { data, error } = await supabase.rpc('impor_semua_data_lama', {
      p_nama_file: namaFile.slice(0, 240),
      p_rows: payload,
    })
    setBusy(false)
    if (error) {
      const pesan = /impor_semua_data_lama|function.*does not exist/i.test(error.message)
        ? 'Fitur impor menyeluruh belum aktif. Jalankan migrasi_v20.sql di Supabase SQL Editor, lalu coba lagi.'
        : /implementasi_aset/i.test(error.message)
          ? 'Tabel riwayat implementasi belum tersedia. Jalankan migrasi_v13.sql terlebih dahulu, kemudian migrasi_v20.sql.'
          : error.message
      return setGalat(pesan)
    }
    setHasil(data || {})
    setBaris(null)
  }

  const unduhTemplate = () => excelRows([{
    Tanggal: '2026-01-15', 'Nama aset': 'Nama pondok / panti / lokasi', Kota: 'Bogor', Program: 'BUYD',
    'Jumlah PM': 100, 'Jumlah bantuan': 100, Satuan: 'kg', Pelaksana: 'Sekolah Relawan',
    Relawan: 'Nama A, Nama B', 'Sumber dana': 'Mitra / donatur',
    'Keterangan / story': 'Catatan atau cerita pelaksanaan', 'Link dokumentasi': 'https://contoh.com/dokumentasi',
  }], 'Data lama', 'Template_Impor_Data_Lama.xlsx')

  return (
    <>
      <div className="f" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>Impor Data Lama ke Data Aset</h1>
          <div className="m">Semua baris dari Excel akan dipertahankan. Aset yang belum tersedia akan dibuat otomatis, sedangkan kolom yang belum mempunyai padanan tetap disimpan sebagai arsip data asli.</div>
        </div>
        <Link href="/pic/aset" className="btn-line">← Kembali ke Data Aset</Link>
      </div>

      {hasil && (
        <div className="card ok">
          <h2 style={{ marginTop: 0 }}>Impor selesai</h2>
          <div className="grid">
            <div><b>{angka(hasil.total_baris)}</b><div className="m">Baris diproses</div></div>
            <div><b>{angka(hasil.aset_dibuat)}</b><div className="m">Aset baru dibuat</div></div>
            <div><b>{angka(hasil.aset_ditemukan)}</b><div className="m">Ditautkan ke aset lama</div></div>
            <div><b>{angka(hasil.arsip_disimpan)}</b><div className="m">Arsip asli disimpan</div></div>
          </div>
          <p style={{ marginBottom: 8 }}>Data lengkap dapat dibuka melalui <b>Data Aset → Detail aset → Data dari file lama</b>. Catatan bertanggal juga masuk ke Riwayat Implementasi.</p>
          <Link href="/pic/aset" className="btn-line">Buka Data Aset →</Link>
        </div>
      )}

      <div className="card">
        <h2>1. Pilih file data lama</h2>
        <div className="f" style={{ marginTop: 0 }}>
          <TombolUnduh label="⬇ Unduh template Excel" onRun={unduhTemplate} />
          <label className="btn-line" style={{ cursor: 'pointer', margin: 0, color: 'var(--t)' }}>
            {asetLoading ? 'Memuat Data Aset…' : '📂 Pilih file Excel / CSV'}
            <input type="file" disabled={asetLoading} accept=".xlsx,.xls,.csv,.tsv,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; bacaFile(f) }} style={{ display: 'none' }} />
          </label>
        </div>
        <div className="m" style={{ marginTop: 8 }}>
          Kolom template: {KOLOM_TEMPLATE.join(', ')}. Nama aset wajib diisi. Tanggal boleh kosong; baris tanpa tanggal tetap masuk ke arsip Data Aset dan tidak dimasukkan ke rekap riwayat bertanggal.
        </div>
        <div className="card" style={{ marginTop: 12, borderColor: "var(--b)", background: "var(--bg2)" }}>
          <b>Perbedaan dengan impor sebelumnya</b>
          <div className="m">Tidak perlu mencocokkan nama aset satu per satu. Jika belum ada aset dengan nama dan kota yang sama, FPMS akan membuat aset baru. Seluruh kolom asli dari Excel disimpan, termasuk kolom yang belum tersedia di formulir Data Aset.</div>
        </div>
        {galat && <div className="err" style={{ marginTop: 12 }}>{galat}</div>}
      </div>

      {baris && (
        <div className="card">
          <div className="f" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ margin: 0 }}>2. Periksa data sebelum diimpor</h2>
              <div className="m">File: {namaFile}</div>
            </div>
            <span className="badge" style={{ background: 'var(--a)' }}>{ringkas.siap} siap diimpor</span>
          </div>
          <div className="grid" style={{ margin: '12px 0' }}>
            <div style={{ padding: 12, border: "1px solid var(--b)", borderRadius: 10 }}><b>{angka(ringkas.total)}</b><div className="m">Total baris</div></div>
            <div style={{ padding: 12, border: "1px solid var(--b)", borderRadius: 10 }}><b>{angka(ringkas.baru)}</b><div className="m">Aset baru otomatis</div></div>
            <div style={{ padding: 12, border: "1px solid var(--b)", borderRadius: 10 }}><b>{angka(ringkas.ada)}</b><div className="m">Aset sudah ada</div></div>
            <div style={{ padding: 12, border: "1px solid var(--b)", borderRadius: 10 }}><b>{angka(ringkas.tanpaTanggal)}</b><div className="m">Tetap disimpan tanpa tanggal</div></div>
          </div>
          <div className="sc scy" style={{ maxHeight: 480 }}>
            <table>
              <thead><tr><th>Ikut</th><th>Baris</th><th>Tanggal</th><th>Nama aset</th><th>Kota</th><th>Program</th><th>PM</th><th>Bantuan</th><th>Status Data Aset</th></tr></thead>
              <tbody>
                {baris.map((r, i) => (
                  <tr key={`${r.no}-${i}`}>
                    <td><input type="checkbox" checked={r.ikut} disabled={!!r.galat} onChange={(e) => ubah(i, { ikut: e.target.checked })} aria-label={`Ikutkan baris ${r.no}`} /></td>
                    <td>{r.no}</td>
                    <td>{r.tanggal || <span className="m">Kosong</span>}</td>
                    <td title={r.nama}>{r.nama || '-'}</td>
                    <td>{r.kota || '-'}</td>
                    <td>{r.program || '-'}</td>
                    <td>{r.pm == null ? '-' : angka(r.pm)}</td>
                    <td>{r.bantuan == null ? '-' : `${angka(r.bantuan)} ${r.satuan}`}</td>
                    <td>{r.galat ? <span style={{ color: 'var(--r)' }}>{r.galat}</span> : r.statusAset === 'ada' ? <span style={{ color: 'var(--a)' }}>✓ Ditautkan ke aset lama</span> : r.statusAset === 'ikut' ? <span style={{ color: 'var(--a)' }}>↳ Aset dibuat dari baris lain</span> : <span style={{ color: 'var(--o-text)' }}>＋ Buat aset baru</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="m" style={{ marginTop: 8 }}>
            Semua baris yang dicentang akan diproses. Baris dengan nama aset yang sudah terdaftar akan ditautkan ke aset tersebut; nama baru dibuat sebagai aset baru. Data asli setiap baris tetap diarsipkan agar informasi seperti jumlah bantuan, satuan, pelaksana, relawan, sumber dana, keterangan, dan tautan dokumentasi tidak hilang.
          </div>
          {ringkas.galat > 0 && <div className="err" style={{ marginTop: 8 }}>{ringkas.galat} baris tidak bisa dipilih karena tidak memiliki nama aset.</div>}
          {galat && <div className="err" style={{ marginTop: 8 }}>{galat}</div>}
          <div className="f">
            <button type="button" disabled={busy || dipilih.length === 0} onClick={impor}>{busy ? 'Mengimpor seluruh data…' : `Impor ${angka(dipilih.length)} baris ke Data Aset`}</button>
            <button type="button" className="sec" disabled={busy} onClick={() => { setBaris(null); setGalat('') }}>Batal</button>
          </div>
        </div>
      )}
    </>
  )
}
