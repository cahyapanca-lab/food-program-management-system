'use client'
import { useEffect } from 'react'

export default function DetailInfografis({ detail, onClose, formatValue }) {
  const rows = detail?.rows || []
  useEffect(() => {
    if (!detail) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', onKey) }
  }, [detail, onClose])
  if (!detail) return null
  return (
    <div className="dash-detail-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="dash-detail-modal" role="dialog" aria-modal="true" aria-labelledby="dash-detail-title">
        <header className="dash-detail-head">
          <div>
            <div className="dash-detail-eyebrow">RINCIAN DASHBOARD</div>
            <h2 id="dash-detail-title">{detail.title}</h2>
            {detail.subtitle && <p>{detail.subtitle}</p>}
          </div>
          <button type="button" className="sec dash-detail-close" onClick={onClose} aria-label="Tutup rincian">✕</button>
        </header>
        {detail.summary && <div className="dash-detail-summary">{detail.summary}</div>}
        {rows.length ? (
          <div className="dash-detail-list">
            {rows.map((item, index) => {
              const row = typeof item === 'string' ? { title: item } : item
              const content = (
                <>
                  <span className="dash-detail-row-copy">
                    <b>{row.title || row.label || `Data ${index + 1}`}</b>
                    {row.meta && <small>{row.meta}</small>}
                    {row.note && <span>{row.note}</span>}
                  </span>
                  {row.value !== undefined && <strong>{formatValue ? formatValue(row.value, row) : row.value}</strong>}
                  {row.href && <span className="dash-detail-open">Buka ↗</span>}
                </>
              )
              return row.href ? (
                <a className="dash-detail-row" href={row.href} target="_blank" rel="noreferrer" key={row.id || index}>{content}</a>
              ) : (
                <div className="dash-detail-row" key={row.id || index}>{content}</div>
              )
            })}
          </div>
        ) : <div className="dash-detail-empty">Belum ada rincian untuk pilihan ini.</div>}
        <footer className="dash-detail-foot">
          <span>{rows.length.toLocaleString('id-ID')} data ditampilkan</span>
          <button type="button" onClick={onClose}>Tutup</button>
        </footer>
      </section>
    </div>
  )
}
