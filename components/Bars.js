export default function Bars({ data = [], onSelect }) {
  const max = Math.max(1, ...data.map((d) => Number(d[1]) || 0))
  if (data.length === 0) return <div className="m">Belum ada data.</div>
  return data.map(([k, v], i) => {
    const isi = (
      <>
        <span className="lbl" title={k}>{k}</span>
        <span className="bw"><span className="bar" style={{ width: `${(Number(v || 0) / max) * 100}%` }} /></span>
        <b>{Number(v || 0).toLocaleString('id-ID')}</b>
      </>
    )
    return onSelect ? (
      <button type="button" className="row bar-row" key={`${k}-${i}`} onClick={() => onSelect(k, v)} aria-label={`Lihat rincian ${k}: ${v}`}>
        {isi}
      </button>
    ) : <div className="row" key={`${k}-${i}`}>{isi}</div>
  })
}
