'use client'
import { useMemo, useState } from 'react'
import { useTable } from '@/lib/useTable'
import { iso, fmt, hariKeMinggu, RENTANG_MINGGU } from '@/lib/util'
import { buatRekap, hitungRekap, excelRekapLengkap } from '@/lib/rekap'
import { excelJadwal } from '@/lib/ekspor'
import TombolUnduh from '@/components/TombolUnduh'
import LaporanMitraDana from '@/components/LaporanMitraDana'
import LaporanDokumentasi from '@/components/LaporanDokumentasi'
import LaporanKegiatan from '@/components/LaporanKegiatan'
import LaporanEmail from '@/components/LaporanEmail'

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const fmtTgl = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

export default function LaporanPage() {
  const { rows: jadwal, error } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: aset } = useTable('aset')
  const { rows: pengajuan } = useTable('pengajuan')
  const { rows: tugas } = useTable('tugas')
  const { rows: kolaborasi } = useTable('kolaborasi', { order: 'tanggal' })
  const { rows: dana } = useTable('penggunaan_dana', { order: 'tanggal' })
  const { rows: alat } = useTable('alat')
  const { rows: opname } = useTable('opname', { order: 'tanggal' })
  const { rows: impl } = useTable('implementasi_aset', { order: 'tanggal' })
  const now = new Date()
  const [jenis, setJenis] = useState('mingguan')
  const [tgl, setTgl] = useState(iso(now))
  const [bln, setBln] = useState(now.getMonth())
  const [thn, setThn] = useState(now.getFullYear())
  const [pilihKeg, setPilihKeg] = useState(new Set())
  const [sem, setSem] = useState(now.getMonth() < 6 ? 0 : 1)

  const periode = useMemo(() => {
    if (jenis === 'mingguan') {
      const [y, m, d] = (tgl || iso(now)).split('-').map(Number)
      const dt = new Date(y, m - 1, d)
      const s = new Date(y, m - 1, d - hariKeMinggu(dt.getDay()))
      const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6)
      return { mulai: iso(s), akhir: iso(e), label: `${fmtTgl(s)} - ${fmtTgl(e)}` }
    }
    if (jenis === 'semester') return { mulai: iso(new Date(thn, sem * 6, 1)), akhir: iso(new Date(thn, sem * 6 + 6, 0)), label: `Semester ${sem + 1} ${thn} (${BULAN[sem * 6]} - ${BULAN[sem * 6 + 5]})` }
    if (jenis === 'tahunan') return { mulai: iso(new Date(thn, 0, 1)), akhir: iso(new Date(thn, 12, 0)), label: `Tahun ${thn}` }
    return { mulai: iso(new Date(thn, bln, 1)), akhir: iso(new Date(thn, bln + 1, 0)), label: `${BULAN[bln]} ${thn}` }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jenis, tgl, bln, thn, sem])

  const st = hitungRekap({ jenis, ...periode, jadwal, aset, pengajuan, tugas })
  const kpiLain = [['Aksi terkendala', st.kendala.length], ['FFC', st.ffc.length], ['BUYD', st.buyd.length], ['Total beras (kg)', fmt(st.kg)],
    ['Aset baru (periode)', st.asetBaru.length], ['Total aset', st.totalAset], ['To-do selesai', st.tugasStat.selesai], ['To-do terlambat', st.tugasStat.terlambat]]
  const nProg = Math.max(1, st.ffc.length + st.buyd.length)
  const data = { jenis, ...periode, jadwal, aset, pengajuan, tugas, kolaborasi, dana, alat, opname, kegiatan: st.aksi.filter((j) => pilihKeg.has(j.id)) }

  return (
    <>
      <header className="report-heading">
        <div><h1>Laporan PIC</h1><div className="m">Pantau capaian program dan susun laporan sesuai periode.</div></div>
        <span className="report-period-pill">{periode.label}</span>
      </header>
      {error && <div className="err">{error}</div>}
      <div className="card report-card">
        <div className="report-filter-title"><b>Periode laporan</b><span className="m">Pilih rentang waktu untuk memperbarui seluruh rekap.</span></div>
        <div className="f report-filter-row" style={{ margin: 0 }}>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)} aria-label="Jenis laporan">
            <option value="mingguan">Mingguan ({RENTANG_MINGGU})</option><option value="bulanan">Bulanan</option><option value="semester">Per 6 bulan</option><option value="tahunan">Tahunan</option>
          </select>
          {jenis === 'mingguan' ? (
            <input type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} aria-label="Tanggal dalam minggu yang dipilih" />
          ) : (
            <>
              {jenis === 'bulanan' && <select value={bln} onChange={(e) => setBln(Number(e.target.value))}>{BULAN.map((b, i) => <option key={b} value={i}>{b}</option>)}</select>}
              {jenis === 'semester' && <select value={sem} onChange={(e) => setSem(Number(e.target.value))}><option value={0}>Semester 1 (Jan-Jun)</option><option value={1}>Semester 2 (Jul-Des)</option></select>}
              <select value={thn} onChange={(e) => setThn(Number(e.target.value))}>{[now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => <option key={y}>{y}</option>)}</select>
            </>
          )}
        </div>

        <div className="hero report-hero">
          <div className="hg">
            <div><b>{st.terlaksana}<small style={{ fontSize: 14, opacity: .85 }}> / {st.aksi.length}</small></b><span>Aksi terlaksana</span></div>
            <div><b>{fmt(st.porsi)}</b><span>Porsi tersalurkan</span></div>
            <div><b>{fmt(st.pm)}</b><span>Penerima manfaat</span></div>
            <div><b>{st.relawan.length}</b><span>Relawan terlibat</span></div>
          </div>
          <div className="split" title={`FFC ${st.ffc.length} · BUYD ${st.buyd.length}`}>
            <i style={{ width: `${(st.ffc.length / nProg) * 100}%`, background: '#fff' }} /><i style={{ width: `${(st.buyd.length / nProg) * 100}%`, background: '#ffd89a' }} />
          </div>
          <span>■ FFC {st.ffc.length} &nbsp; <span style={{ color: '#ffd89a' }}>■</span> BUYD {st.buyd.length}</span>
        </div>
        <details className="m"><summary style={{ cursor: 'pointer' }}>Angka lainnya</summary>
          <div className="grid" style={{ marginTop: 8 }}>{kpiLain.map(([n, v]) => <div className="card kpi" key={n}><b>{v}</b><span>{n}</span></div>)}</div>
        </details>

        <div className="report-export">
          <div><b>Ekspor laporan</b><div className="m">Unduh untuk presentasi, pengolahan data, atau pengiriman.</div></div>
          <div className="f report-export-actions" style={{ marginTop: 0 }}>
          <TombolUnduh className="" label="⬇ PowerPoint" onRun={() => buatRekap(data)} />
          <details className="menu-o"><summary><span className="btn-line" style={{ cursor: 'pointer' }}>⬇ Excel ▾</span></summary>
            <div className="pop">
              <TombolUnduh label="Excel lengkap" onRun={() => excelRekapLengkap(data)} />
              <TombolUnduh label="Daftar aksi saja" onRun={() => excelJadwal(st.aksi, `Aksi_${jenis}_${periode.mulai}.xlsx`)} />
            </div>
          </details>
          <LaporanEmail st={st} jenis={jenis} label={periode.label} />
          </div>
        </div>
        <div className="m report-note">PowerPoint mencakup ringkasan, tren, kendala, relawan, tindak lanjut, aset, mitra, dana, stok alat, dan dokumentasi yang dipilih.</div>
      </div>

      <details className="lipat" open>
        <summary><span>📸 Dokumentasi kegiatan <span className="m">({pilihKeg.size} dipilih)</span></span></summary>
        <div className="isi"><LaporanKegiatan aksi={st.aksi} label={periode.label} pilih={pilihKeg} setPilih={setPilihKeg} /></div>
      </details>
      <details className="lipat">
        <summary><span>🏠 Dokumentasi per aset</span></summary>
        <div className="isi"><LaporanDokumentasi aset={aset} jadwal={jadwal} impl={impl} mulai={periode.mulai} akhir={periode.akhir} label={periode.label} /></div>
      </details>
      <details className="lipat">
        <summary><span>🤝 Mitra &amp; dana</span></summary>
        <div className="isi"><LaporanMitraDana mulai={periode.mulai} akhir={periode.akhir} label={periode.label} /></div>
      </details>
    </>
  )
}
