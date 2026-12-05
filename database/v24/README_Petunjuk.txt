FPMS v38 - Migrasi v24 (dibagi menjadi 4 bagian)

Penyebab error sebelumnya:
Supabase menerima SQL yang terpotong di tengah fungsi rab_sync_item_from_jadwal(), sehingga pembuka dollar-quote $$ tidak memiliki penutup. File sumber lengkap dipecah berdasarkan batas statement; tidak ada fungsi yang dipotong.

PETUNJUK:
1. Buka Supabase Dashboard > SQL Editor.
2. Buat query baru.
3. Jalankan file bagian 1, tunggu sukses.
4. Jalankan bagian 2, kemudian bagian 3, kemudian bagian 4.
5. Jangan menjalankan bagian secara bersamaan dan jangan hanya memilih sebagian teks di editor.

Setiap bagian harus dijalankan utuh. Bagian 1 menambahkan kolom dan memperbarui fungsi pengunci; bagian 2 memasang sinkronisasi Jadwal-RAB; bagian 3 memasang sinkronisasi LPD/Data Aset dan backfill jumlah penerima manfaat; bagian 4 memasang RPC hapus Jadwal Aksi dan RAB.

Script memakai ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE, serta DROP TRIGGER IF EXISTS sehingga dapat diulang pada umumnya. Namun, bila suatu bagian gagal, salin pesan error lengkap dan hentikan sebelum menjalankan bagian berikutnya. Jangan menghapus atau mengubah dokumen final secara manual.
