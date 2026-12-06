'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function GoogleSheetsConnect() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function connect() {
    setLoading(true)
    setError('')
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      if (!session?.access_token) throw new Error('Sesi FPMS tidak ditemukan. Silakan login ulang.')

      const response = await fetch('/api/google/connect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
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

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 12, padding: 12, border: '1px solid var(--line, #dce3df)', borderRadius: 12 }}>
      <div style={{ minWidth: 220, flex: 1 }}>
        <b>Integrasi Google Sheets untuk RAB</b>
        <div className="m" style={{ marginTop: 4 }}>Hubungkan akun Google Workspace agar FPMS dapat menyiapkan akses spreadsheet RAB.</div>
        {error && <div className="err" role="alert" style={{ marginTop: 8 }}>{error}</div>}
      </div>
      <button type="button" onClick={connect} disabled={loading}>
        {loading ? 'Menghubungkan…' : 'Hubungkan Google'}
      </button>
    </div>
  )
}
