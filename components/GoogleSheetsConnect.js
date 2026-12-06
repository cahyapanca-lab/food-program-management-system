'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function GoogleSheetsConnect({ rabId, rabTitle }) {
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [sheetUrl, setSheetUrl] = useState('')
  const [previousSheetUrl, setPreviousSheetUrl] = useState('')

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

  async function createSpreadsheet() {
    if (!rabId) return
    setCreating(true)
    setError('')
    setMessage('')
    setSheetUrl('')
    setPreviousSheetUrl('')
    try {
      const accessToken = await getSessionToken()
      const response = await fetch('/api/google/sheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ rab_id: Number(rabId) }),
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok || !result.url) throw new Error(result.error || 'Gagal membuat Google Sheets RAB.')
      setSheetUrl(result.url)
      setPreviousSheetUrl(result.previous_url || '')
      setMessage(result.replaced_legacy
        ? 'Spreadsheet RAB diperbarui ke format SOP. File sebelumnya tetap disimpan di Google Drive sebagai cadangan.'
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
            ? `Buat atau buka spreadsheet untuk ${rabTitle || `RAB #${rabId}`}. Data ringkasan dan rincian akan disalin dari FPMS.`
            : 'Hubungkan akun Google Workspace agar FPMS dapat menyiapkan spreadsheet RAB.'}
        </div>
        {message && <div className="ok" role="status" style={{ marginTop: 8 }}>{message}</div>}
        {error && <div className="err" role="alert" style={{ marginTop: 8 }}>{error}</div>}
        {sheetUrl && <div style={{ marginTop: 8 }}><a href={sheetUrl} target="_blank" rel="noreferrer">Buka Google Sheets RAB ↗</a></div>}
        {previousSheetUrl && <div style={{ marginTop: 6, fontSize: 12 }}><a href={previousSheetUrl} target="_blank" rel="noreferrer">Buka spreadsheet format sebelumnya (cadangan) ↗</a></div>}
      </div>
      {rabId ? (
        <button type="button" onClick={createSpreadsheet} disabled={creating}>
          {creating ? 'Menyiapkan spreadsheet…' : 'Buat / Buka Google Sheets'}
        </button>
      ) : (
        <button type="button" onClick={connect} disabled={loading}>
          {loading ? 'Menghubungkan…' : 'Hubungkan Google'}
        </button>
      )}
    </div>
  )
}
