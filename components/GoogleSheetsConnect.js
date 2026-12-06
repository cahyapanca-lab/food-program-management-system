'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function GoogleSheetsConnect({ rabId, rabTitle }) {
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [syncing, setSyncing] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [sheetUrl, setSheetUrl] = useState('')
  const [previousSheetUrl, setPreviousSheetUrl] = useState('')
  const [repairNeeded, setRepairNeeded] = useState(false)

  async function getSessionToken() {
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    if (sessionError) throw sessionError
    if (!session?.access_token) throw new Error('Sesi FPMS tidak ditemukan. Silakan login ulang.')
    return session.access_token
  }

  async function connect() {
    setLoading(true)
    setError('')
    setMessage('')
    try {
      const accessToken = await getSessionToken()
      const response = await fetch('/api/google/connect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok || !result.url) throw new Error(result.error || 'Gagal memulai koneksi Google.')
      window.location.assign(result.url)
    } catch (e) {
      setError(e?.message || 'Koneksi Google gagal dimulai.')
      setLoading(false)
    }
  }

  async function syncSpreadsheet(direction) {
    if (!rabId || !sheetUrl) return
    const toSheet = direction === 'to_sheet'
    const confirmed = window.confirm(toSheet
      ? 'Kirim data FPMS ke Google Sheets? Isi tabel rincian di Sheets akan diperbarui mengikuti data FPMS.'
      : 'Tarik perubahan dari Google Sheets ke FPMS? Data rincian yang sama di FPMS akan diperbarui. Penghapusan baris di Sheets tidak akan menghapus item di FPMS.')
    if (!confirmed) return

    setSyncing(direction)
    setError('')
    setMessage('')
    try {
      const accessToken = await getSessionToken()
      const response = await fetch('/api/google/sheets/sync', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ rab_id: Number(rabId), direction }),
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error(result.error || 'Sinkronisasi Google Sheets gagal.')
      setRepairNeeded(false)
      setMessage(toSheet
        ? `Selesai. ${result.exported || 0} item RAB dikirim dari FPMS ke Google Sheets.`
        : `Selesai. ${result.updated || 0} item diperbarui dan ${result.inserted || 0} item baru ditambahkan ke FPMS. Perubahan ringkasan: ${result.header_updated ? 'ya' : 'tidak'}.`)
    } catch (e) {
      const message = e?.message || 'Sinkronisasi Google Sheets gagal.'
      setError(message)
      setRepairNeeded(toSheet && /Header tabel rincian RAB tidak ditemukan|Bagian Bantuan Implementasi tidak ditemukan|Bagian Operasional tidak ditemukan|Baris Total tidak ditemukan/i.test(message))
    } finally {
      setSyncing('')
    }
  }

  async function createSpreadsheet(forceRecreate = false) {
    forceRecreate = forceRecreate === true
    if (!rabId) return
    if (forceRecreate && !window.confirm('Buat spreadsheet SOP baru dari data FPMS? Spreadsheet lama tidak dihapus dan tetap tersimpan di Google Drive sebagai cadangan. Tautan aktif RAB ini akan beralih ke spreadsheet baru.')) return
    setCreating(true)
    setError('')
    setMessage('')
    if (!forceRecreate) {
      setSheetUrl('')
      setPreviousSheetUrl('')
    }
    try {
      const accessToken = await getSessionToken()
      const response = await fetch('/api/google/sheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ rab_id: Number(rabId), force_recreate: forceRecreate }),
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok || !result.url) throw new Error(result.error || 'Gagal membuat Google Sheets RAB.')
      setSheetUrl(result.url)
      setPreviousSheetUrl(result.previous_url || '')
      setRepairNeeded(false)
      setMessage(forceRecreate
        ? (result.previous_deleted
          ? 'Pemulihan berhasil. Spreadsheet lama sudah dihapus dari Google Drive dan spreadsheet SOP baru sudah aktif.'
          : result.previous_delete_warning
            ? `Spreadsheet SOP baru sudah aktif. Peringatan penghapusan file lama: ${result.previous_delete_warning}`
            : 'Spreadsheet SOP baru berhasil dibuat dan sudah aktif.')
        : result.replaced_legacy
          ? 'Spreadsheet RAB diperbarui ke format SOP. File format sebelumnya tetap tersimpan di Google Drive sebagai cadangan.'
          : result.existing ? 'Spreadsheet untuk RAB ini sudah tersedia.' : 'Google Sheets RAB berhasil dibuat.')
      if (result.sharing_warning) setMessage((current) => `${current} ${result.sharing_warning}`)
      else if (result.domain_shared) setMessage((current) => `${current} Sudah dibagikan sebagai editor ke akun dalam domain sekolahrelawan.org.`)
    } catch (e) {
      setError(e?.message || 'Gagal membuat Google Sheets RAB.')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 12, padding: 12, border: '1px solid var(--line, #dce3df)', borderRadius: 12 }}>
      <div style={{ minWidth: 220, flex: 1 }}>
        <b>{rabId ? 'Google Sheets dokumen RAB' : 'Integrasi Google Sheets untuk RAB'}</b>
        <div className="m" style={{ marginTop: 4 }}>
          {rabId
            ? `Buat atau buka spreadsheet untuk ${rabTitle || `RAB #${rabId}`}. Sinkronisasi belum otomatis real-time: gunakan tombol Kirim FPMS → Sheets atau Tarik Sheets → FPMS untuk memperbarui data.`
            : 'Hubungkan akun Google Workspace agar FPMS dapat menyiapkan spreadsheet RAB.'}
        </div>
        {message && <div className="ok" role="status" style={{ marginTop: 8 }}>{message}</div>}
        {error && <div className="err" role="alert" style={{ marginTop: 8 }}>{error}</div>}
        {sheetUrl && <div style={{ marginTop: 8 }}><a href={sheetUrl} target="_blank" rel="noreferrer">Buka Google Sheets RAB ↗</a></div>}
        {previousSheetUrl && <div style={{ marginTop: 6, fontSize: 12 }}><a href={previousSheetUrl} target="_blank" rel="noreferrer">Buka spreadsheet format sebelumnya (cadangan) ↗</a></div>}
      </div>
      {rabId ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => createSpreadsheet(false)} disabled={creating || Boolean(syncing)}>
            {creating ? 'Menyiapkan spreadsheet…' : 'Buat / Buka Google Sheets'}
          </button>
          {sheetUrl && (
            <>
              {repairNeeded && <button type="button" className="sec" onClick={() => createSpreadsheet(true)} disabled={creating || Boolean(syncing)}>
                {creating ? 'Memulihkan…' : 'Pulihkan format SOP (buat ulang Sheets)'}
              </button>}
              <button type="button" onClick={() => syncSpreadsheet('to_sheet')} disabled={creating || Boolean(syncing)}>
                {syncing === 'to_sheet' ? 'Mengirim…' : 'Kirim FPMS → Sheets'}
              </button>
              <button type="button" onClick={() => syncSpreadsheet('from_sheet')} disabled={creating || Boolean(syncing)}>
                {syncing === 'from_sheet' ? 'Menarik…' : 'Tarik Sheets → FPMS'}
              </button>
            </>
          )}
        </div>
      ) : (
        <button type="button" onClick={connect} disabled={loading}>
          {loading ? 'Menghubungkan…' : 'Hubungkan Google'}
        </button>
      )}
    </div>
  )
}
