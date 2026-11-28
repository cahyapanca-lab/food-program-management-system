import { waLink, waNumber } from '@/lib/util'

const K_NOMOR = 'fpms_wa_nomor'
const K_AUTO = 'fpms_wa_auto'
const K_RIWAYAT = 'fpms_wa_riwayat'

// Pengaturan WhatsApp disimpan di browser PIC (localStorage), jadi tidak perlu migrasi database.
export function ambilPrefWa() {
  try {
    return {
      nomor: localStorage.getItem(K_NOMOR) || '',
      auto: localStorage.getItem(K_AUTO) !== '0',
      riwayat: JSON.parse(localStorage.getItem(K_RIWAYAT) || '[]'),
    }
  } catch { return { nomor: '', auto: true, riwayat: [] } }
}
export function simpanPrefWa({ nomor, auto }) {
  try {
    if (nomor !== undefined) {
      localStorage.setItem(K_NOMOR, nomor)
      if (waNumber(nomor)) {
        const lama = JSON.parse(localStorage.getItem(K_RIWAYAT) || '[]')
        localStorage.setItem(K_RIWAYAT, JSON.stringify([nomor, ...lama.filter((x) => x !== nomor)].slice(0, 5)))
      }
    }
    if (auto !== undefined) localStorage.setItem(K_AUTO, auto ? '1' : '0')
  } catch {}
}

const tglPanjang = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const angka = (n) => Number(n).toLocaleString('id-ID')

// Isi pesan WhatsApp dari laporan implementasi satu aksi
export function pesanLaporan(j, maksStory = 800) {
  const relawan = (j.relawan || []).join(', ')
  const tersalur = j.jumlah_tersalur ?? j.jumlah_bantuan
  const baris = [
    `*LAPORAN IMPLEMENTASI ${j.program || ''}*`.replace('  ', ' '),
    j.tanggal && `📅 ${tglPanjang(j.tanggal)}`,
    j.lokasi && `📍 ${j.lokasi}${j.kota ? `, ${j.kota}` : ''}`,
    tersalur !== '' && tersalur != null && `🍱 Tersalurkan: ${angka(tersalur)} ${j.satuan || ''}`.trim(),
    j.jumlah_pm && `👨‍👩‍👧 Penerima manfaat: ${angka(j.jumlah_pm)}`,
    relawan && `🙋 Relawan: ${relawan}`,
    j.pelaksana && `🏢 Pelaksana: ${j.pelaksana}${j.jejaring ? ` (${j.jejaring})` : ''}`,
    j.sumber_dana && `💰 Sumber dana: ${j.sumber_dana}`,
  ].filter(Boolean)
  let story = String(j.story_implementasi || '').trim()
  if (story.length > maksStory) story = story.slice(0, maksStory).trimEnd() + '…'
  if (story) baris.push('', '📝 *Story*', story)
  const dok = [j.link_dokumentasi, ...(j.foto_dokumentasi || []).slice(0, 3)].filter(Boolean)
  if (dok.length) baris.push('', '📎 *Dokumentasi*', ...dok)
  return baris.join('\n')
}

// Link wa.me; teks dipendekkan otomatis bila terlalu panjang untuk URL
export function linkLaporanWa(nomor, j) {
  let maks = 800
  let url = waLink(nomor, pesanLaporan(j, maks))
  while (url && url.length > 1900 && maks > 100) { maks -= 150; url = waLink(nomor, pesanLaporan(j, maks)) }
  return url
}
