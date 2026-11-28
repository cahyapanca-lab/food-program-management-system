-- =====================================================================
-- migrasi_v16.sql - PROFIL ASET TERPADU + STOK ALAT
-- Jalankan SEKALI di Supabase > SQL Editor (aman diulang). Tidak menghapus atau mengubah data lama.
--  * aset.kondisi dan aset.kebutuhan : kolom baru untuk profil aset (kondisi bangunan/lembaga dan kebutuhan yang diperlukan)
--  * leader_aset()                   : ikut mengirim kondisi dan kebutuhan ke dashboard leaders (hanya lihat)
--  * alat                            : satu alat dengan nama + lokasi yang sama tidak boleh ganda (dibuat bila belum ada data ganda)
-- Prasyarat: migrasi_v7 (norm_teks) dan migrasi_v11 sudah dijalankan.
-- =====================================================================
alter table aset add column if not exists kondisi text check (char_length(kondisi) <= 3000);
alter table aset add column if not exists kebutuhan text check (char_length(kebutuhan) <= 3000);

create or replace function leader_aset() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.nama, x.id) from (
    select id, nama, kota, cluster, program, jumlah_pm, kg_beras_per_hari, pimpinan, pic, alamat,
           tahun_aset, tahun_pembaruan, status, sudah_implementasi, implementasi_terakhir, dari_pengajuan,
           lokasi_maps, latitude, longitude, titik_perkiraan, keterangan, story, rekomendasi, foto_urls, link_dokumentasi,
           kondisi, kebutuhan, dibuat_pada
    from aset order by nama, id limit 3000) x), '[]'::jsonb);
end $$;
revoke all on function leader_aset() from public, anon;
grant execute on function leader_aset() to authenticated;

do $$ begin
  if not exists (select 1 from alat where norm_teks(nama) <> '' group by norm_teks(nama), norm_teks(lokasi) having count(*) > 1) then
    create unique index if not exists alat_unik_nama_lokasi on alat (norm_teks(nama), norm_teks(lokasi)) where norm_teks(nama) <> '';
  end if;
end $$;

-- HASIL: kolom_baru harus 2; pencegah_alat_ganda 1 = aktif, 0 = masih ada alat ganda (rapikan di halaman Stok Alat lalu jalankan lagi)
select (select count(*) from information_schema.columns where table_name = 'aset' and column_name in ('kondisi', 'kebutuhan')) as kolom_baru,
       (select count(*) from pg_indexes where indexname = 'alat_unik_nama_lokasi') as pencegah_alat_ganda;
