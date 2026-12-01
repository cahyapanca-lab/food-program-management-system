// Draft usulan aset: teks + titik lokasi di localStorage, foto dan berkas di IndexedDB (supaya tidak hilang saat pindah aplikasi / halaman dimuat ulang)
const KUNCI = 'fpms-draft-pengajuan-v1'
const buka = () => new Promise((ok, gagal) => {
  const r = indexedDB.open('fpms-draft', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('berkas')
  r.onsuccess = () => ok(r.result)
  r.onerror = () => gagal(r.error)
})
const tx = async (mode, fn) => {
  const db = await buka()
  try { return await new Promise((ok, gagal) => { const r = fn(db.transaction('berkas', mode).objectStore('berkas')); r.onsuccess = () => ok(r.result); r.onerror = () => gagal(r.error) }) } finally { db.close() }
}

export function bacaDraft() { try { return JSON.parse(localStorage.getItem(KUNCI) || 'null') } catch { return null } }
export function simpanDraft(data) { try { localStorage.setItem(KUNCI, JSON.stringify(data)) } catch {} }
export async function simpanBerkas(data) { try { await tx('readwrite', (s) => s.put(data, 'draft')) } catch {} }
export async function bacaBerkas() { try { return (await tx('readonly', (s) => s.get('draft'))) || null } catch { return null } }
export async function hapusDraft() {
  try { localStorage.removeItem(KUNCI) } catch {}
  try { await tx('readwrite', (s) => s.delete('draft')) } catch {}
}
