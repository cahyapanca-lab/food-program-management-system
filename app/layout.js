import './globals.css'
import DropdownCari from '@/components/DropdownCari'
import LightboxFoto from '@/components/LightboxFoto'

export const metadata = {
  title: 'FPMS — Food Program Management System | Sekolah Relawan',
  description: 'Sistem terpadu pengelolaan program pangan Sekolah Relawan: jadwal, aset, RAB, laporan, relawan, dan mitra.'
}

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}<DropdownCari /><LightboxFoto /></body>
    </html>
  )
}
