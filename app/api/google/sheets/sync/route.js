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

const cell = (row, index) => row?.[index] ?? ''
const textCell = (value) => value == null ? '' : String(value).trim()

function numericCell(value, fallback = 0) {
  if (value == null || value === '') return fallback
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback
  const normalized = String(value).trim().replace(/Rp/gi, '').replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : fallback
}

function dateCell(value) {
  if (value == null || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000).toISOString().slice(0, 10)
  }
  const raw = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10)
}

function dayName(date) {
  if (!date) return null
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', timeZone: 'UTC' })
}

function readLayout(values) {
  const rows = values || []
  // The summary section also contains "Bantuan Implementasi" and
  // "Operasional". Anchor detection to the actual detail-table header first.
  const tableHeaderIndex = rows.findIndex((row) =>
    textCell(cell(row, 0)).toLowerCase() === 'no.' &&
    textCell(cell(row, 1)).toLowerCase() === 'uraian'
  )
  if (tableHeaderIndex < 0) {
    throw new Error('Header tabel rincian RAB tidak ditemukan. Pastikan menggunakan template RAB SOP FPMS.')
  }

  const implementationIndex = rows.findIndex((row, index) =>
    index > tableHeaderIndex && textCell(cell(row, 1)) === 'Bantuan Implementasi'
  )
  if (implementationIndex < 0) {
    throw new Error('Bagian Bantuan Implementasi tidak ditemukan di bawah header tabel.')
  }

  const operationalIndex = rows.findIndex((row, index) =>
    index > implementationIndex && textCell(cell(row, 1)) === 'Operasional'
  )
  if (operationalIndex <= implementationIndex) {
    throw new Error('Bagian Operasional tidak ditemukan setelah Bantuan Implementasi.')
  }

  const totalIndex = rows.findIndex((row, index) =>
    index > operationalIndex && textCell(cell(row, 0)) === 'Total'
  )
  if (totalIndex <= operationalIndex) {
    throw new Error('Baris Total tidak ditemukan setelah rincian Operasional.')
  }

  return {
    tableHeaderRow: tableHeaderIndex + 1,
    implementationHeaderRow: implementationIndex + 1,
    operationalHeaderRow: operationalIndex + 1,
    totalRow: totalIndex + 1,
    implementationStartRow: implementationIndex + 2,
    implementationEndRow: operationalIndex,
    operationalStartRow: operationalIndex + 2,
    operationalEndRow: totalIndex,
  }
}
function hasItemData(row) {
  return [
    cell(row, 1), cell(row, 2), cell(row, 3), cell(row, 5),
    cell(row, 7), cell(row, 9), cell(row, 11), cell(row, 12), cell(row, 13),
  ].some((value) => value != null && String(value).trim() !== '')
}

async function getValues(spreadsheetId, accessToken) {
  const range = encodeURIComponent('RAB!A1:N1000')
  const result = await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  )
  return result.values || []
}

async function batchUpdateValues(spreadsheetId, accessToken, data) {
  if (!data.length) return
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data }),
    }
  )
}

async function prepareHiddenColumns(spreadsheetId, accessToken) {
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            updateSheetProperties: {
              properties: { sheetId: 0, gridProperties: { columnCount: 14 } },
              fields: 'gridProperties.columnCount',
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId: 0, dimension: 'COLUMNS', startIndex: 10, endIndex: 14 },
              properties: { hiddenByUser: true },
              fields: 'hiddenByUser',
            },
          },
        ],
      }),
    }
  )
}

