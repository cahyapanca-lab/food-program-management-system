'use client'
import { useMemo, useState } from 'react'

// Filter generik: bisa memilih beberapa opsi sekaligus. Nilai kosong berarti semua data.
export default function MultiSelectFilter({ label, allLabel, options = [], value = [], onChange, minWidth = 180, align = 'start' }) {
  const [cari, setCari] = useState('')
  const terpilih = Array.isArray(value) ? value.map(String) : []
  const pilihan = useMemo(() => options.map((o) => {
    if (Array.isArray(o)) return { value: String(o[0]), label: String(o[1] ?? o[0]) }
    if (o && typeof o === 'object') return { value: String(o.value), label: String(o.label ?? o.value) }
    return { value: String(o), label: String(o) }
  }), [options])
  const tampil = pilihan.filter((o) => o.label.toLowerCase().includes(cari.trim().toLowerCase()))
  const ubah = (nilai) => {
    const s = String(nilai)
    onChange(terpilih.includes(s) ? terpilih.filter((x) => x !== s) : [...terpilih, s])
  }
  const pilihHasil = () => onChange([...new Set([...terpilih, ...tampil.map((o) => o.value)])])
  const teks = terpilih.length ? `${label} · ${terpilih.length} dipilih` : (allLabel || `Semua ${label.toLowerCase()}`)

  return (
    <details className={`multi-filter${align === 'end' ? ' multi-filter-end' : ''}`} style={{ minWidth }}>
      <summary className="multi-filter-trigger" title={terpilih.length ? terpilih.map((v) => pilihan.find((o) => o.value === v)?.label || v).join(', ') : teks}>
        <span className="multi-filter-caption">{teks}</span>
        {terpilih.length > 0 && <span className="multi-filter-count">{terpilih.length}</span>}
        <span className="multi-filter-arrow" aria-hidden="true">⌄</span>
      </summary>
      <div className="multi-filter-panel">
        <div className="multi-filter-head">
          <b>{label}</b>
          <span className="m">{terpilih.length} dipilih dari {pilihan.length}</span>
        </div>
        {pilihan.length > 7 && (
          <input className="multi-filter-search" type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder={`Cari ${label.toLowerCase()}…`} aria-label={`Cari ${label}`} />
        )}
        <div className="multi-filter-actions">
          <button type="button" className="sec" onClick={pilihHasil} disabled={!tampil.length}>Pilih {cari ? 'hasil' : 'semua'}</button>
          <button type="button" className="sec" onClick={() => { onChange([]); setCari('') }} disabled={!terpilih.length}>Bersihkan</button>
        </div>
        <div className="multi-filter-options">
          {tampil.length ? tampil.map((o) => (
            <label className="multi-filter-option" key={o.value}>
              <input type="checkbox" checked={terpilih.includes(o.value)} onChange={() => ubah(o.value)} />
              <span>{o.label}</span>
            </label>
          )) : <div className="m" style={{ padding: 10 }}>Tidak ada pilihan yang cocok.</div>}
        </div>
        {terpilih.length > 0 && (
          <div className="multi-filter-selected">
            {terpilih.slice(0, 6).map((v) => <span className="multi-filter-chip" key={v}>{pilihan.find((o) => o.value === v)?.label || v}</span>)}
            {terpilih.length > 6 && <span className="m">+{terpilih.length - 6} lainnya</span>}
          </div>
        )}
      </div>
    </details>
  )
}
