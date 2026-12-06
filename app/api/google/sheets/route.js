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
    const forceRecreate = body?.force_recreate === true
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
      .order('jenis', { ascending: true })
      .order('tanggal', { ascending: true, nullsFirst: true })
      .order('urutan', { ascending: true })
      .order('id', { ascending: true })
    if (itemsError) {
      console.error('Google Sheets RAB items read:', itemsError)
      return apiError('Tidak dapat membaca rincian RAB.', 500)
    }
    // Reuse current SOP spreadsheets. Older two-tab spreadsheets are upgraded
    // once to the official one-sheet SOP layout; the old file remains in Drive.
    const { data: existing, error: existingError } = await admin
      .from('rab_google_sheet_documents')
      .select('google_spreadsheet_id, spreadsheet_url, google_domain_shared, sharing_warning, template_version, created_by')
      .eq('rab_id', rabId)
      .maybeSingle()
    if (existingError) {
      console.error('Google Sheets mapping read:', existingError)
      return apiError('Tabel tautan Google Sheets belum siap. Jalankan migrasi_rab_google_sheet_documents.sql di Supabase SQL Editor.', 500)
    }
    if (existing?.spreadsheet_url && Number(existing.template_version || 1) >= 2 && !forceRecreate) {
      return NextResponse.json({
        url: existing.spreadsheet_url,
        existing: true,
        domain_shared: Boolean(existing.google_domain_shared),
        sharing_warning: existing.sharing_warning || null,
      })
    }
    const previousSpreadsheetUrl = existing?.spreadsheet_url || null

    const { data: connection, error: connectionError } = await admin
      .from('rab_google_sheets')
      .select('google_email, refresh_token_encrypted')
      .eq('user_id', forceRecreate && existing?.created_by ? existing.created_by : user.id)
      .maybeSingle()
    if (connectionError) throw connectionError
    if (!connection?.refresh_token_encrypted) {
      return apiError('Akun Google belum terhubung. Klik Hubungkan Google terlebih dahulu.', 409)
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

    // Follow the uploaded SOP workbook: one sheet, with implementation and
    // operational sections, a financial summary, and the original approvals.
    const implementationItems = (items || []).filter((item) => item.jenis === 'implementasi')
    const operationalItems = (items || []).filter((item) => item.jenis === 'operasional')
    const implementationLineCount = Math.max(6, implementationItems.length)
    const operationalLineCount = Math.max(5, operationalItems.length)
    const implementationHeaderRow = 14
    const implementationStartRow = implementationHeaderRow + 1
    const implementationEndRow = implementationStartRow + implementationLineCount - 1
    const operationalHeaderRow = implementationEndRow + 1
    const operationalStartRow = operationalHeaderRow + 1
    const operationalEndRow = operationalStartRow + operationalLineCount - 1
    const totalRow = operationalEndRow + 1
    const approvalHeaderRow = totalRow + 3
    const approvalNamesRow = totalRow + 9
    const approvalRolesRow = totalRow + 10
    const lastRow = approvalRolesRow

    let spreadsheetId = null
    let spreadsheetUrl = null
    try {
      const spreadsheetRequest = {
        properties: { title, locale: 'id', timeZone: 'Asia/Jakarta' },
        sheets: [{
          properties: {
            sheetId: 0,
            title: 'RAB',
            gridProperties: { rowCount: Math.max(60, lastRow + 5), columnCount: 14, hideGridlines: true },
          },
        }],
      }
      let spreadsheet
      try {
        spreadsheet = await googleFetch('https://sheets.googleapis.com/v4/spreadsheets', googleAccessToken, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(spreadsheetRequest),
        })
      } catch (localeError) {
        if (!/unsupported locale/i.test(localeError?.message || '')) throw localeError
        delete spreadsheetRequest.properties.locale
        spreadsheet = await googleFetch('https://sheets.googleapis.com/v4/spreadsheets', googleAccessToken, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(spreadsheetRequest),
        })
      }
      spreadsheetId = spreadsheet.spreadsheetId
      spreadsheetUrl = spreadsheet.spreadsheetUrl
      if (!spreadsheetId || !spreadsheetUrl) throw new Error('Google tidak mengembalikan tautan spreadsheet.')

      const mergeRanges = [
        ['A2:B2', 1, 2, 0, 2], ['C2:J2', 1, 2, 2, 10],
        ['A3:B3', 2, 3, 0, 2], ['C3:J3', 2, 3, 2, 10],
        ['A4:B4', 3, 4, 0, 2], ['C4:J4', 3, 4, 2, 10],
        ['A5:B5', 4, 5, 0, 2], ['C5:J5', 4, 5, 2, 10],
        ['A6:J6', 5, 6, 0, 10],
        ['B7:D7', 6, 7, 1, 4], ['E7:J7', 6, 7, 4, 10],
        ['B8:D8', 7, 8, 1, 4], ['E8:J8', 7, 8, 4, 10],
        ['B9:D9', 8, 9, 1, 4], ['E9:J9', 8, 9, 4, 10],
        ['B10:D10', 9, 10, 1, 4], ['E10:J10', 9, 10, 4, 10],
        ['A11:J11', 10, 11, 0, 10],
      ]
      mergeRanges.push(
        [`A${totalRow}:F${totalRow}`, totalRow - 1, totalRow, 0, 6],
        [`B${approvalHeaderRow}:D${approvalHeaderRow}`, approvalHeaderRow - 1, approvalHeaderRow, 1, 4],
        [`B${approvalNamesRow}:D${approvalNamesRow}`, approvalNamesRow - 1, approvalNamesRow, 1, 4],
        [`F${approvalNamesRow}:G${approvalNamesRow}`, approvalNamesRow - 1, approvalNamesRow, 5, 7],
        [`B${approvalRolesRow}:D${approvalRolesRow}`, approvalRolesRow - 1, approvalRolesRow, 1, 4],
        [`F${approvalRolesRow}:G${approvalRolesRow}`, approvalRolesRow - 1, approvalRolesRow, 5, 7],
      )

      const requests = [{
        updateDimensionProperties: {
          range: { sheetId: 0, dimension: 'COLUMNS', startIndex: 10, endIndex: 14 },
          properties: { hiddenByUser: true },
          fields: 'hiddenByUser',
        },
      }]
      for (const [, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex] of mergeRanges) {
        requests.push({
          mergeCells: {
            range: { sheetId: 0, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex },
            mergeType: 'MERGE_ALL',
          },
        })
      }

      const blackBorder = { style: 'SOLID', color: { red: 0, green: 0, blue: 0 } }
      const borderRanges = [
        { startRowIndex: 1, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: 10 },
        { startRowIndex: 6, endRowIndex: 10, startColumnIndex: 0, endColumnIndex: 10 },
        { startRowIndex: 12, endRowIndex: totalRow, startColumnIndex: 0, endColumnIndex: 10 },
      ]
      for (const range of borderRanges) {
        requests.push({
          updateBorders: {
            range: { sheetId: 0, ...range },
            top: blackBorder, bottom: blackBorder, left: blackBorder, right: blackBorder,
            innerHorizontal: blackBorder, innerVertical: blackBorder,
          },
        })
      }

      const formatRange = (startRowIndex, endRowIndex, startColumnIndex, endColumnIndex, userEnteredFormat, fields) => {
        requests.push({
          repeatCell: {
            range: { sheetId: 0, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex },
            cell: { userEnteredFormat },
            fields,
          },
        })
      }
      formatRange(0, lastRow, 0, 10,
        { textFormat: { fontFamily: 'Arial', fontSize: 10, foregroundColor: { red: 0, green: 0, blue: 0 } }, verticalAlignment: 'MIDDLE' },
        'userEnteredFormat.textFormat,userEnteredFormat.verticalAlignment')
      formatRange(1, 5, 0, 2,
        { textFormat: { bold: true }, horizontalAlignment: 'CENTER' },
        'userEnteredFormat.textFormat.bold,userEnteredFormat.horizontalAlignment')
      formatRange(6, 7, 1, 10,
        { backgroundColor: { red: 0.616, green: 0.765, blue: 0.898 }, textFormat: { bold: true }, horizontalAlignment: 'LEFT' },
        'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.bold,userEnteredFormat.horizontalAlignment')
      formatRange(9, 10, 1, 10,
        { backgroundColor: { red: 1, green: 1, blue: 0 }, textFormat: { bold: true } },
        'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.bold')
      formatRange(12, 13, 0, 10,
        { backgroundColor: { red: 0.957, green: 0.690, blue: 0.514 }, textFormat: { bold: true }, horizontalAlignment: 'CENTER', wrapStrategy: 'WRAP' },
        'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.bold,userEnteredFormat.horizontalAlignment,userEnteredFormat.wrapStrategy')
      formatRange(13, 14, 0, 10,
        { backgroundColor: { red: 0.851, green: 0.918, blue: 0.827 }, textFormat: { bold: true } },
        'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.bold')
      formatRange(operationalHeaderRow - 1, operationalHeaderRow, 0, 10,
        { backgroundColor: { red: 0.851, green: 0.918, blue: 0.827 }, textFormat: { bold: true } },
        'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.bold')
      formatRange(totalRow - 1, totalRow, 0, 10,
        { backgroundColor: { red: 0.988, green: 0.898, blue: 0.804 }, textFormat: { bold: true } },
        'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.bold')
      formatRange(14, implementationEndRow, 0, 10,
        { horizontalAlignment: 'CENTER' },
        'userEnteredFormat.horizontalAlignment')
      formatRange(operationalStartRow - 1, operationalEndRow, 0, 1,
        { horizontalAlignment: 'CENTER' },
        'userEnteredFormat.horizontalAlignment')
      formatRange(29, Math.min(lastRow, approvalRolesRow), 1, 10,
        { horizontalAlignment: 'CENTER' },
        'userEnteredFormat.horizontalAlignment')
      formatRange(0, lastRow, 0, 1,
        { horizontalAlignment: 'CENTER' },
        'userEnteredFormat.horizontalAlignment')

      // Match the SOP workbook's column proportions and currency/date formats.
      const widths = [48, 270, 90, 85, 110, 120, 120, 300, 105, 120]
      widths.forEach((pixelSize, index) => {
        requests.push({
          updateDimensionProperties: {
            range: { sheetId: 0, dimension: 'COLUMNS', startIndex: index, endIndex: index + 1 },
            properties: { pixelSize },
            fields: 'pixelSize',
          },
        })
      })
      const rowHeights = [
        [1, 5, 24], [6, 10, 22], [11, 13, 22],
        [13, 14, 22], [14, totalRow, 22],
        [totalRow + 2, approvalHeaderRow, 22],
        [approvalNamesRow - 1, approvalRolesRow, 22],
      ]
      rowHeights.forEach(([startRowIndex, endRowIndex, pixelSize]) => {
        requests.push({
          updateDimensionProperties: {
            range: { sheetId: 0, dimension: 'ROWS', startIndex: startRowIndex, endIndex: endRowIndex },
            properties: { pixelSize },
            fields: 'pixelSize',
          },
        })
      })
      // Hide default gridlines and keep the SOP layout clean.
      requests.push({
        updateSheetProperties: {
          properties: { sheetId: 0, gridProperties: { hideGridlines: true } },
          fields: 'gridProperties.hideGridlines',
        },
      })

      const valuesData = [
        { range: 'A2', values: [['KEGIATAN']] },
        { range: 'C2', values: [[cleanCell(rab.judul || rab.program)]] },
        { range: 'A3', values: [['LOKASI']] },
        { range: 'C3', values: [[cleanCell(rab.lokasi)]] },
        { range: 'A4', values: [['SUMBER DANA']] },
        { range: 'C4', values: [[cleanCell(rab.sumber_dana)]] },
        { range: 'A5', values: [['TANGGAL IMPLEMENTASI']] },
        { range: 'C5', values: [[[
          rab.periode_mulai ? String(rab.periode_mulai) : '',
          rab.periode_akhir ? String(rab.periode_akhir) : '',
        ].filter(Boolean).join(' s.d. ')]] },
        { range: 'B7', values: [['Sub Total']] },
        { range: 'B8', values: [['Bantuan Implementasi']] },
        { range: 'B9', values: [['Operasional']] },
        { range: 'B10', values: [['Total']] },
        { range: 'A13:J13', values: [['No.', 'Uraian', 'Qty', 'Frek', 'Satuan', 'Harga Satuan', 'Jumlah', 'Keterangan', 'Hari', 'Tanggal']] },
        { range: `B${implementationHeaderRow}`, values: [['Bantuan Implementasi']] },
        { range: `G${implementationHeaderRow}`, values: [[`=SUM(G${implementationStartRow}:G${implementationEndRow})`]] },
        { range: `B${operationalHeaderRow}`, values: [['Operasional']] },
        { range: `G${operationalHeaderRow}`, values: [[`=SUM(G${operationalStartRow}:G${operationalEndRow})`]] },
        { range: `A${totalRow}`, values: [['Total']] },
        { range: `G${totalRow}`, values: [[`=SUM(G${implementationHeaderRow},G${operationalHeaderRow})`]] },
        { range: 'E8', values: [[`=G${implementationHeaderRow}`]] },
        { range: 'E9', values: [[`=G${operationalHeaderRow}`]] },
        { range: 'E10', values: [['=E8+E9']] },
        { range: `B${approvalHeaderRow}`, values: [['Mengetahui']] },
        { range: `B${approvalNamesRow}`, values: [['Umar Yanto']] },
        { range: `F${approvalNamesRow}`, values: [['Abdul Manaf']] },
        { range: `I${approvalNamesRow}`, values: [['Iqun']] },
        { range: `B${approvalRolesRow}`, values: [['Senior Manager Program']] },
        { range: `F${approvalRolesRow}`, values: [['Manager of SDM']] },
        { range: `I${approvalRolesRow}`, values: [['Admin']] },
      ]

      const addItemRows = (group, startRow, defaultUnit, lineCount) => {
        for (let index = 0; index < lineCount; index += 1) {
          const row = startRow + index
          const item = group[index]
          const notes = item
            ? [
                item.keterangan ? String(item.keterangan) : '',
                item.kota ? `Kota: ${item.kota}` : '',
                item.jumlah_pm == null ? '' : `Jumlah PM: ${item.jumlah_pm}`,
                item.metode_estimasi ? `Metode estimasi: ${item.metode_estimasi}` : '',
              ].filter(Boolean).join(' | ')
            : ''
          const dateValue = item?.tanggal ? String(item.tanggal).slice(0, 10) : ''
          valuesData.push({
            range: `A${row}:N${row}`,
            values: [[
              index + 1,
              item ? cleanCell(item.uraian) : '',
              item ? number(item.qty) : '',
              item ? (number(item.frekuensi, 1) || 1) : '',
              item ? cleanCell(item.satuan || defaultUnit) : defaultUnit,
              item ? number(item.harga_satuan) : '',
              `=C${row}*D${row}*F${row}`,
              notes,
              `=IF(J${row}="","",CHOOSE(WEEKDAY(J${row}),"Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"))`,
              dateValue,
              item ? item.id : '',
              item ? cleanCell(item.kota) : '',
              item?.jumlah_pm == null ? '' : number(item.jumlah_pm),
              item ? cleanCell(item.metode_estimasi || 'manual') : '',
            ]],
          })
        }
      }
      addItemRows(implementationItems, implementationStartRow, 'Porsi x Aksi', implementationLineCount)
      addItemRows(operationalItems, operationalStartRow, 'Paket x Aksi', operationalLineCount)

      await googleFetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, googleAccessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
      })
      await googleFetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`, googleAccessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: valuesData }),
      })

      const formatRequests = [
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: implementationHeaderRow - 1, endRowIndex: totalRow, startColumnIndex: 6, endColumnIndex: 7 },
            cell: { userEnteredFormat: { numberFormat: { type: 'CURRENCY', pattern: '"Rp" #,##0;[Red]("Rp" #,##0);"-"' }, horizontalAlignment: 'RIGHT' } },
            fields: 'userEnteredFormat.numberFormat,userEnteredFormat.horizontalAlignment',
          },
        },
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: 7, endRowIndex: 10, startColumnIndex: 4, endColumnIndex: 5 },
            cell: { userEnteredFormat: { numberFormat: { type: 'CURRENCY', pattern: '"Rp" #,##0;[Red]("Rp" #,##0);"-"' }, horizontalAlignment: 'RIGHT' } },
            fields: 'userEnteredFormat.numberFormat,userEnteredFormat.horizontalAlignment',
          },
        },
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: implementationStartRow - 1, endRowIndex: implementationEndRow, startColumnIndex: 2, endColumnIndex: 4 },
            cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0.##' }, horizontalAlignment: 'CENTER' } },
            fields: 'userEnteredFormat.numberFormat,userEnteredFormat.horizontalAlignment',
          },
        },
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: operationalStartRow - 1, endRowIndex: operationalEndRow, startColumnIndex: 2, endColumnIndex: 4 },
            cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0.##' }, horizontalAlignment: 'CENTER' } },
            fields: 'userEnteredFormat.numberFormat,userEnteredFormat.horizontalAlignment',
          },
        },
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: implementationStartRow - 1, endRowIndex: operationalEndRow, startColumnIndex: 9, endColumnIndex: 10 },
            cell: { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'dd mmmm yyyy' } } },
            fields: 'userEnteredFormat.numberFormat',
          },
        },
      ]
      await googleFetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, googleAccessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: formatRequests }),
      })
    } catch (writeError) {
      // Do not leave an incomplete spreadsheet behind when creating or filling it fails.
      if (spreadsheetId) {
        await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(spreadsheetId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${googleAccessToken}` },
          cache: 'no-store',
        }).catch(() => null)
      }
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
      created_by: forceRecreate && existing?.created_by ? existing.created_by : user.id,
      google_spreadsheet_id: spreadsheetId,
      spreadsheet_url: spreadsheetUrl,
      google_email: connection.google_email,
      google_domain_shared: domainShared,
      sharing_warning: sharingWarning,
      template_version: 2,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'rab_id' })
    if (saveMappingError) throw saveMappingError

    let previousDeleted = false
    let previousDeleteWarning = null
    const previousSpreadsheetId = existing?.google_spreadsheet_id || null
    if (forceRecreate && previousSpreadsheetId && previousSpreadsheetId !== spreadsheetId) {
      const deleteResponse = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(previousSpreadsheetId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${googleAccessToken}` },
          cache: 'no-store',
        }
      )
      if (deleteResponse.ok || deleteResponse.status === 404) {
        previousDeleted = true
      } else {
        const deletePayload = await deleteResponse.json().catch(() => ({}))
        previousDeleteWarning = deletePayload?.error?.message || 'Spreadsheet lama sudah tidak menjadi tautan aktif, tetapi gagal dihapus otomatis dari Google Drive.'
        console.warn('Old RAB spreadsheet could not be deleted:', deleteResponse.status, previousDeleteWarning)
      }
    }

    return NextResponse.json({
      url: spreadsheetUrl,
      existing: false,
      replaced_legacy: Boolean(previousSpreadsheetUrl),
      previous_url: previousDeleteWarning ? previousSpreadsheetUrl : null,
      previous_deleted: previousDeleted,
      previous_delete_warning: previousDeleteWarning,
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
