'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { uploadFoto } from '@/lib/storage'
import { compressImage, fmt } from '@/lib/util'
import { KOSONG } from '@/lib/riwayat'

const tgl = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
const hariIni = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const num = (v) => (v === '' || v == null ? null : Number(v))
const teks = (v) => String(v ?? '').trim() || null

function FormImpl({ aset, awal, selesai, batal }) {
  const [f, setF] = useState(() => (awal ? { ...awal.raw, foto_urls: awal.raw.foto_urls || [] } : {
    tanggal: hariIni(), program: aset.program || '', jumlah_pm: aset.jumlah_pm ?? '', jumlah_bantuan: '',
    satuan: aset.program === 'FFC' ? 'porsi' : aset.program === 'BUYD' ? 'kg' : '', pelaksana: '', relawan: '', sumber_dana: '',
    keterangan: '', link_dokumentasi: '', foto_urls: [],
  }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF((c) => ({ ...c, [k]: e.target.value }))
  const inp = (k, l, t = 'text', extra = {}) => <label>{l}<input type={t} value={f[k] ?? ''} onChange={set(k)} {...extra} /></label>

  async function tambahFoto(e) {
    const files = [...e.target.files].slice(0, 10 - f.foto_urls.length)
    e.target.value = ''
    if (!files.length) return
    setBusy(true); setErr('')
    try {
      const urls = []
      for (const file of files) urls.push(await uploadFoto('implementasi', await compressImage(file)))
      setF((x) => ({ ...x, foto_urls: [...x.foto_urls, ...urls] }))
    } catch (er) { setErr('Gagal mengunggah foto: ' + er.message) }
    setBusy(false)
  }
  async function simpan() {
    if (!f.tanggal) return setErr('Tanggal implementasi wajib diisi')
    if (f.tanggal > hariIni()) return setErr('Tanggal tidak boleh di masa depan. Untuk aksi yang akan datang, gunakan Jadwal Aksi.')
    const link = teks(f.link_dokumentasi)
    if (link && !/^https?:\/\//i.test(link)) return setErr('Link dokumentasi harus diawali http:// atau https://')
    const row = {
      aset_id: aset.id, tanggal: f.tanggal, program: f.program || null, jumlah_pm: num(f.jumlah_pm), jumlah_bantuan: num(f.jumlah_bantuan),
      satuan: teks(f.satuan), pelaksana: teks(f.pelaksana), relawan: teks(f.relawan), sumber_dana: teks(f.sumber_dana),
      keterangan: teks(f.keterangan), link_dokumentasi: link, foto_urls: f.foto_urls,
    }
    setBusy(true); setErr('')
    const r = awal ? await supabase.from('implementasi_aset').update(row).eq('id', awal.id) : await supabase.from('implementasi_aset').insert(row)
    if (r.error) {
      setBusy(false)
      return setErr(/find the table|does not exist/.test(r.error.message) ? 'Tabel riwayat belum ada. Jalankan migrasi_v13.sql di Supabase SQL Editor.' : r.error.message)
    }
    // samakan penanda di data aset (sudah implementasi + implementasi terakhir)
    const lebihBaru = !aset.implementasi_terakhir || f.tanggal > aset.implementasi_terakhir
    if (lebihBaru || !aset.sudah_implementasi) {
      await supabase.from('aset').update({ sudah_implementasi: true, implementasi_terakhir: lebihBaru ? f.tanggal : aset.implementasi_terakhir }).eq('id', aset.id)
    }
    setBusy(false); selesai()
  }
  return (
    <div className="card" style={{ margin: '10px 0' }}>
      <h3 style={{ marginTop: 0 }}>{awal ? 'Edit catatan implementasi' : 'Catat implementasi'}</h3>
      <div className="m">Untuk implementasi yang sudah lewat (bulan atau tahun sebelumnya), pilih tanggalnya di bawah.</div>
      {inp('tanggal', 'Tanggal implementasi *', 'date', { max: hariIni() })}
      <label>Program<select value={f.program || ''} onChange={set('program')}><option value="">-</option><option>FFC</option><option>BUYD</option></select></label>
      <div className="grid">
        {inp('jumlah_pm', 'Jumlah penerima manfaat', 'number', { min: 0 })}
        {inp('jumlah_bantuan', 'Jumlah bantuan', 'number', { min: 0, step: 'any' })}
        {inp('satuan', 'Satuan (porsi / kg / paket)')}
      </div>
      {inp('pelaksana', 'Pelaksana / lembaga')}{inp('relawan', 'Relawan yang bertugas')}{inp('sumber_dana', 'Sumber dana')}
      <label>Keterangan / catatan implementasi<textarea rows={3} value={f.keterangan ?? ''} onChange={set('keterangan')} maxLength={3000} /></label>
      {inp('link_dokumentasi', 'Link dokumentasi (Google Drive / lainnya)', 'text', { inputMode: 'url', placeholder: 'https://drive.google.com/…' })}
      <label>Foto dokumentasi (maks. 10)</label>
      <div className="thumbs">
        {f.foto_urls.map((u, i) => (
          <div className="thumb" key={u}><img src={u} alt={`foto ${i + 1}`} />
            <button type="button" onClick={() => setF((x) => ({ ...x, foto_urls: x.foto_urls.filter((y) => y !== u) }))} aria-label="Hapus foto">×</button></div>))}
      </div>
      {f.foto_urls.length < 10 && <input type="file" accept="image/*" multiple onChange={tambahFoto} disabled={busy} style={{ marginTop: 8 }} />}
      {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}
      <div className="f"><button type="button" disabled={busy} onClick={simpan}>{busy ? 'Memproses…' : 'Simpan'}</button><button type="button" className="sec" disabled={busy} onClick={batal}>Batal</button></div>
    </div>
  )
}

// Riwayat implementasi satu aset. editable=true (PIC): bisa tambah, edit, hapus catatan manual. editable=false (leaders): hanya lihat.
export default function RiwayatImplementasi({ aset, riwayat = KOSONG, editable = false, onChanged, err }) {
  const [form, setForm] = useState(null) // null | 'baru' | entri yang diedit
  const [galat, setGalat] = useState('')
  const tahunIni = new Date().getFullYear()
  const tahun = Object.entries(riwayat.perTahun).sort((a, b) => b[0].localeCompare(a[0]))

  async function hapus(e) {
    if (!confirm(`Hapus catatan implementasi tanggal ${tgl(e.tanggal)}?`)) return
    const { error } = await supabase.from('implementasi_aset').delete().eq('id', e.id)
    if (error) return setGalat(error.message)
    onChanged?.()
  }
  return (
    <div>
      <div className="f" style={{ margin: '4px 0' }}>
        <span className="badge" style={{ fontSize: 13 }}>Tahun {tahunIni}: {riwayat.tahunIni}×</span>
        <span className="badge" style={{ fontSize: 13 }}>Total: {riwayat.total}×</span>
        {riwayat.terakhir && <span className="m">Terakhir {tgl(riwayat.terakhir)}</span>}
      </div>
      {tahun.length > 0 && <div className="m">Per tahun: {tahun.map(([y, n]) => `${y}: ${n}×`).join(' · ')}</div>}
      {err && <div className="m" style={{ color: 'var(--r)' }}>{err}</div>}
      {galat && <div className="err">{galat}</div>}
      {editable && !form && <div className="f"><button type="button" onClick={() => setForm('baru')}>+ Catat implementasi</button></div>}
      {editable && form && <FormImpl aset={aset} awal={form === 'baru' ? null : form} batal={() => setForm(null)} selesai={() => { setForm(null); onChanged?.() }} />}
      {riwayat.list.length === 0 && <div className="m" style={{ marginTop: 8 }}>Belum ada riwayat implementasi{editable ? '. Tambahkan lewat tombol di atas, atau lewat Jadwal Aksi.' : '.'}</div>}
      {riwayat.list.map((e) => (
        <div className="card" key={e.key} style={{ margin: '8px 0', padding: 12 }}>
          <div className="f" style={{ margin: 0, justifyContent: 'space-between' }}>
            <b>{tgl(e.tanggal)}</b>
            <span>
              {e.program && <span className={`tag ${e.program}`}>{e.program}</span>}{' '}
              <span className="m">{e.sumber === 'jadwal' ? 'laporan dari Jadwal Aksi' : 'catatan manual'}</span>
            </span>
          </div>
          <div className="m" style={{ marginTop: 4 }}>
            {[e.pm != null && `${fmt(e.pm)} penerima manfaat`, e.bantuan != null && `${fmt(e.bantuan)} ${e.satuan || ''}`.trim(), e.pelaksana && `Pelaksana: ${e.pelaksana}`, e.relawan && `Relawan: ${e.relawan}`, e.dana && `Dana: ${e.dana}`].filter(Boolean).join(' · ') || 'Tanpa rincian'}
          </div>
          {e.story && <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}><b>Story implementasi</b><br />{e.story}</div>}
          {e.keterangan && <div style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{e.keterangan}</div>}
          {e.link && <div style={{ marginTop: 4 }}><a href={e.link} target="_blank" rel="noreferrer">📎 Buka link dokumentasi ↗</a></div>}
          {e.foto.length > 0 && <div className="thumbs">{e.foto.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`foto ${i + 1}`} loading="lazy" /></a>)}</div>}
          {editable && e.sumber === 'manual' && (
            <div className="f" style={{ marginBottom: 0 }}>
              <button type="button" className="sec" onClick={() => setForm(e)}>Edit</button>
              <button type="button" className="sec" style={{ color: '#d14343' }} onClick={() => hapus(e)}>Hapus</button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