async function pushFpmsToSheet({ rab, items, spreadsheetId, accessToken, admin }) {
  await prepareHiddenColumns(spreadsheetId, accessToken)
  const implementationItems = items.filter((item) => item.jenis === 'implementasi')
  const operationalItems = items.filter((item) => item.jenis === 'operasional')
  let values = await getValues(spreadsheetId, accessToken)
  let layout = readLayout(values)

  const implementationCapacity = layout.implementationEndRow - layout.implementationStartRow + 1
  if (implementationItems.length > implementationCapacity) {
    const extra = implementationItems.length - implementationCapacity
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [{
            insertDimension: {
              range: {
                sheetId: 0,
                dimension: 'ROWS',
                startIndex: layout.operationalHeaderRow - 1,
                endIndex: layout.operationalHeaderRow - 1 + extra,
              },
              inheritFromBefore: true,
            },
          }],
        }),
      }
    )
    values = await getValues(spreadsheetId, accessToken)
    layout = readLayout(values)
  }

  const operationalCapacity = layout.operationalEndRow - layout.operationalStartRow + 1
  if (operationalItems.length > operationalCapacity) {
    const extra = operationalItems.length - operationalCapacity
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [{
            insertDimension: {
              range: {
                sheetId: 0,
                dimension: 'ROWS',
                startIndex: layout.totalRow - 1,
                endIndex: layout.totalRow - 1 + extra,
              },
              inheritFromBefore: true,
            },
          }],
        }),
      }
    )
    values = await getValues(spreadsheetId, accessToken)
    layout = readLayout(values)
  }

  const clearRanges = [
    `RAB!A${layout.implementationStartRow}:N${layout.implementationEndRow}`,
    `RAB!A${layout.operationalStartRow}:N${layout.operationalEndRow}`,
  ]
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ranges: clearRanges }),
    }
  )

  const valuesData = [
    { range: 'RAB!C2', values: [[rab.judul || rab.program]] },
    { range: 'RAB!C3', values: [[rab.lokasi || '']] },
    { range: 'RAB!C4', values: [[rab.sumber_dana || '']] },
    {
      range: 'RAB!C5',
      values: [[[
        rab.periode_mulai ? String(rab.periode_mulai) : '',
        rab.periode_akhir ? String(rab.periode_akhir) : '',
      ].filter(Boolean).join(' s.d. ')]],
    },
    { range: 'RAB!E8', values: [[`=G${layout.implementationHeaderRow}`]] },
    { range: 'RAB!E9', values: [[`=G${layout.operationalHeaderRow}`]] },
    { range: 'RAB!E10', values: [['=E8+E9']] },
    { range: `RAB!G${layout.implementationHeaderRow}`, values: [[`=SUM(G${layout.implementationStartRow}:G${layout.implementationEndRow})`]] },
    { range: `RAB!G${layout.operationalHeaderRow}`, values: [[`=SUM(G${layout.operationalStartRow}:G${layout.operationalEndRow})`]] },
    { range: `RAB!A${layout.totalRow}`, values: [['Total']] },
    { range: `RAB!G${layout.totalRow}`, values: [[`=SUM(G${layout.implementationHeaderRow},G${layout.operationalHeaderRow})`]] },
  ]

  const addItems = (group, startRow) => {
    group.forEach((item, index) => {
      const row = startRow + index
      const notes = item.keterangan || ''
      const date = item.tanggal ? String(item.tanggal).slice(0, 10) : ''
      valuesData.push({
        range: `RAB!A${row}:N${row}`,
        values: [[
          index + 1,
          item.uraian || '',
          Number(item.qty || 0),
          Number(item.frekuensi || 1),
          item.satuan || '',
          Number(item.harga_satuan || 0),
          `=C${row}*D${row}*F${row}`,
          notes,
          `=IF(J${row}="","",CHOOSE(WEEKDAY(J${row}),"Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"))`,
          date,
          item.id,
          item.kota || '',
          item.jumlah_pm == null ? '' : Number(item.jumlah_pm),
          item.metode_estimasi || 'manual',
        ]],
      })
    })
  }
  addItems(implementationItems, layout.implementationStartRow)
  addItems(operationalItems, layout.operationalStartRow)
  await batchUpdateValues(spreadsheetId, accessToken, valuesData)

  const { error } = await admin
    .from('rab_google_sheet_documents')
    .update({ template_version: 2, updated_at: new Date().toISOString() })
    .eq('rab_id', rab.id)
  if (error) throw error
  return { exported: items.length }
}

