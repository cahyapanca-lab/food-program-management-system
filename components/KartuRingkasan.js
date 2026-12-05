const fmt = (n) => Number(n || 0).toLocaleString('id-ID')
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)

// Kartu ringkasan dapat diklik untuk membuka rincian sumber angka.
export default function KartuRingkasan({ totalAset, pm, asetBaru, asetImpl, aksiBulan, aksiTerlaksana, onDetail }) {
  const now = new Date()
  const tahun = now.getFullYear()
  const bulan = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const sampai = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })
  const pAset = pct(asetImpl, totalAset)
  const pAksi = pct(aksiTerlaksana, aksiBulan)
  const kartu = { marginTop: 0 }
  const list = [
    ['🏠', fmt(totalAset), 'Total aset', 'total-aset'],
    ['👥', fmt(pm), 'Penerima manfaat', 'penerima-manfaat'],
    ['✨', fmt(asetBaru), `Aset baru ${tahun}`, 'aset-baru'],
    ['🗓', fmt(aksiBulan), 'Aksi bulan ini', 'aksi-bulan'],
    ['✅', `${pAset}%`, `Aset sudah terimplementasi (${fmt(asetImpl)}/${fmt(totalAset)})`, 'aset-implementasi'],
    ['📈', `${pAksi}%`, `Implementasi aksi ${bulan}: ${fmt(aksiTerlaksana)} dari ${fmt(aksiBulan)} aksi terlaksana (per ${sampai})`, 'aksi-terlaksana'],
  ]
  return (
    <div className="grid" style={{ marginTop: 14, gridTemplateColumns: 'repeat(auto-fit,minmax(165px,1fr))' }}>
      {list.map(([icon, value, label, key], i) => {
        const inner = <><div className="ic">{icon}</div><b>{value}</b><span>{label}</span>{i === 4 && <div className="pbar"><div style={{ width: `${pAset}%` }} /></div>}{i === 5 && <div className="pbar"><div style={{ width: `${pAksi}%` }} /></div>}</>
        return onDetail ? <button type="button" className="card kpi kpi-click" style={kartu} key={key} onClick={() => onDetail(key)}>{inner}<small className="kpi-hint">Klik untuk rincian ↗</small></button>
          : <div className="card kpi" style={kartu} key={key}>{inner}</div>
      })}
    </div>
  )
}
