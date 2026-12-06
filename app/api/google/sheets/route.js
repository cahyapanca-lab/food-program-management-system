import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { decryptRefreshToken, getOAuthConfig, getSupabaseAdmin } from '@/lib/googleOAuthServer'

export const runtime = 'nodejs'

function apiError(message, status = 400) {
  return NextResponse.json({ error: message }, { status })
}

async function googleFetch(url, accessToken, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers || {}),
    },
    cache: 'no-store',
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = payload?.error?.message || payload?.error_description || payload?.error || 'Google API gagal memproses permintaan.'
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message))
  }
  return payload
}

const number = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}
const cleanCell = (value) => value == null ? '' : value

export async function POST(request) {
  try {
    const authHeader = request.headers.get('authorization') || ''
    const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    if (!accessToken) return apiError('Silakan login ke FPMS terlebih dahulu.', 401)

    const body = await request.json().catch(() => ({}))
    const rabId = Number(body?.rab_id)
    if (!Number.isSafeInteger(rabId) || rabId <= 0) return apiError('ID RAB tidak valid.')

    const authClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: `Bearer ${accessToken}` } },
      }
    )
    const { data: { user }, error: authError } = await authClient.auth.getUser(accessToken)
    if (authError || !user) return apiError('Sesi FPMS tidak valid. Silakan login ulang.', 401)

    // Match the existing FPMS role model: non-Leaders are PIC/admin;
    // Leaders are separately allowed to view RAB data from the Leaders dashboard.
    const [{ data: isLeader, error: leaderRoleError }, { data: isPic, error: picRoleError }] = await Promise.all([
      authClient.rpc('is_leader'),
      authClient.rpc('is_admin'),
    ])
    if (leaderRoleError || picRoleError || (!isLeader && !isPic)) {
      return apiError('Akun ini tidak memiliki izin untuk membuat spreadsheet RAB.', 403)
    }

    const config = getOAuthConfig()
    const admin = getSupabaseAdmin()

    // Use the server-side client only after the explicit role check above.
    // Leaders do not have direct SELECT policies on rab_dokumen/rab_item.
    const { data: rab, error: rabError } = await admin
      .from('rab_dokumen')
      .select('*')
      .eq('id', rabId)
      .maybeSingle()
    if (rabError) {
      console.error('Google Sheets RAB read:', rabError)
      return apiError('Tidak dapat membaca RAB. Periksa konfigurasi database.', 500)
    }
    if (!rab) return apiError('RAB tidak ditemukan.', 404)

    const { data: items, error: itemsError } = await admin
      .from('rab_item')
      .select('*')
      .eq('rab_id', rabId)
      .order('urutan', { ascending: true })
    if (itemsError) {
      console.error('Google Sheets RAB items read:', itemsError)
      return apiError('Tidak dapat membaca rincian RAB.', 500)
    }
    const { data: connection, error: connectionError } = await admin
      .from('rab_google_sheets')
      .select('google_email, refresh_token_encrypted')
      .eq('user_id', user.id)
      .maybeSingle()
    if (connectionError) throw connectionError
    if (!connection?.refresh_token_encrypted) {
      return apiError('Akun Google belum terhubung. Klik Hubungkan Google terlebih dahulu.', 409)
    }

    // Reuse a spreadsheet already linked to this RAB to avoid duplicate files.
    const { data: existing, error: existingError } = await admin
      .from('rab_google_sheet_documents')
      .select('spreadsheet_url, google_domain_shared, sharing_warning')
      .eq('rab_id', rabId)
      .maybeSingle()
    if (existingError) {
      console.error('Google Sheets mapping read:', existingError)
      return apiError('Tabel tautan Google Sheets belum siap. Jalankan migrasi_rab_google_sheet_documents.sql di Supabase SQL Editor.', 500)
    }
    if (existing?.spreadsheet_url) {
      return NextResponse.json({
        url: existing.spreadsheet_url,
        existing: true,
        domain_shared: Boolean(existing.google_domain_shared),
        sharing_warning: existing.sharing_warning || null,
      })
    }

    const refreshToken = decryptRefreshToken(connection.refresh_token_encrypted, config.encryptionKey)
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
      cache: 'no-store',
    })
    const tokenPayload = await tokenResponse.json().catch(() => ({}))
    if (!tokenResponse.ok || !tokenPayload.access_token) {
      console.error('Google access token refresh failed:', tokenPayload.error || tokenPayload.error_description)
      return apiError('Akses Google perlu diperbarui. Putuskan akses FPMS di akun Google lalu hubungkan ulang.', 401)
    }
    const googleAccessToken = tokenPayload.access_token

    const safeTitle = String(rab.judul || `RAB ${rab.program || ''}`).replace(/[\\/:*?"<>|]/g, '-').slice(0, 150)
    const title = `FPMS - ${safeTitle}`
    const spreadsheetRequest = {
      properties: { title, locale: 'id', timeZone: 'Asia/Jakarta' },
      sheets: [
        { properties: { sheetId: 0, title: 'Ringkasan RAB', gridProperties: { frozenRowCount: 1 } } },
        { properties: { sheetId: 1, title: 'Rincian RAB', gridProperties: { frozenRowCount: 1 } } },
      ],
    }
    let spreadsheet
    try {
      spreadsheet = await googleFetch('https://sheets.googleapis.com/v4/spreadsheets', googleAccessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(spreadsheetRequest),
      })
    } catch (localeError) {
      // Google Sheets does not accept every language-country locale combination.
      // Retry without an explicit locale, while keeping the spreadsheet time zone.
      if (!/unsupported locale/i.test(localeError?.message || '')) throw localeError
      delete spreadsheetRequest.properties.locale
      spreadsheet = await googleFetch('https://sheets.googleapis.com/v4/spreadsheets', googleAccessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(spreadsheetRequest),
      })
    }
    const spreadsheetId = spreadsheet.spreadsheetId
    const spreadsheetUrl = spreadsheet.spreadsheetUrl
    if (!spreadsheetId || !spreadsheetUrl) throw new Error('Google tidak mengembalikan tautan spreadsheet.')

    const itemRows = (items || []).map((item, index) => {
      const qty = number(item.qty)
      const frequency = number(item.frekuensi, 1) || 1
      const unitPrice = number(item.harga_satuan)
      const amount = qty * frequency * unitPrice
      return [
        index + 1,
        item.jenis === 'implementasi' ? 'Implementasi' : 'Operasional',
        cleanCell(item.uraian),
        cleanCell(item.kota),
        cleanCell(item.tanggal),
        qty,
        item.jumlah_pm == null ? '' : number(item.jumlah_pm),
        frequency,
        cleanCell(item.satuan),
        unitPrice,
        amount,
        cleanCell(item.metode_estimasi),
        cleanCell(item.keterangan),
      ]
    })
    const implTotal = (items || []).filter((item) => item.jenis === 'implementasi')
      .reduce((sum, item) => sum + number(item.qty) * (number(item.frekuensi, 1) || 1) * number(item.harga_satuan), 0)
    const opsTotal = (items || []).filter((item) => item.jenis === 'operasional')
      .reduce((sum, item) => sum + number(item.qty) * (number(item.frekuensi, 1) || 1) * number(item.harga_satuan), 0)
    const summaryRows = [
      ['RINGKASAN RENCANA ANGGARAN BIAYA'],
      ['Judul RAB', cleanCell(rab.judul)],
      ['Program', cleanCell(rab.program)],
      ['Lokasi', cleanCell(rab.lokasi)],
      ['Sumber Dana', cleanCell(rab.sumber_dana)],
      ['Periode Mulai', cleanCell(rab.periode_mulai)],
      ['Periode Selesai', cleanCell(rab.periode_akhir)],
      ['Nilai Pagu / SPT (Rp)', rab.nilai_spt == null ? '' : number(rab.nilai_spt)],
      ['Status', cleanCell(rab.status)],
      ['Revisi', number(rab.revisi, 1) || 1],
      ['Total Bantuan Implementasi (Rp)', implTotal],
      ['Total Operasional (Rp)', opsTotal],
      ['TOTAL RAB (Rp)', implTotal + opsTotal],
      ['Catatan', cleanCell(rab.catatan)],
      ['Dibuat dari', 'Food Program Management System (FPMS)'],
      ['ID RAB', rabId],
    ]
    const detailRows = [
      ['No', 'Jenis', 'Uraian', 'Kota', 'Tanggal', 'Qty', 'Jumlah PM', 'Frekuensi', 'Satuan', 'Harga Satuan (Rp)', 'Jumlah (Rp)', 'Metode Estimasi', 'Keterangan'],
      ...itemRows,
    ]

    try {
      await googleFetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`, googleAccessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: [
            { range: "'Ringkasan RAB'!A1:B16", values: summaryRows },
            { range: "'Rincian RAB'!A1:M${detailRows.length}", values: detailRows },
          ],
        }),
      })

      await googleFetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, googleAccessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              repeatCell: {
                range: { sheetId: 0, startRowIndex: 0, endRowIndex: 1 },
                cell: { userEnteredFormat: { backgroundColor: { red: 0.12, green: 0.24, blue: 0.32 }, textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true, fontSize: 14 } } },
                fields: 'userEnteredFormat(backgroundColor,textFormat)',
              },
            },
            {
              repeatCell: {
                range: { sheetId: 1, startRowIndex: 0, endRowIndex: 1 },
                cell: { userEnteredFormat: { backgroundColor: { red: 0.12, green: 0.24, blue: 0.32 }, textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true } } },
                fields: 'userEnteredFormat(backgroundColor,textFormat)',
              },
            },
            { updateDimensionProperties: { range: { sheetId: 1, dimension: 'COLUMNS', startIndex: 0, endIndex: 13 }, properties: { pixelSize: 145 }, fields: 'pixelSize' } },
            { updateDimensionProperties: { range: { sheetId: 1, dimension: 'COLUMNS', startIndex: 2, endIndex: 3 }, properties: { pixelSize: 240 }, fields: 'pixelSize' } },
            { updateDimensionProperties: { range: { sheetId: 1, dimension: 'COLUMNS', startIndex: 12, endIndex: 13 }, properties: { pixelSize: 260 }, fields: 'pixelSize' } },
          ],
        }),
      })
    } catch (writeError) {
      // Do not leave a half-created document behind when writing its content fails.
      await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(spreadsheetId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${googleAccessToken}` },
        cache: 'no-store',
      }).catch(() => null)
      throw writeError
    }

    // Try to make the sheet editable for all colleagues in the same Workspace.
    // If the Workspace admin disallows domain-wide sharing, keep the file and report the warning.
    let domainShared = false
    let sharingWarning = null
    const permissionResponse = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(spreadsheetId)}/permissions?supportsAllDrives=true&sendNotificationEmail=false`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${googleAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ type: 'domain', domain: 'sekolahrelawan.org', role: 'writer', allowFileDiscovery: false }),
        cache: 'no-store',
      }
    )
    if (permissionResponse.ok) {
      domainShared = true
    } else {
      const permissionError = await permissionResponse.json().catch(() => ({}))
      sharingWarning = permissionError?.error?.message || 'Akses edit untuk seluruh domain belum dapat diaktifkan. Pemilik spreadsheet dapat membagikannya melalui Google Drive.'
      console.warn('Google Sheets domain sharing was not enabled:', permissionError?.error?.status || permissionError?.error?.code || 'unknown')
    }

    const { error: saveMappingError } = await admin.from('rab_google_sheet_documents').upsert({
      rab_id: rabId,
      created_by: user.id,
      google_spreadsheet_id: spreadsheetId,
      spreadsheet_url: spreadsheetUrl,
      google_email: connection.google_email,
      google_domain_shared: domainShared,
      sharing_warning: sharingWarning,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'rab_id' })
    if (saveMappingError) throw saveMappingError

    return NextResponse.json({
      url: spreadsheetUrl,
      existing: false,
      domain_shared: domainShared,
      sharing_warning: sharingWarning,
    })
  } catch (error) {
    console.error('Google Sheets RAB creation error:', error)
    const message = error?.message || 'Gagal membuat Google Sheets RAB.'
    if (/rab_google_sheet_documents|schema cache|does not exist/i.test(message)) {
      return apiError('Tabel tautan Google Sheets belum siap. Jalankan migrasi_rab_google_sheet_documents.sql di Supabase SQL Editor.', 500)
    }
    return apiError(message, 500)
  }
}
