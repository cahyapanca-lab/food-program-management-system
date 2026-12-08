'use client'

import { useEffect, useState } from 'react'

export default function PWAInstallPrompt() {
  const [installEvent, setInstallEvent] = useState(null)
  const [visible, setVisible] = useState(false)
  const [ios, setIos] = useState(false)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
    if (standalone) {
      setInstalled(true)
      return
    }

    const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !window.MSStream
    setIos(isIos)

    const dismissed = window.localStorage.getItem('fpms-install-dismissed')
    const showTimer = window.setTimeout(() => {
      if (!dismissed) setVisible(true)
    }, 1800)

    const onPrompt = (event) => {
      event.preventDefault()
      setInstallEvent(event)
      if (!dismissed) setVisible(true)
    }
    const onInstalled = () => {
      setInstalled(true)
      setVisible(false)
      setInstallEvent(null)
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)

    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }

    return () => {
      window.clearTimeout(showTimer)
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function install() {
    if (!installEvent) return
    installEvent.prompt()
    await installEvent.userChoice
    setInstallEvent(null)
    setVisible(false)
  }

  function dismiss() {
    setVisible(false)
    window.localStorage.setItem('fpms-install-dismissed', '1')
  }

  if (!visible || installed || (!installEvent && !ios)) return null

  return (
    <aside className="pwa-install-banner" aria-label="Instal aplikasi FPMS">
      <div className="pwa-install-icon"><img src="/icon.svg" alt="" width="38" height="38" /></div>
      <div className="pwa-install-copy">
        <strong>Pasang FPMS</strong>
        <span>{ios ? 'Tambahkan ke Layar Utama melalui menu Bagikan di browser.' : 'Akses lebih cepat dari layar utama, tanpa perlu mencari alamat website.'}</span>
      </div>
      {installEvent && <button type="button" className="pwa-install-action" onClick={install}>Instal</button>}
      {ios && <span className="pwa-install-hint">Bagikan ↗</span>}
      <button type="button" className="pwa-install-dismiss" onClick={dismiss} aria-label="Tutup pemberitahuan instalasi">×</button>
    </aside>
  )
}
