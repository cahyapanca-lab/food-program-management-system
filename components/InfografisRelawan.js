'use client'
import { useMemo, useState } from 'react'
import { infografisRelawan } from '@/lib/relawan'
import { iso, fmt } from '@/lib/util'

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const tglPendek = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

function rentang(mode, off) {
  const n = new Date()
  if (mode === 'bulan') {
    const d = new Date(n.getFullYear(), n.getMonth() + off, 1)
    return { dari: iso(d), sampai: iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)), label: `${BULAN[d.getMonth()]} ${d.getFullYear()}` }
  }
  if (mode === 'semester') {
    const idx = n.getFullYear() * 2 + (n.getMonth() < 6 ? 0 : 1) + off
    const y = Math.floor(idx / 2), h = idx % 2
    return { dari: iso(new Date(y, h * 6, 1)), sampai: iso(new Date(y, h * 6 + 6, 0)), label: `${h ? 'Juli - Desember' : 'Januari - Juni'} ${y}` }
  }
  if (mode === 'tahun') {
    const y = n.getFullYear() + off
    return { dari: `${y}-01-01`, sampai: `${y}-12-31`, label: `Tahun ${y}` }
  }
  return { dari: '', sampai: '', label: 'Semua waktu' }
}

// Infografis sederhana: siapa saja relawan yang terlibat, berapa kali, dan di aksi apa (dari aksi berstatus Terlaksana)
export default function InfografisRelawan({ jadwal }) {
  const [mode, setMode] = useState('bulan')
  const [off, setOff] = useState(0)
  const [lihat, setLihat] = useState('relawan')
  const [q, setQ] = useState('')
  const [buka, setBuka] = useState(null)
  const r = useMemo(() => rentang(mode, off), [mode, off])
  const { perRelawan, perAksi } = useMemo(() => infografisRelawan(jadwal, r.dari, r.sampai), [jadwal, r.dari, r.sampai])
  const kw = q.trim().toLowerCase()
  const daftarR = perRelawan.filter((x) => !kw || x.nama.toLowerCase().includes(kw))
  const daftarA = perAksi.filter((a) => !kw || `${a.lokasi} ${a.kota} ${a.relawan.join(' ')}`.toLowerCase().includes(kw))
  const maks = Math.max(1, ...perRelawan.map((x) => x.jumlah))
  const keterlibatan = perRelawan.reduce((n, x) => n + x.jumlah, 0)
  const ffc = perRelawan.reduce((n, x) => n + x.ffc, 0)
  const buyd = perRelawan.reduce((n, x) => n + x.buyd, 0)
  const ganti = (m) => { setMode(m); setOff(0); setBuka(null) }

  return (
    <div>
      <div className="f" style={{ margin: '0 0 8px' }}>
        {[['bulan', 'Bulan'], ['semester', '6 bulan'], ['tahun', 'Tahun'], ['semua', 'Semua']].map(([v, l]) => (
          <button key={v} type="button" className={mode === v ? '' : 'sec'} onClick={() => ganti(v)}>{l}</button>
        ))}
        {mode !== 'semua' && (
          <>
            <button type="button" className="sec" onClick={() => setOff(off - 1)} aria-label="Sebelumnya">‹</button>
            <button type="button" className="sec" onClick={() => setOff(off + 1)} disabled={off >= 0} aria-label="Berikutnya">›</button>
          </>
        )}
        <b>{r.label}</b>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}>
        <div className="card kpi"><b>{perRelawan.length}</b><span>Relawan terlibat</span></div>
        <div className="card kpi"><b>{perAksi.length}</b><span>Aksi yang melibatkan relawan</span></div>
        <div className="card kpi"><b>{fmt(keterlibatan)}</b><span>Total keterlibatan</span></div>
        <div className="card kpi">
          <b style={{ fontSize: 20 }}><span style={{ color: 'var(--ffc-text)', display: 'inline' }}>FFC {ffc}</span> · <span style={{ color: 'var(--o-text)', display: 'inline' }}>BUYD {buyd}</span></b>
          <span>Keterlibatan per program</span>
        </div>
      </div>

      {perRelawan.length === 0 ? (
        <div className="m" style={{ marginTop: 12 }}>Belum ada relawan tercatat pada aksi Terlaksana di periode ini. Isi relawan saat menandai aksi Terlaksana di Jadwal Aksi.</div>
      ) : (
        <>
          <div className="f" style={{ margin: '14px 0 6px' }}>
            <button type="button" className={lihat === 'relawan' ? '' : 'sec'} onClick={() => { setLihat('relawan'); setBuka(null) }}>👥 Per relawan</button>
            <button type="button" className={lihat === 'aksi' ? '' : 'sec'} onClick={() => { setLihat('aksi'); setBuka(null) }}>📍 Per aksi</button>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={lihat === 'relawan' ? 'Cari nama relawan…' : 'Cari lokasi / relawan…'} style={{ flex: '1 1 160px' }} />
          </div>
          <div className="scy" style={{ maxHeight: 380 }}>
            {lihat === 'relawan' && daftarR.map((x) => (
              <div key={x.key} className="rel">
                <button type="button" className="rel-h" onClick={() => setBuka(buka === x.key ? null : x.key)} aria-expanded={buka === x.key}>
                  <span className="rel-n">{x.nama}</span>
                  <span className="rel-b" title={`FFC ${x.ffc} · BUYD ${x.buyd}`}>
                    <i style={{ width: `${(x.ffc / maks) * 100}%`, background: '#1f7a4d' }} />
                    <i style={{ width: `${(x.buyd / maks) * 100}%`, background: 'var(--o)' }} />
                    <i style={{ width: `${((x.jumlah - x.ffc - x.buyd) / maks) * 100}%`, background: '#94a3b8' }} />
                  </span>
                  <b>{x.jumlah}×</b>
                </button>
                {buka === x.key && (
                  <div className="chips" style={{ margin: '2px 0 8px' }}>
                    {x.aksi.map((a) => <span key={a.id} className="chip" style={{ padding: '3px 12px' }}><span className={`tag ${a.program}`}>{a.program}</span> {a.lokasi}{a.kota ? `, ${a.kota}` : ''} · {tglPendek(a.tanggal)}</span>)}
                  </div>
                )}
              </div>
            ))}
            {lihat === 'aksi' && daftarA.map((a) => (
              <div key={a.id} className="rel">
                <button type="button" className="rel-h" onClick={() => setBuka(buka === a.id ? null : a.id)} aria-expanded={buka === a.id}>
                  <span className="rel-n"><span className={`tag ${a.program}`}>{a.program}</span> {a.lokasi}<span className="m"> · {a.kota ? `${a.kota} · ` : ''}{tglPendek(a.tanggal)}</span></span>
                  <b>{a.relawan.length} relawan</b>
                </button>
                {buka === a.id && <div className="chips" style={{ margin: '2px 0 8px' }}>{a.relawan.map((n) => <span key={n} className="chip" style={{ padding: '3px 12px' }}>{n}</span>)}</div>}
              </div>
            ))}
            {((lihat === 'relawan' && daftarR.length === 0) || (lihat === 'aksi' && daftarA.length === 0)) && <div className="m">Tidak ada yang cocok.</div>}
          </div>
          <div className="m" style={{ marginTop: 6 }}>Klik baris untuk melihat detail. Warna batang: <span style={{ color: 'var(--ffc-text)' }}>■</span> FFC <span style={{ color: 'var(--o-text)' }}>■</span> BUYD. Dihitung dari aksi berstatus Terlaksana.</div>
        </>
      )}
    </div>
  )
}
