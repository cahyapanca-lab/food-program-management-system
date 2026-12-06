'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const ICONS = {
  home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/></>,
  aset: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/></>,
  jadwal: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h7"/></>,
  laporan: <><path d="M7 3h8l4 4v14H7z"/><path d="M15 3v5h5M10 13h6M10 17h6"/></>,
  menu: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  usulan: <><path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="9"/></>,
  rekomendasi: <><path d="M12 22c4-2 7-6 7-11a7 7 0 0 0-14 0c0 5 3 9 7 11Z"/><path d="M12 18V8M9 11l3-3 3 3"/></>,
  rab: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/></>,
  lpd: <><path d="M5 3h14v18H5z"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
  mitra: <><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 20c0-4 2-6 6-6s6 2 6 6M15 15c3 0 5 1 6 4"/></>,
  stok: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
  todo: <><rect x="4" y="4" width="16" height="17" rx="2"/><path d="m8 12 2 2 5-5M8 7h8"/></>,
  relawan: <><circle cx="12" cy="8" r="3"/><path d="M5 21c0-5 2-8 7-8s7 3 7 8"/></>,
  komentar: <><path d="M4 5h16v12H9l-5 4z"/><path d="M8 9h8M8 13h5"/></>,
  operasional: <><path d="M4 19h16M6 16l3-5 3 2 5-8 2 2"/></>,
}
function Icon({ name }) { return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[name] || ICONS.menu}</svg> }

export default function BottomNav({ primary = [], more = [], activeKey, onSelect, onLogout, ariaLabel = 'Navigasi utama' }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', close)
    document.body.classList.add('bottom-menu-open')
    return () => { document.removeEventListener('keydown', close); document.body.classList.remove('bottom-menu-open') }
  }, [open])

  function renderItem(item, compact = false) {
    const active = item.key === activeKey || (item.href && (pathname === item.href || (item.href !== '/pic' && pathname.startsWith(item.href + '/'))))
    const content = <><Icon name={item.icon}/><span>{item.label}</span>{item.badge > 0 && <i className="bottom-nav-badge">{item.badge > 99 ? '99+' : item.badge}</i>}</>
    const cls = `bottom-nav-item${active ? ' active' : ''}`
    if (item.href) return <Link key={item.key} href={item.href} className={cls} aria-current={active ? 'page' : undefined} onClick={() => setOpen(false)}>{content}</Link>
    return <button key={item.key} type="button" className={cls} aria-pressed={active} onClick={() => { item.onClick?.(); onSelect?.(item.key); setOpen(false) }}>{content}</button>
  }

  return <>
    <nav className="mobile-bottom-nav" aria-label={ariaLabel}>
      {primary.slice(0, 4).map((item) => renderItem(item))}
      <button type="button" className={`bottom-nav-item bottom-nav-menu${open ? ' active' : ''}`} aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <Icon name="menu"/><span>Menu</span>
      </button>
    </nav>
    {open && <div className="bottom-nav-backdrop" onClick={() => setOpen(false)}>
      <section className="bottom-nav-sheet" role="dialog" aria-modal="true" aria-label="Menu lainnya" onClick={e => e.stopPropagation()}>
        <div className="bottom-nav-sheet-handle"/>
        <div className="bottom-nav-sheet-head"><strong>Menu lainnya</strong><button type="button" className="bottom-nav-close" onClick={() => setOpen(false)} aria-label="Tutup menu">×</button></div>
        <div className="bottom-nav-grid">{more.map(item => renderItem(item, true))}</div>
        {onLogout && <button type="button" className="bottom-nav-logout" onClick={() => { setOpen(false); onLogout() }}>Keluar dari akun</button>}
      </section>
    </div>}
  </>
}
