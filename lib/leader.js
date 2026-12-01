import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// Membaca data untuk dashboard leaders lewat fungsi baca-saja di Supabase (diperbarui tiap 1 menit)
export function useLeaderData(fn) {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let batal = false
    const muat = async () => {
      const { data, error } = await supabase.rpc(fn)
      if (batal) return
      if (error) setErr(error.message.includes(fn) ? `Fungsi ${fn} belum ada di Supabase. Jalankan migrasi terbaru (v10, v13, v14, dan v18 untuk Mitra & Dana, Stok Alat, To-do, dan Laporan).` : error.message)
      else { setErr(''); setRows(Array.isArray(data) ? data : []) }
    }
    muat()
    const t = setInterval(muat, 60000)
    return () => { batal = true; clearInterval(t) }
  }, [fn])
  return { rows, err }
}
