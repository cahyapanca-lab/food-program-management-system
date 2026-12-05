'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { uploadDokumen, DOK_EXT } from '@/lib/storage'
import DokumenList from '@/components/DokumenList'

const BATAS_FILE = 10
const BATAS_UKURAN = 10 * 1024 * 1024
const ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'

/** Pengelola dokumen santri untuk aset yang sudah tersimpan. File disimpan privat. */
export default function DokumenSantriAset({ asetId, dokumen = [], onChange, compact = false }) {
  const input = useRef(null)
  const [daftar, setDaftar] = useState(Array.isArray(dokumen) ? dokumen : [])
  const [busy, setBusy] = useState(false)
  const [pesan, setPesan] = useState('')
  const [error, setError] = useState('')

  useEffect(() => setDaftar(Array.isArray(dokumen) ? dokumen : []), [asetId, dokumen])

  async function unggah(e) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    setError(''); setPesan('')
    if (!asetId) {
      setError('Simpan Data Aset terlebih dahulu sebelum menambahkan dokumen santri.')
      e.target.value = ''
      return
    }
    if (daftar.length + files.length > BATAS_FILE) {
      setError(`Maksimal ${BATAS_FILE} dokumen per aset. Saat ini sudah ada ${daftar.length} dokumen.`)
      e.target.value = ''
      return
    }
    const tidakValid = files.find((f) => {
      const ext = (f.name.split('.').pop() || '').toLowerCase()
      return !DOK_EXT.includes(ext) || f.size > BATAS_UKURAN
    })
    if (tidakValid) {
      const ext = (tidakValid.name.split('.').pop() || '').toLowerCase()
      setError(!DOK_EXT.includes(ext)
        ? `Format ${tidakValid.name} tidak didukung. Gunakan PDF, DOC, DOCX, JPG, PNG, atau WEBP.`
        : `Ukuran ${tidakValid.name} melebihi batas 10 MB.`)
      e.target.value = ''
      return
    }

    setBusy(true)
    const terunggah = []
    try {
      for (const file of files) terunggah.push(await uploadDokumen(file, `aset/${asetId}`))
      const berikutnya = [...daftar, ...terunggah]
      const { data, error: simpanError } = await supabase
        .from('aset')
        .update({ dokumen_santri: berikutnya })
        .eq('id', asetId)
        .select('id')
        .maybeSingle()
      if (simpanError) throw simpanError
      if (!data?.id) throw new Error('Dokumen terunggah, tetapi data aset tidak berhasil diperbarui. Periksa hak akses akun PIC.')
      setDaftar(berikutnya)
      onChange?.(berikutnya)
      setPesan(`${terunggah.length} dokumen berhasil ditambahkan.`)
    } catch (err) {
      if (terunggah.length) {
        await supabase.storage.from('dokumen_santri').remove(terunggah.map((d) => d.path)).catch(() => {})
      }
      setError(`Gagal menambahkan dokumen: ${err?.message || 'Terjadi kesalahan.'}`)
    } finally {
      setBusy(false)
      e.target.value = ''
    }
  }

  return (
    <div className="card" style={{ margin: '8px 0', padding: compact ? 10 : 14 }}>
      <div className="f" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div>
          <b>Dokumen data santri</b>
          <div className="m" style={{ fontSize: 12 }}>Privat · hanya dapat diakses PIC · {daftar.length}/{BATAS_FILE} berkas</div>
        </div>
        <button type="button" className="sec" disabled={busy || daftar.length >= BATAS_FILE} onClick={() => input.current?.click()}>
          {busy ? 'Mengunggah…' : '＋ Tambah dokumen santri'}
        </button>
        <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={unggah} disabled={busy || daftar.length >= BATAS_FILE} />
      </div>
      {daftar.length ? <DokumenList dokumen={daftar} /> : <div className="m" style={{ fontSize: 13 }}>Belum ada dokumen santri. Tambahkan daftar santri atau dokumen pendukung dalam format PDF, Word, atau gambar.</div>}
      <div className="m" style={{ fontSize: 11, marginTop: 8 }}>Maksimal 10 berkas per aset, 10 MB per berkas. Format: PDF, DOC, DOCX, JPG, PNG, WEBP.</div>
      {pesan && <div className="ok" style={{ marginTop: 8 }}>{pesan}</div>}
      {error && <div className="err" style={{ marginTop: 8 }}>{error}</div>}
    </div>
  )
}
