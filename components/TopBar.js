import Link from 'next/link'
import BelPengingat from '@/components/BelPengingat'
import { IkonKembali } from '@/components/Ikon'

// Bilah atas halaman publik: kembali / nama program, tombol masuk PIC dan leaders (opsional), dan lonceng pengingat
export default function TopBar({ kembali = false, masukAdmin = false, masukLeaders = false }) {
  return (
    <header className="topbar">
      <div className="tb-in">
        {kembali && <Link href="/" className="ib" aria-label="Kembali ke halaman awal" title="Halaman awal"><IkonKembali /></Link>}
        <Link href="/" className="brand-t brand-lockup" aria-label="FPMS — halaman utama">
          <img className="brand-mark-image" src="/icon.svg" alt="" width="38" height="38" aria-hidden="true" />
          <span className="brand-copy"><strong>FPMS</strong><small>Food Program Management System</small></span>
        </Link>
        <span className="sp" />
        {masukAdmin && <Link href="/pic" className="btn-line"><span className="lg">Masuk </span>PIC</Link>}
        {masukLeaders && <Link href="/leaders" className="btn-line"><span className="lg">Masuk </span>leaders</Link>}
        <BelPengingat />
      </div>
    </header>
  )
}
