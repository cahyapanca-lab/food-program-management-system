-- =====================================================================
-- migrasi_v17.sql - CHECKLIST PERSIAPAN AKSI (tahap to-do per jadwal aksi)
-- Jalankan SEKALI di Supabase > SQL Editor (aman diulang). Tidak menghapus atau mengubah data lama.
--  * tugas.tahap : penanda tahap checklist (rab, finance, konf_lokasi, kendaraan, konf_jejaring, implementasi, dokumentasi, lpd).
--                  To-do biasa tetap kosong (null).
--  * Satu jadwal aksi hanya boleh punya satu to-do untuk tiap tahap (mencegah checklist ganda).
-- =====================================================================
alter table tugas add column if not exists tahap text
  check (tahap is null or tahap in ('rab','finance','konf_lokasi','kendaraan','konf_jejaring','implementasi','dokumentasi','lpd'));

create unique index if not exists tugas_unik_jadwal_tahap on tugas (jadwal_id, tahap)
  where tahap is not null and jadwal_id is not null;

-- HASIL: kolom_tahap harus 1; pencegah_ganda harus 1
select (select count(*) from information_schema.columns where table_name = 'tugas' and column_name = 'tahap') as kolom_tahap,
       (select count(*) from pg_indexes where indexname = 'tugas_unik_jadwal_tahap') as pencegah_ganda;
