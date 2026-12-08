'use client'
import { useEffect, useMemo, useState } from 'react'
import Kalender from '@/components/Kalender'
import PetaSemua from '@/components/PetaSemua'
import DetailAksi from '@/components/DetailAksi'
import { fmt, sum, porsiOf, kgOf, iso, statusAksi, bermasalah, labelStatus, STATUS_IKON } from '@/lib/util'
import { nilaiItem } from '@/lib/rab'
import { useTable } from '@/lib/useTable'

// Kalender + ringkasan + daftar aksi untuk bulan yang dipilih.
export default function JadwalBulan({ events, onDay, onEvent, onReschedule, extra = [], focusMonth = '', publicView = false }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  useEffect(() => {
    if (!focusMonth) return
    const [y, m] = focusMonth.split('-').map(Number)
    if (y && m >= 1 && m <= 12) setMonth(new Date(y, m - 1, 1))
  }, [focusMonth])
  const [sel, setSel] = useState(null)
  const { rows: rabDokumen } = useTable('rab_dokumen', { order: 'dibuat_pada', asc: false, enabled: !publicView })
  const { rows: rabItems } = useTable('rab_item', { order: 'urutan', enabled: !publicView })
  const [filterProgram, setFilterProgram] = useState('semua')
  const normalProgram = (v) => String(v || '').trim().toUpperCase()
  const dokumenAktif = useMemo(() => (rabDokumen || [])
    .filter((d) => !['arsip', 'archived', 'dibatalkan'].includes(String(d.status || '').toLowerCase()))
    .sort((a, b) => Number(b.revisi || 1) - Number(a.revisi || 1)
      || String(b.diperbarui_pada || b.dibuat_pada || '').localeCompare(String(a.diperbarui_pada || a.dibuat_pada || ''))
      || Number(b.id) - Number(a.id)), [rabDokumen])
  const estimasiByJadwal = useMemo(() => {
    const cache = new Map()
    const programList = ['FFC', 'BUYD']
    for (const aksi of events) {
      const program = normalProgram(aksi.program)
      if (!programList.includes(program) || !aksi.tanggal) {
        cache.set(aksi.id, { bantuan: 0, operasional: 0, tersedia: false, alasan: 'Program atau tanggal belum valid' })
        continue
      }
      const dok = dokumenAktif.find((d) => normalProgram(d.program) === program
        && d.periode_mulai && d.periode_akhir
        && String(aksi.tanggal) >= String(d.periode_mulai)
        && String(aksi.tanggal) <= String(d.periode_akhir))
      const pagu = Number(dok?.nilai_spt || 0)
      if (!dok || !Number.isFinite(pagu) || pagu <= 0) {
        cache.set(aksi.id, { bantuan: 0, operasional: 0, tersedia: false, alasan: dok ? 'Pagu RAB belum diisi' : 'RAB periode belum tersedia' })
        continue
      }
      const aksiPeriode = events.filter((e) => normalProgram(e.program) === program
        && e.tanggal >= dok.periode_mulai && e.tanggal <= dok.periode_akhir
        && String(e.status_aksi || '').toLowerCase() !== 'dibatalkan')
      const jumlahAksi = aksiPeriode.length
      if (!jumlahAksi) {
        cache.set(aksi.id, { bantuan: 0, operasional: 0, tersedia: false, alasan: 'Belum ada jadwal aktif' })
        continue
      }
      cache.set(aksi.id, {
        bantuan: pagu * 0.95 / jumlahAksi,
        operasional: pagu * 0.05 / jumlahAksi,
        tersedia: true,
        pagu,
        jumlahAksi,
        rabId: dok.id,
      })
    }
    return cache
  }, [events, dokumenAktif])
  const estimasiAnggaran = (aksi) => estimasiByJadwal.get(aksi.id) || { bantuan: 0, operasional: 0, tersedia: false, alasan: 'Estimasi belum tersedia' }
  const [filterPelaksana, setFilterPelaksana] = useState('semua')
  const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  const monthList = useMemo(() => events.filter((e) => (e.tanggal || '').startsWith(key)).sort((a, b) => a.tanggal.localeCompare(b.tanggal)), [events, key])
  const list = monthList.filter((e) =>
    (filterProgram === 'semua' || normalProgram(e.program) === filterProgram) &&
    (filterPelaksana === 'semua' || (e.pelaksana || 'SR') === filterPelaksana)
  )
  const pick = onEvent || setSel
  const hariIni = iso(new Date())
  const terlaksana = list.filter((e) => statusAksi(e) === 'terlaksana').length
  const persen = list.length ? Math.round((terlaksana / list.length) * 100) : 0
  const totalEstimasi = ['FFC', 'BUYD'].reduce((acc, program) => {
    const programList = list.filter((e) => normalProgram(e.program) === program)
    const ready = programList.map(estimasiAnggaran).filter((x) => x.tersedia)
    const pagu = ready.length ? ready[0].pagu : 0
    acc[program] = {
      bantuan: ready.reduce((n, x) => n + x.bantuan, 0),
      operasional: ready.reduce((n, x) => n + x.operasional, 0),
      pagu,
      jumlahAksi: ready.length ? ready[0].jumlahAksi : 0,
      siap: ready.length > 0,
      alasan: programList.length ? (estimasiAnggaran(programList[0]).alasan || 'Pagu RAB belum tersedia') : 'Tidak ada jadwal pada bulan ini',
    }
    return acc
  }, {})
  const nilaiEstimasi = (program, jenis) => totalEstimasi[program].siap
    ? `Rp${fmt(Math.round(totalEstimasi[program][jenis]))}` : 'Belum tersedia'
  const ringkasanRAB = useMemo(() => ['FFC', 'BUYD'].reduce((acc, program) => {
    const aksiProgram = monthList.filter((e) => normalProgram(e.program) === program && e.tanggal)
    const rabId = aksiProgram.map((e) => estimasiByJadwal.get(e.id)?.rabId).find(Boolean)
    const dok = dokumenAktif.find((d) => String(d.id) === String(rabId))
    if (!dok) { acc[program] = { tersedia: false, pagu: 0, masukRAB: 0, sisa: 0 }; return acc }
    const masukRAB = rabItems.filter((x) => String(x.rab_id) === String(dok.id)).reduce((n, x) => n + Number(nilaiItem(x) || 0), 0)
    const pagu = Number(dok.nilai_spt || 0)
    acc[program] = { tersedia: true, pagu, masukRAB, sisa: pagu - masukRAB }
    return acc
  }, {}), [monthList, estimasiByJadwal, dokumenAktif, rabItems])
  const ringkas = [
    ['Total aksi', list.length],
    ['Terlaksana', terlaksana],
    [`Persentase terlaksana (${terlaksana} dari ${list.length} aksi)`, `${persen}%`, persen],
    ...(onEvent ? [['Terkendala', list.filter((e) => bermasalah(e, hariIni)).length]] : []),
    ['Total porsi', fmt(porsiOf(list))],
    ['Total beras (kg)', fmt(kgOf(list))],
    ['Penerima manfaat', fmt(sum(list, 'jumlah_pm'))],
  ]

  const headers = ['Tanggal', 'Program', 'Pelaksana', 'Jejaring', 'Kota', 'Lokasi', 'Sumber Dana', 'Bantuan (volume)', ...(publicView ? [] : ['Estimasi dana bantuan (Rp)', 'Estimasi operasional (Rp)']), 'Satuan', 'Penerima Manfaat', 'Status', 'PIC/Driver', 'Relawan', 'Keterangan']
  const rows = list.map((e) => [
    e.tanggal || '', e.program || '', e.pelaksana || 'SR', e.jejaring || '', e.kota || '', e.lokasi || '',
    e.sumber_dana || '', e.jumlah_bantuan ?? '',
    ...(!publicView ? [estimasiAnggaran(e).tersedia ? Math.round(estimasiAnggaran(e).bantuan) : estimasiAnggaran(e).alasan, estimasiAnggaran(e).tersedia ? Math.round(estimasiAnggaran(e).operasional) : estimasiAnggaran(e).alasan] : []),
    e.satuan || '', e.jumlah_pm ?? '', labelStatus(e, hariIni), e.pic_driver || '', (e.relawan || []).join(', '), e.keterangan || ''
  ])
  const escapeCsv = (v) => {
    const s = String(v ?? '')
    return '"' + s.replace(/"/g, '""') + '"'
  }
  function unduhCsv(program) {
    const dataProgram = list.filter((e) => normalProgram(e.program) === program)
    if (!dataProgram.length) return
    const csvRows = dataProgram.map((e) => [
      e.tanggal || '', e.program || '', e.pelaksana || 'SR', e.jejaring || '', e.kota || '', e.lokasi || '',
      e.sumber_dana || '', e.jumlah_bantuan ?? '', ...(!publicView ? [estimasiAnggaran(e).tersedia ? Math.round(estimasiAnggaran(e).bantuan) : estimasiAnggaran(e).alasan, estimasiAnggaran(e).tersedia ? Math.round(estimasiAnggaran(e).operasional) : estimasiAnggaran(e).alasan] : []),
      e.satuan || '', e.jumlah_pm ?? '', labelStatus(e, hariIni), e.pic_driver || '', (e.relawan || []).join(', '), e.keterangan || ''
    ])
    const csv = '\\uFEFF' + [headers, ...csvRows].map((r) => r.map(escapeCsv).join(';')).join(String.fromCharCode(13, 10))
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Jadwal-Aksi-${program}-${key}-${filterPelaksana}.csv`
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
      <Kalender events={[...events, ...extra]} month={month} onMonth={(m) => { setMonth(m); setSel(null) }} onDay={onDay} onEvent={pick} onReschedule={onReschedule} />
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
        <button type="button" onClick={() => unduhCsv('FFC')} disabled={!list.some((e) => normalProgram(e.program) === 'FFC')}>Unduh CSV FFC</button>
        <button type="button" className="sec" onClick={() => unduhCsv('BUYD')} disabled={!list.some((e) => normalProgram(e.program) === 'BUYD')}>Unduh CSV BUYD</button>
        <button type="button" className="sec" onClick={unduhPdf} disabled={!list.length}>Unduh PDF</button>
        <span className="m">{list.length} dari {monthList.length} jadwal bulan ini</span>
      </div>
      {!publicView && <section style={{ margin: '14px 0 18px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <div><h3 style={{ margin: 0 }}>Estimasi anggaran per program</h3><div className="m">Rincian dan sisa pagu dihitung dari item RAB periode terpilih. Alokasi per aksi tetap estimasi: bantuan 95% · operasional 5%.</div></div>
          <span className="m">Nilai perkiraan, bukan realisasi</span>
        </div>
        <div className="grid budget-program-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 12 }}>
          {['FFC', 'BUYD'].map((program) => {
            const x = totalEstimasi[program]
            return <div className="card" key={program} style={{ margin: 0, padding: 16, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <b style={{ fontSize: 16 }}>{program}</b>
                <span className={x.siap ? 'badge' : 'tag'}>{x.siap ? `${x.jumlahAksi} aksi dalam periode RAB` : 'Perlu data RAB'}</span>
              </div>
              <div className="m">Pagu RAB</div>
              <div style={{ fontSize: 20, fontWeight: 750, margin: '2px 0 12px', overflowWrap: 'anywhere' }}>{x.siap ? `Rp${fmt(Math.round(x.pagu))}` : 'Belum tersedia'}</div>
              <div className="budget-detail-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginBottom: 10 }}>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg2, var(--surface))', minWidth: 0 }}><div className="m">Sudah dirinci di RAB</div><b style={{ display: 'block', marginTop: 4, overflowWrap: 'anywhere' }}>{ringkasanRAB[program].tersedia ? `Rp${fmt(Math.round(ringkasanRAB[program].masukRAB))}` : 'Belum tersedia'}</b></div>
                <div style={{ padding: 10, borderRadius: 10, background: ringkasanRAB[program].tersedia && ringkasanRAB[program].sisa < 0 ? '#fee4e2' : 'var(--bg2, var(--surface))', minWidth: 0 }}><div className="m">Sisa pagu RAB</div><b style={{ display: 'block', marginTop: 4, color: ringkasanRAB[program].tersedia && ringkasanRAB[program].sisa < 0 ? '#b42318' : 'inherit', overflowWrap: 'anywhere' }}>{ringkasanRAB[program].tersedia ? `Rp${fmt(Math.round(ringkasanRAB[program].sisa))}` : 'Belum tersedia'}</b></div>
              </div>
              {ringkasanRAB[program].tersedia && ringkasanRAB[program].sisa < 0 && <div className="m" style={{ color: '#b42318', marginBottom: 8 }}>Peringatan: total rincian RAB melebihi pagu sebesar Rp{fmt(Math.round(Math.abs(ringkasanRAB[program].sisa)))}.</div>}
              <div className="budget-split-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg2, var(--surface))', minWidth: 0 }}>
                  <div className="m">Dana bantuan · 95%</div>
                  <b style={{ display: 'block', marginTop: 4, overflowWrap: 'anywhere' }}>{nilaiEstimasi(program, 'bantuan')}</b>
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg2, var(--surface))', minWidth: 0 }}>
                  <div className="m">Operasional · 5%</div>
                  <b style={{ display: 'block', marginTop: 4, overflowWrap: 'anywhere' }}>{nilaiEstimasi(program, 'operasional')}</b>
                </div>
              </div>
              {!x.siap && <div className="m" style={{ marginTop: 10, color: 'var(--r)' }}>{x.alasan}. Periksa dokumen RAB {program}, periode, dan nilai pagunya.</div>}
              {x.siap && <div className="m" style={{ marginTop: 10 }}>Estimasi per aksi: bantuan Rp{fmt(Math.round(x.pagu * 0.95 / x.jumlahAksi))} · operasional Rp{fmt(Math.round(x.pagu * 0.05 / x.jumlahAksi))}</div>}
            </div>
          })}
        </div>
      </section>}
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
          <thead><tr><th>Tanggal</th><th>Program</th><th>Kota</th><th>Lokasi</th><th>Bantuan (volume)</th>{!publicView && <><th>Estimasi dana bantuan</th><th>Estimasi operasional</th></>}<th>PM</th><th>Status</th><th>Sumber</th></tr></thead>
          <tbody>{list.map((e) => (
            <tr key={e.id} style={{ cursor: 'pointer' }} onClick={() => pick(e)}>
              <td>{new Date(e.tanggal).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
              <td><span className={`tag ${e.program}`}>{e.program}</span></td>
              <td>{e.kota}</td><td>{e.lokasi}</td>
              <td>{e.jumlah_bantuan ? `${e.jumlah_bantuan} ${e.satuan || ''}` : '-'}</td>
              {!publicView && <><td>{estimasiAnggaran(e).tersedia ? `Rp${fmt(Math.round(estimasiAnggaran(e).bantuan))}` : <span className="m">{estimasiAnggaran(e).alasan}</span>}</td>
              <td>{estimasiAnggaran(e).tersedia ? `Rp${fmt(Math.round(estimasiAnggaran(e).operasional))}` : <span className="m">{estimasiAnggaran(e).alasan}</span>}</td></>}
              <td>{e.jumlah_pm ?? '-'}</td>
              <td>{STATUS_IKON[statusAksi(e)]} {labelStatus(e, hariIni)}{e.kendala_alasan && <div className="m" style={{ whiteSpace: 'normal', maxWidth: 260 }}>{e.kendala_alasan}</div>}</td>
              <td>{e.riwayat_aset_sumber === 'implementasi_aset' ? <span className="badge">Data impor / riwayat</span> : e.riwayat_aset_sumber === 'aset_terakhir' ? <span className="badge">Profil aset</span> : 'Jadwal PIC'}</td>
            </tr>))}
          </tbody></table></div>
      )}
    </>
  )
}
