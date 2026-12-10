'use client'
import { useMemo, useState } from 'react'

export default function AssetPicker({ assets = [], value = '', onChange, disabled = false }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = assets.find((a) => String(a.id) === String(value))
  const filtered = useMemo(() => assets.filter((a) => (String(a.nama || '') + ' ' + String(a.kota || '') + ' ' + (a.programs?.length ? a.programs.join(' ') : String(a.program || ''))).toLowerCase().includes(query.toLowerCase())).slice(0, 150), [assets, query])
  function choose(id) { onChange(id); setOpen(false); setQuery('') }
  return <>
    <button type="button" className="aset-picker-trigger" disabled={disabled} onClick={() => setOpen(true)}>
      <span>{selected?.nama || 'Pilih aset / lembaga'}</span><span aria-hidden="true">⌄</span>
    </button>
    {value && <button type="button" className="sec" style={{ marginTop: 6 }} onClick={() => choose('')}>Lepas pilihan aset</button>}
    {open && <div className="aset-picker-backdrop" onClick={() => setOpen(false)}>
      <section className="aset-picker" role="dialog" aria-modal="true" aria-label="Pilih data aset" onClick={(e) => e.stopPropagation()}>
        <div className="aset-picker-head"><div><b>Pilih data aset</b><div className="m">{assets.length} data tersedia</div></div><button type="button" className="sec" onClick={() => setOpen(false)} aria-label="Tutup">✕</button></div>
        <input autoFocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama lembaga atau kota…" />
        <div className="aset-picker-list">
          <button type="button" className={!value ? 'selected' : ''} onClick={() => choose('')}><span>Tanpa menghubungkan aset</span>{!value && <b>✓</b>}</button>
          {filtered.map((a) => <button type="button" key={a.id} className={String(value) === String(a.id) ? 'selected' : ''} onClick={() => choose(String(a.id))}><span><b>{a.nama}</b><small>{[a.kota, a.program].filter(Boolean).join(' · ') || 'Data aset'}</small></span>{String(value) === String(a.id) && <b>✓</b>}</button>)}
          {!filtered.length && <p className="m" style={{ padding: 16 }}>Tidak ada aset yang cocok dengan pencarian.</p>}
        </div>
      </section>
    </div>}
  </>
}