async function pullSheetToFpms({ rab, items, spreadsheetId, accessToken, admin }) {
  if (rab.status === 'final') {
    throw new Error('RAB berstatus final dan terkunci. Buat revisi terlebih dahulu sebelum menarik perubahan dari Google Sheets.')
  }

  const values = await getValues(spreadsheetId, accessToken)
  const layout = readLayout(values)
  const groups = [
    { kind: 'implementasi', start: layout.implementationStartRow, end: layout.implementationEndRow },
    { kind: 'operasional', start: layout.operationalStartRow, end: layout.operationalEndRow },
  ]
  const itemRows = []
  for (const group of groups) {
    for (let rowNumber = group.start; rowNumber <= group.end; rowNumber += 1) {
      const row = values[rowNumber - 1] || []
      if (!hasItemData(row)) continue
      itemRows.push({ kind: group.kind, rowNumber, row })
    }
  }

  const existingById = new Map(items.map((item) => [String(item.id), item]))
  const rowsWithId = itemRows.filter(({ row }) => cell(row, 10) !== '')
  if (items.length > 0 && rowsWithId.length === 0) {
    throw new Error('ID pengenal baris belum tersedia di spreadsheet ini. Klik "Kirim FPMS → Sheets" satu kali terlebih dahulu, lalu tarik perubahan dari Sheets.')
  }

  // Validate the entire incoming sheet before writing anything to FPMS.
  // This prevents a malformed later row from leaving earlier rows partially updated.
  const seenItemIds = new Set()
  for (const { kind, rowNumber, row } of itemRows) {
    const rawId = cell(row, 10)
    if (rawId !== '') {
      const numericId = numericCell(rawId, NaN)
      if (!Number.isSafeInteger(numericId) || numericId <= 0) {
        throw new Error(`ID item pada baris ${rowNumber} tidak valid. Tidak ada perubahan yang disimpan.`)
      }
      const itemId = String(numericId)
      if (seenItemIds.has(itemId)) {
        throw new Error(`ID item ${itemId} muncul lebih dari sekali di spreadsheet. Periksa baris ${rowNumber}. Tidak ada perubahan yang disimpan.`)
      }
      seenItemIds.add(itemId)
      const existing = existingById.get(itemId)
      if (!existing || existing.jenis !== kind) {
        throw new Error(`ID item di baris ${rowNumber} tidak cocok dengan RAB ini. Tidak ada perubahan yang disimpan.`)
      }
    }

    if (!textCell(cell(row, 1))) {
      throw new Error(`Uraian pada baris ${rowNumber} wajib diisi. Tidak ada perubahan yang disimpan.`)
    }

    const qtyRaw = cell(row, 2)
    const frequencyRaw = cell(row, 3)
    const priceRaw = cell(row, 5)
    const qty = qtyRaw === '' ? 0 : numericCell(qtyRaw, NaN)
    const frequency = frequencyRaw === '' ? 1 : numericCell(frequencyRaw, NaN)
    const unitPrice = priceRaw === '' ? 0 : numericCell(priceRaw, NaN)
    if (!Number.isFinite(qty) || qty < 0) {
      throw new Error(`Qty pada baris ${rowNumber} harus berupa angka nol atau lebih. Tidak ada perubahan yang disimpan.`)
    }
    if (!Number.isFinite(frequency) || frequency <= 0) {
      throw new Error(`Frekuensi pada baris ${rowNumber} harus berupa angka lebih dari nol. Tidak ada perubahan yang disimpan.`)
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Harga satuan pada baris ${rowNumber} harus berupa angka nol atau lebih. Tidak ada perubahan yang disimpan.`)
    }

    const pmValue = cell(row, 12)
    if (pmValue !== '') {
      const pm = numericCell(pmValue, NaN)
      if (!Number.isSafeInteger(pm) || pm < 0) {
        throw new Error(`Jumlah penerima manfaat pada baris ${rowNumber} harus berupa bilangan bulat nol atau lebih. Tidak ada perubahan yang disimpan.`)
      }
    }

    const rawDate = cell(row, 9)
    if (rawDate !== '' && !dateCell(rawDate)) {
      throw new Error(`Tanggal pada baris ${rowNumber} tidak valid. Gunakan tanggal yang dikenali Google Sheets. Tidak ada perubahan yang disimpan.`)
    }
  }

  const preflightPeriodText = textCell(cell(values[4], 2))
  const preflightPeriods = preflightPeriodText.match(/\\d{4}-\\d{2}-\\d{2}/g) || []
  if (preflightPeriods.length >= 2 && preflightPeriods[1] < preflightPeriods[0]) {
    throw new Error('Rentang tanggal pada ringkasan tidak valid. Tidak ada perubahan yang disimpan.')
  }

  let updated = 0
  let inserted = 0
  let sequence = Math.max(0, ...items.map((item) => Number(item.urutan) || 0))
  const hiddenIdsToWrite = []

  for (const entry of itemRows) {
    const { kind, rowNumber, row } = entry
    const rawId = cell(row, 10)
    const itemId = rawId === '' ? null : String(Math.trunc(numericCell(rawId, NaN)))
    const existing = itemId ? existingById.get(itemId) : null
    if (itemId && (!existing || existing.jenis !== kind)) {
      throw new Error(`ID item di baris ${rowNumber} tidak cocok dengan RAB ini. Tidak ada perubahan yang disimpan.`)
    }

    const description = textCell(cell(row, 1))
    if (!description) {
      throw new Error(`Uraian pada baris ${rowNumber} wajib diisi. Tidak ada perubahan yang disimpan.`)
    }

    const date = dateCell(cell(row, 9))
    const qty = numericCell(cell(row, 2), 0)
    const frequency = numericCell(cell(row, 3), 1)
    const unitPrice = numericCell(cell(row, 5), 0)
    const pmValue = cell(row, 12)
    const itemData = {
      uraian: description,
      kota: textCell(cell(row, 11)) || null,
      tanggal: date,
      hari: dayName(date),
      qty,
      jumlah_pm: pmValue === '' ? null : Math.max(0, Math.round(numericCell(pmValue, 0))),
      frekuensi: frequency,
      satuan: textCell(cell(row, 4)) || null,
      harga_satuan: unitPrice,
      keterangan: textCell(cell(row, 7)) || null,
      metode_estimasi: textCell(cell(row, 13)) || existing?.metode_estimasi || 'manual',
      diperbarui_pada: new Date().toISOString(),
    }

    if (existing) {
      const { error } = await admin.from('rab_item')
        .update(itemData)
        .eq('id', existing.id)
        .eq('rab_id', rab.id)
      if (error) throw error
      updated += 1
    } else {
      sequence += 1
      const { data: created, error } = await admin.from('rab_item')
        .insert({
          rab_id: rab.id,
          jenis: kind,
          jadwal_id: null,
          parameter: {},
          data_tambahan: {},
          urutan: sequence,
          ...itemData,
        })
        .select('id')
        .single()
      if (error) throw error
      hiddenIdsToWrite.push({
        range: `RAB!K${rowNumber}:N${rowNumber}`,
        values: [[created.id, itemData.kota || '', itemData.jumlah_pm ?? '', itemData.metode_estimasi]],
      })
      inserted += 1
    }
  }

  const headerUpdate = {}
  const title = textCell(cell(values[1], 2))
  const location = textCell(cell(values[2], 2))
  const source = textCell(cell(values[3], 2))
  const periodText = textCell(cell(values[4], 2))
  if (title) headerUpdate.judul = title
  headerUpdate.lokasi = location || null
  headerUpdate.sumber_dana = source || null
  const periods = periodText.match(/\d{4}-\d{2}-\d{2}/g) || []
  if (periods.length >= 2) {
    if (periods[1] < periods[0]) throw new Error('Rentang tanggal pada ringkasan tidak valid.')
    headerUpdate.periode_mulai = periods[0]
    headerUpdate.periode_akhir = periods[1]
  }
  if (Object.keys(headerUpdate).length) {
    headerUpdate.diperbarui_pada = new Date().toISOString()
    const { error } = await admin.from('rab_dokumen').update(headerUpdate).eq('id', rab.id)
    if (error) throw error
  }

  await batchUpdateValues(spreadsheetId, accessToken, hiddenIdsToWrite)
  await admin.from('rab_google_sheet_documents')
    .update({ updated_at: new Date().toISOString() })
    .eq('rab_id', rab.id)

  return { updated, inserted, header_updated: Object.keys(headerUpdate).length > 0 }
}

export async function POST(request) {
  try {
    const authHeader = request.headers.get('authorization') || ''
    const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    if (!accessToken) return apiError('Silakan login ke FPMS terlebih dahulu.', 401)

    const body = await request.json().catch(() => ({}))
    const rabId = Number(body?.rab_id)
    const direction = body?.direction
    if (!Number.isSafeInteger(rabId) || rabId <= 0) return apiError('ID RAB tidak valid.')
    if (!['to_sheet', 'from_sheet'].includes(direction)) return apiError('Arah sinkronisasi tidak valid.')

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

    const [{ data: isLeader, error: leaderRoleError }, { data: isPic, error: picRoleError }] = await Promise.all([
      authClient.rpc('is_leader'),
      authClient.rpc('is_admin'),
    ])
    if (leaderRoleError || picRoleError || (!isLeader && !isPic)) {
      return apiError('Akun ini tidak memiliki izin untuk menyinkronkan RAB.', 403)
    }

    const admin = getSupabaseAdmin()
    const [{ data: rab, error: rabError }, { data: items, error: itemsError }, { data: mapping, error: mappingError }] = await Promise.all([
      admin.from('rab_dokumen').select('*').eq('id', rabId).maybeSingle(),
      admin.from('rab_item').select('*').eq('rab_id', rabId).order('jenis', { ascending: true })
      .order('tanggal', { ascending: true, nullsFirst: true })
      .order('urutan', { ascending: true })
      .order('id', { ascending: true }),
      admin.from('rab_google_sheet_documents').select('google_spreadsheet_id, template_version, created_by').eq('rab_id', rabId).maybeSingle(),
    ])
    if (rabError) throw rabError
    if (itemsError) throw itemsError
    if (mappingError) throw mappingError
    if (!rab) return apiError('RAB tidak ditemukan.', 404)
    if (!mapping?.google_spreadsheet_id) return apiError('Google Sheets untuk RAB ini belum dibuat. Buat / buka spreadsheet terlebih dahulu.', 409)

    // Use the Google connection that owns the shared spreadsheet. The current
    // user has already passed the FPMS PIC/Leader role check above.
    const { data: connection, error: connectionError } = await admin
      .from('rab_google_sheets')
      .select('google_email, refresh_token_encrypted')
      .eq('user_id', mapping.created_by)
      .maybeSingle()
    if (connectionError) throw connectionError
    if (!connection?.refresh_token_encrypted) {
      return apiError('Koneksi Google pemilik spreadsheet tidak tersedia. Minta pembuat spreadsheet menghubungkan ulang akun Google.', 409)
    }

    const config = getOAuthConfig()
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
      return apiError('Akses Google perlu diperbarui. Hubungkan ulang akun Google.', 401)
    }

    const result = direction === 'to_sheet'
      ? await pushFpmsToSheet({ rab, items: items || [], spreadsheetId: mapping.google_spreadsheet_id, accessToken: tokenPayload.access_token, admin })
      : await pullSheetToFpms({ rab, items: items || [], spreadsheetId: mapping.google_spreadsheet_id, accessToken: tokenPayload.access_token, admin })

    return NextResponse.json({ ok: true, direction, ...result })
  } catch (error) {
    console.error('Google Sheets RAB sync error:', error)
    return apiError(error?.message || 'Sinkronisasi Google Sheets gagal.', 500)
  }
}
