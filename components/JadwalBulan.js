'use client'
import { useEffect, useMemo, useState } from 'react'
import Kalender from '@/components/Kalender'
import PetaSemua from '@/components/PetaSemua'
import DetailAksi from '@/components/DetailAksi'
import { fmt, sum, porsiOf, kgOf, iso, statusAksi, bermasalah, labelStatus, STATUS_IKON } from '@/lib/util'
import { useTable } from '@/lib/useTable'

// Kalender + ringkasan + daftar aksi untuk bulan yang dipilih.
export default function JadwalBulan({ events, onDay, onEvent, extra = [], focusMonth = '' }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  useEffect(() => {
    if (!focusMonth) return
    const [y, m] = focusMonth.split('-').map(Number)
    if (y && m >= 1 && m <= 12) setMonth(new Date(y, m - 1, 1))
  }, [focusMonth])
  const [sel, setSel] = useState(null)
  const { rows: rabDokumen } = useTable('rab_dokumen', { order: 'dibuat_pada', asc: false })
  const [filterProgram, setFilterProgram] = useState('semua')
  const estimasiAnggaran = (aksi) => {
    const dok = (rabDokumen || []).filter((d) => d.program === aksi.program && d.status !== 'arsip' && d.periode_mulai <= aksi.tanggal && d.periode_akhir >= aksi.tanggal)
      .sort((a, b) => Number(b.revisi || 1) - Number(a.revisi || 1) || String(b.dibuat_pada || '').localeCompare(String(a.dibuat_pada || '')))[0]
    if (!dok || !Number(dok.nilai_spt)) return { bantuan: 0, operasional: 0, tersedia: false }
    const jumlahAksi = events.filter((e) => e.program === dok.program && e.tanggal >= dok.periode_mulai && e.tanggal <= dok.periode_akhir && e.status_aksi !== 'dibatalkan').length
    if (!jumlahAksi) return { bantuan: 0, operasional: 0, tersedia: false }
    const pagu = Number(dok.nilai_spt)
    return { bantuan: pagu * 0.95 / jumlahAksi, operasional: pagu * 0.05 / jumlahAksi, tersedia: true }
  }
  const [filterPelaksana, setFilterPelaksana] = useState('semua')
  const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  const monthList = useMemo(() => events.filter((e) => (e.tanggal || '').startsWith(key)).sort((a, b) => a.tanggal.localeCompare(b.tanggal)), [events, key])
  const list = monthList.filter((e) =>
    (filterProgram === 'semua' || e.program === filterProgram) &&
    (filterPelaksana === 'semua' || (e.pelaksana || 'SR') === filterPelaksana)
  )
  const pick = onEvent || setSel
  const hariIni = iso(new Date())
  const terlaksana = list.filter((e) => statusAksi(e) === 'terlaksana').length
  const persen = list.length ? Math.round((terlaksana / list.length) * 100) : 0
  const totalEstimasi = ['FFC', 'BUYD'].reduce((acc, program) => {
    const total = list.filter((e) => e.program === program).reduce((n, e) => { const x = estimasiAnggaran(e); return { bantuan: n.bantuan + x.bantuan, operasional: n.operasional + x.operasional } }, { bantuan: 0, operasional: 0 })
    acc[program] = total
    return acc
  }, {})
  const nilaiEstimasi = (program, jenis) => totalEstimasi[program]?.[jenis] ? `Rp${fmt(Math.round(totalEstimasi[program][jenis]))}` : '—'
  const ringkas = [
    ['FFC · Estimasi bantuan', nilaiEstimasi('FFC', 'bantuan')],
    ['FFC · Estimasi operasional', nilaiEstimasi('FFC', 'operasional')],
    ['BUYD · Estimasi bantuan', nilaiEstimasi('BUYD', 'bantuan')],
    ['BUYD · Estimasi operasional', nilaiEstimasi('BUYD', 'operasional')],
    ['Total aksi', list.length],
    ['FFC', list.filter((e) => e.program === 'FFC').length],
    ['BUYD', list.filter((e) => e.program === 'BUYD').length],
    ['Terlaksana', terlaksana],
    [`Persentase terlaksana (${terlaksana} dari ${list.length} aksi)`, `${persen}%`, persen],
    ...(onEvent ? [['Terkendala', list.filter((e) => bermasalah(e, hariIni)).length]] : []),
    ['Total porsi', fmt(porsiOf(list))],
    ['Total beras (kg)', fmt(kgOf(list))],
    ['Penerima manfaat', fmt(sum(list, 'jumlah_pm'))],
  ]

  const headers = ['Tanggal', 'Program', 'Pelaksana', 'Jejaring', 'Kota', 'Lokasi', 'Sumber Dana', 'Bantuan (volume)', 'Estimasi dana bantuan (Rp)', 'Estimasi operasional (Rp)', 'Satuan', 'Penerima Manfaat', 'Status', 'PIC/Driver', 'Relawan', 'Keterangan']
  const rows = list.map((e) => [
    e.tanggal || '', e.program || '', e.pelaksana || 'SR', e.jejaring || '', e.kota || '', e.lokasi || '',
    e.sumber_dana || '', e.jumlah_bantuan ?? '', Math.round(estimasiAnggaran(e).bantuan), Math.round(estimasiAnggaran(e).operasional), e.satuan || '', e.jumlah_pm ?? '',
    labelStatus(e, hariIni), e.pic_driver || '', (e.relawan || []).join(', '), e.keterangan || ''
  ])
  const escapeCsv = (v) => {
    const s = String(v ?? '')
    return '"' + s.replace(/"/g, '""') + '"'
  }
  function unduhExcel() {
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsv).join(';')).join(String.fromCharCode(13, 10))
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Jadwal-Aksi-${key}-${filterProgram}-${filterPelaksana}.csv`
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
  }
  function unduhPdf() {
    const w = window.open('', '_blank')
    if (!w) { alert('Izinkan pop-up browser untuk mengunduh PDF.'); return }
    const safe = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
    const body = rows.map((r) => '<tr>' + r.map((v) => '<td>' + safe(v) + '</td>').join('') + '</tr>').join('')
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Jadwal Aksi ${key}</title><style>
      @page{size:landscape;margin:12mm}body{font:10px Arial,sans-serif;color:#111}h1{font-size:18px;margin:0 0 6px}
      p{margin:0 0 12px;color:#444}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:5px;text-align:left;vertical-align:top}
      th{background:#eee}tr{break-inside:avoid} @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
      </style></head><body><h1>Jadwal Aksi ${safe(key)}</h1><p>Program: ${safe(filterProgram.toUpperCase())} · Pelaksana: ${safe(filterPelaksana)} · Total: ${rows.length} aksi</p>
      <table><thead><tr>${headers.map((h) => '<th>' + safe(h) + '</th>').join('')}</tr></thead><tbody>${body}</tbody></table>
      <script>window.onload=()=>{window.print()}</script></body></html>`)
    w.document.close()
  }

  return (
    <>
      <Kalender events={[...events, ...extra]} month={month} onMonth={(m) => { setMonth(m); setSel(null) }} onDay={onDay} onEvent={pick} />
      <h3 style={{ marginTop: 18 }}>Ringkasan bulan ini</h3>
      <div className="f" style={{ alignItems: 'end', flexWrap: 'wrap', gap: 10, margin: '10px 0' }}>
        <label>Program
          <select value={filterProgram} onChange={(e) => setFilterProgram(e.target.value)}>
            <option value="semua">Semua program</option><option value="FFC">FFC</option><option value="BUYD">BUYD</option>
          </select>
        </label>
        <label>Pelaksana
          <select value={filterPelaksana} onChange={(e) => setFilterPelaksana(e.target.value)}>
            <option value="semua">Semua pelaksana</option><option value="SR">SR</option><option value="Jejaring">Jejaring</option>
          </select>
        </label>
        <button type="button" onClick={unduhExcel} disabled={!list.length}>Unduh Excel (CSV)</button>
        <button type="button" className="sec" onClick={unduhPdf} disabled={!list.length}>Unduh PDF</button>
        <span className="m">{list.length} dari {monthList.length} jadwal bulan ini</span>
      </div>
      <div className="grid">
        {ringkas.map(([n, v, bar]) => (
          <div className="card kpi" key={n}><b>{v}</b><span>{n}</span>{bar !== undefined && <div className="pbar"><div style={{ width: `${bar}%` }} /></div>}</div>
        ))}
      </div>

      {list.some((e) => e.latitude != null && e.longitude != null) || onEvent ? (
        <>
          <h3 style={{ marginTop: 18 }}>Peta lokasi aksi bulan ini</h3>
          <PetaSemua height={320} items={list.filter((e) => e.latitude != null && e.longitude != null).map((e) => ({
            id: e.id, lat: e.latitude, lng: e.longitude, title: e.lokasi, program: e.program,
            sub: `${new Date(e.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}${e.kota ? ' - ' + e.kota : ''}`,
          }))} />
        </>
      ) : null}

      {sel && <DetailAksi e={sel} close={() => setSel(null)} />}

      <h3 style={{ marginTop: 18 }}>Daftar aksi bulan ini</h3>
      {list.length === 0 && <div className="m">Tidak ada jadwal untuk filter yang dipilih.</div>}
      {list.length > 0 && (
        <div className="sc scy"><table>
          <thead><tr><th>Tanggal</th><th>Program</th><th>Kota</th><th>Lokasi</th><th>Bantuan (volume)</th><th>Estimasi dana bantuan</th><th>Estimasi operasional</th><th>PM</th><th>Status</th><th>Sumber</th></tr></thead>
          <tbody>{list.map((e) => (
            <tr key={e.id} style={{ cursor: 'pointer' }} onClick={() => pick(e)}>
              <td>{new Date(e.tanggal).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
              <td><span className={`tag ${e.program}`}>{e.program}</span></td>
              <td>{e.kota}</td><td>{e.lokasi}</td>
              <td>{e.jumlah_bantuan ? `${e.jumlah_bantuan} ${e.satuan || ''}` : '-'}</td>
              <td>{estimasiAnggaran(e).tersedia ? `Rp${fmt(Math.round(estimasiAnggaran(e).bantuan))}` : '-'}</td>
              <td>{estimasiAnggaran(e).tersedia ? `Rp${fmt(Math.round(estimasiAnggaran(e).operasional))}` : '-'}</td>
              <td>{e.jumlah_pm ?? '-'}</td>
              <td>{STATUS_IKON[statusAksi(e)]} {labelStatus(e, hariIni)}{e.kendala_alasan && <div className="m" style={{ whiteSpace: 'normal', maxWidth: 260 }}>{e.kendala_alasan}</div>}</td>
              <td>{e.riwayat_aset_sumber === 'implementasi_aset' ? <span className="badge">Data impor / riwayat</span> : e.riwayat_aset_sumber === 'aset_terakhir' ? <span className="badge">Profil aset</span> : 'Jadwal PIC'}</td>
            </tr>))}
          </tbody></table></div>
      )}
    </>
  )
}
