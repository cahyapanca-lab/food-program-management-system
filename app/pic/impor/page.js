'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { loadLib } from '@/lib/loadlib'
import { excelRows } from '@/lib/ekspor'
import { bangunRiwayat } from '@/lib/riwayat'
import { siapkanBaris, keBarisDb, KOLOM_TEMPLATE } from '@/lib/impor'
import { iso } from '@/lib/util'
import TombolUnduh from '@/components/TombolUnduh'

const STATUS = {
  ya: ['✅ Cocok', 'var(--a)'], mirip: ['🟡 Mirip, periksa', 'var(--o)'], tidak: ['❌ Aset belum dipilih', 'var(--r)'],
}

export default function ImporPage() {
  const { rows: aset } = useTable('aset', { order: 'nama' })
  const { rows: jadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: impl, reload: reloadImpl, error: errImpl } = useTable('implementasi_aset', { order: 'id' })
  const [tempel, setTempel] = useState('')
  const [baris, setBaris] = useState(null)
  const [pesan, setPesan] = useState('')
  const [galat, setGalat] = useState('')
  const [busy, setBusy] = useState(false)
  const [hasil, setHasil] = useState('')

  // tanggal+aset yang sudah tercatat (catatan manual + aksi Terlaksana), untuk mencegah data ganda
  const adaKey = useMemo(() => {
    const s = new Set()
    bangunRiwayat(aset, jadwal, impl).forEach((r, id) => r.list.forEach((e) => s.add(`${id}|${e.tanggal}`)))
    return s
  }, [aset, jadwal, impl])

  async function bacaTeks(teks, csv = true) {
    setGalat(''); setHasil('')
    try {
      const X = await loadLib('xlsx')
      const wb = X.read(teks, { type: csv ? 'string' : 'array', raw: true })
      const rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true })
      if (!rows.length) return setGalat('Tidak ada baris data. Pastikan baris pertama berisi judul kolom (Tanggal, Nama aset, …).')
      const b = siapkanBaris(rows, aset, adaKey, iso(new Date()))
      if (!b.length) return setGalat('Tidak ada baris yang terbaca. Cek judul kolom dengan template.')
      setBaris(b)
    } catch (e) { setGalat(e.message || 'File tidak bisa dibaca') }
  }
  async function pilihFile(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (/\.csv$|\.txt$|\.tsv$/i.test(f.name)) bacaTeks(await f.text(), true)
    else bacaTeks(await f.arrayBuffer(), false)
  }
  const ubah = (i, patch) => setBaris((b) => b.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  function pilihAset(i, v) {
    const a = aset.find((x) => String(x.id) === v)
    const key = a ? `${a.id}|${baris[i].tanggal}` : ''
    const ganda = !!key && (adaKey.has(key) || baris.some((r, k) => k !== i && r.ikut && r.asetId === a.id && r.tanggal === baris[i].tanggal))
    ubah(i, { asetId: a ? a.id : null, cocok: a ? 'ya' : 'tidak', ganda, program: baris[i].program || a?.program || '', ikut: !!a && !ganda && !baris[i].galat })
  }

  const dipilih = (baris || []).filter((r) => r.ikut && r.asetId && !r.galat)
  const ringkas = baris && {
    total: baris.length, siap: baris.filter((r) => r.cocok === 'ya' && !r.ganda && !r.galat).length,
    ganda: baris.filter((r) => r.ganda).length, perlu: baris.filter((r) => r.cocok !== 'ya' && !r.galat).length, galat: baris.filter((r) => r.galat).length,
  }

  async function impor() {
    setBusy(true); setGalat(''); setHasil('')
    const data = dipilih.map(keBarisDb)
    for (let i = 0; i < data.length; i += 100) {
      const { error } = await supabase.from('implementasi_aset').insert(data.slice(i, i + 100))
      if (error) {
        setBusy(false)
        reloadImpl()
        return setGalat((/find the table|does not exist/.test(error.message) ? 'Tabel riwayat belum ada. Jalankan migrasi_v13.sql di Supabase SQL Editor. ' : '') + `Berhenti di baris ke-${i + 1}: ${error.message}. ${i} baris sebelumnya sudah masuk.`)
      }
    }
    // perbarui penanda "sudah implementasi" dan tanggal implementasi terakhir pada aset
    const terakhir = new Map()
    dipilih.forEach((r) => { if (!terakhir.has(r.asetId) || r.tanggal > terakhir.get(r.asetId)) terakhir.set(r.asetId, r.tanggal) })
    const tugas = [...terakhir.entries()].map(([id, t]) => {
      const a = aset.find((x) => x.id === id)
      const baru = !a?.implementasi_terakhir || t > a.implementasi_terakhir
      return (baru || !a?.sudah_implementasi) ? supabase.from('aset').update({ sudah_implementasi: true, implementasi_terakhir: baru ? t : a.implementasi_terakhir }).eq('id', id) : null
    }).filter(Boolean)
    for (let i = 0; i < tugas.length; i += 10) await Promise.all(tugas.slice(i, i + 10))
    setBusy(false); reloadImpl()
    setHasil(`✅ ${data.length} data lama berhasil diimpor ke ${terakhir.size} aset. Cek di Story Aset atau Data Aset > Detail > Riwayat implementasi.`)
    setBaris(null); setTempel('')
  }

  const unduhTemplate = () => excelRows([{
    Tanggal: '2026-01-15', 'Nama aset': aset[0]?.nama || 'Nama aset persis seperti di Data Aset', Kota: aset[0]?.kota || '', Program: aset[0]?.program || 'FFC',
    'Jumlah PM': 100, 'Jumlah bantuan': 100, Satuan: 'porsi', Pelaksana: 'SR', Relawan: 'Nama A, Nama B', 'Sumber dana': '',
    'Keterangan / story': 'Cerita singkat pelaksanaan', 'Link dokumentasi': '',
  }], 'Data lama', 'Template_Impor_Data_Lama.xlsx')

  return (
    <>
      <h1>Impor Data Lama</h1>
      <div className="m">Masukkan aksi dari Januari dan bulan-bulan lalu sekaligus. Nama aset dicocokkan otomatis, lalu datanya tampil di Story Aset dan Riwayat implementasi.</div>
      {errImpl && <div className="err">Tabel riwayat belum terbaca ({errImpl}). Jalankan migrasi_v13.sql bila belum.</div>}
      {hasil && <div className="card ok">{hasil} <Link href="/pic/story">Buka Story Aset →</Link></div>}

      <div className="card">
        <h2>1. Siapkan data</h2>
        <div className="f" style={{ marginTop: 0 }}>
          <TombolUnduh label="⬇ Template Excel" onRun={unduhTemplate} />
          <label className="btn-line" style={{ cursor: 'pointer', margin: 0, color: 'var(--t)' }}>📂 Pilih file Excel / CSV
            <input type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" onChange={pilihFile} style={{ display: 'none' }} />
          </label>
        </div>
        <div className="m">Kolom: {KOLOM_TEMPLATE.join(', ')}. Wajib: Tanggal dan Nama aset. Format tanggal bebas (2026-01-15, 15/01/2026, 15 Januari 2026).</div>
        <label>Atau tempel langsung dari Excel (termasuk baris judul kolom)
          <textarea rows={4} value={tempel} onChange={(e) => setTempel(e.target.value)} placeholder={'Tanggal\tNama aset\tProgram\tJumlah bantuan\n15/01/2026\tPondok Contoh\tFFC\t100'} />
        </label>
        <div className="f"><button type="button" disabled={!tempel.trim()} onClick={() => bacaTeks(tempel, true)}>Baca data tempelan</button></div>
        {galat && <div className="err">{galat}</div>}
      </div>

      {baris && (
        <div className="card">
          <h2>2. Periksa lalu impor</h2>
          <div className="f" style={{ margin: '0 0 6px' }}>
            <span className="badge" style={{ background: 'var(--a)' }}>{ringkas.siap} siap</span>
            {ringkas.perlu > 0 && <span className="badge" style={{ background: 'var(--o)' }}>{ringkas.perlu} perlu dipilih asetnya</span>}
            {ringkas.ganda > 0 && <span className="badge" style={{ background: '#64748b' }}>{ringkas.ganda} sudah ada (dilewati)</span>}
            {ringkas.galat > 0 && <span className="badge" style={{ background: 'var(--r)' }}>{ringkas.galat} salah format</span>}
            <span className="m">dari {ringkas.total} baris</span>
          </div>
          <div className="scy" style={{ maxHeight: 420 }}>
            <table>
              <thead><tr><th>Ikut</th><th>Baris</th><th>Tanggal</th><th>Nama di file</th><th>Aset di aplikasi</th><th>Status</th><th>Program</th><th>Bantuan</th></tr></thead>
              <tbody>
                {baris.map((r, i) => (
                  <tr key={r.no}>
                    <td><input type="checkbox" checked={r.ikut} disabled={!r.asetId || !!r.galat} onChange={(e) => ubah(i, { ikut: e.target.checked })} aria-label={`Ikutkan baris ${r.no}`} /></td>
                    <td>{r.no}</td>
                    <td>{r.tanggal || '-'}</td>
                    <td title={r.nama}>{r.nama || '-'}</td>
                    <td style={{ overflow: 'visible', maxWidth: 'none' }}>
                      <select value={r.asetId ?? ''} onChange={(e) => pilihAset(i, e.target.value)} style={{ maxWidth: 220, padding: '5px 8px' }}>
                        <option value="">- pilih aset -</option>
                        {aset.map((a) => <option key={a.id} value={a.id}>{a.nama}{a.kota ? ` (${a.kota})` : ''}</option>)}
                      </select>
                    </td>
                    <td style={{ color: r.galat ? 'var(--r)' : r.ganda ? 'var(--m)' : STATUS[r.cocok][1] }}>{r.galat || (r.ganda ? '⏭ Sudah ada' : STATUS[r.cocok][0])}</td>
                    <td>{r.program || '-'}</td>
                    <td>{r.bantuan != null ? `${r.bantuan} ${r.satuan}` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="m" style={{ marginTop: 6 }}>Baris "sudah ada" = aset dan tanggal yang sama sudah tercatat, jadi dilewati agar tidak dihitung dua kali. Centang manual bila memang berbeda.</div>
          <div className="f">
            <button type="button" disabled={busy || dipilih.length === 0} onClick={impor}>{busy ? 'Mengimpor…' : `Impor ${dipilih.length} data`}</button>
            <button type="button" className="sec" disabled={busy} onClick={() => setBaris(null)}>Batal</button>
          </div>
        </div>
      )}
    </>
  )
}
