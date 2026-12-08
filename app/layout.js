import './globals.css'
import DropdownCari from '@/components/DropdownCari'
import LightboxFoto from '@/components/LightboxFoto'
import PWAInstallPrompt from '@/components/PWAInstallPrompt'

export const metadata = {
  title: 'FPMS — Food Program Management System | Sekolah Relawan',
  description: 'Sistem terpadu pengelolaan program pangan Sekolah Relawan: jadwal, aset, RAB, laporan, relawan, dan mitra.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    shortcut: [{ url: '/icon.svg', type: 'image/svg+xml' }]
  }
}

export const viewport = {
  themeColor: '#173a5d',
  width: 'device-width',
  initialScale: 1
}

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}<DropdownCari /><LightboxFoto /><PWAInstallPrompt /></body>
    </html>
  )
}
