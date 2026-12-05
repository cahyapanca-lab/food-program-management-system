'use client'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// Multi-select yang konsisten di semua halaman. Panel memakai portal + fixed positioning
// agar tidak terpotong oleh card, tabel scroll, atau container dengan overflow.
export default function MultiSelectFilter({ label, allLabel, options = [], value = [], onChange, align = 'start' }) {
  const id = useId()
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [cari, setCari] = useState('')
  const [pos, setPos] = useState(null)
  const terpilih = Array.isArray(value) ? value.map(String) : []

  useEffect(() => setMounted(true), [])

  const pilihan = useMemo(() => options.map((o) => {
    if (Array.isArray(o)) return { value: String(o[0]), label: String(o[1] ?? o[0]) }
    if (o && typeof o === 'object') return { value: String(o.value), label: String(o.label ?? o.value) }
    return { value: String(o), label: String(o) }
  }), [options])
  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase()
    return pilihan.filter((o) => !q || o.label.toLowerCase().includes(q))
  }, [pilihan, cari])

  const ukurPosisi = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger || typeof window === 'undefined') return
    const r = trigger.getBoundingClientRect()
    const viewportW = document.documentElement.clientWidth || window.innerWidth
    const viewportH = window.visualViewport?.height || window.innerHeight
    const width = Math.max(220, Math.min(Math.max(r.width, 300), viewportW - 20))
    const measuredH = panelRef.current?.getBoundingClientRect().height || Math.min(390, viewportH * 0.68)
    const below = viewportH - r.bottom - 10
    const top = below >= Math.min(measuredH, 300) || r.top < measuredH + 12
      ? Math.min(r.bottom + 6, viewportH - Math.min(measuredH, viewportH - 16) - 8)
      : Math.max(8, r.top - measuredH - 6)
    let left = align === 'end' ? r.right - width : r.left
    left = Math.max(8, Math.min(left, viewportW - width - 8))
    setPos({ top: Math.max(8, top), left, width, maxHeight: Math.min(430, viewportH - 16) })
  }, [align])

  useEffect(() => {
    if (!open) return undefined
    const sync = () => ukurPosisi()
    const luar = (event) => {
      if (rootRef.current?.contains(event.target) || panelRef.current?.contains(event.target)) return
      setOpen(false)
    }
    const tombol = (event) => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false); triggerRef.current?.focus() } }
    sync()
    const frame = window.requestAnimationFrame(sync)
    document.addEventListener('pointerdown', luar, true)
    document.addEventListener('keydown', tombol, true)
    window.addEventListener('resize', sync)
    window.addEventListener('scroll', sync, true)
    window.visualViewport?.addEventListener('resize', sync)
    window.visualViewport?.addEventListener('scroll', sync)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('pointerdown', luar, true)
      document.removeEventListener('keydown', tombol, true)
      window.removeEventListener('resize', sync)
      window.removeEventListener('scroll', sync, true)
      window.visualViewport?.removeEventListener('resize', sync)
      window.visualViewport?.removeEventListener('scroll', sync)
    }
  }, [open, ukurPosisi])

  const ubah = (nilai) => {
    const s = String(nilai)
    onChange(terpilih.includes(s) ? terpilih.filter((x) => x !== s) : [...terpilih, s])
  }
  const pilihHasil = () => onChange([...new Set([...terpilih, ...tampil.map((o) => o.value)])])
  const teks = terpilih.length ? `${label} · ${terpilih.length} dipilih` : (allLabel || `Semua ${label.toLowerCase()}`)
  const panel = open && mounted ? createPortal(
    <div
      ref={panelRef}
      id={`${id}-panel`}
      className="multi-filter-panel multi-filter-portal"
      role="group"
      aria-label={`Pilihan ${label}`}
      style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight } : { visibility: 'hidden' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="multi-filter-head">
        <b>{label}</b>
        <span className="m">{terpilih.length} dipilih dari {pilihan.length}</span>
      </div>
      {pilihan.length > 7 && (
        <input className="multi-filter-search" type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder={`Cari ${label.toLowerCase()}…`} aria-label={`Cari ${label}`} autoComplete="off" />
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
          {terpilih.slice(0, 8).map((v) => <span className="multi-filter-chip" key={v}>{pilihan.find((o) => o.value === v)?.label || v}</span>)}
          {terpilih.length > 8 && <span className="m">+{terpilih.length - 8} lainnya</span>}
        </div>
      )}
    </div>, document.body) : null

  return (
    <div className={`multi-filter${align === 'end' ? ' multi-filter-end' : ''}${open ? ' is-open' : ''}`} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="multi-filter-trigger"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        title={terpilih.length ? terpilih.map((v) => pilihan.find((o) => o.value === v)?.label || v).join(', ') : teks}
        onClick={() => { setOpen((v) => !v); setCari('') }}
      >
        <span className="multi-filter-caption">{teks}</span>
        {terpilih.length > 0 && <span className="multi-filter-count">{terpilih.length}</span>}
        <span className="multi-filter-arrow" aria-hidden="true">⌄</span>
      </button>
      {panel}
    </div>
  )
}
