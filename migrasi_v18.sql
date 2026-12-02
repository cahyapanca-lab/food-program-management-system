-- =====================================================================
-- migrasi_v18.sql - BOTTLENECK / KENDALA LAINNYA pada jadwal aksi
-- Jalankan SEKALI di Supabase > SQL Editor (aman diulang). Tidak mengubah atau menghapus data lama.
--  * jadwal_aksi.bottleneck_tahap : tahap persiapan tempat hambatan terjadi (kode tahap checklist, mis. 'finance'); boleh kosong
--  * jadwal_aksi.bottleneck       : catatan bebas bottleneck atau kendala lainnya. TIDAK mengubah status aksi.
--  * leader_jadwal() diperbarui agar leaders (hanya lihat) ikut menerima kedua kolom ini.
-- =====================================================================
alter table jadwal_aksi add column if not exists bottleneck_tahap text;
alter table jadwal_aksi add column if not exists bottleneck text;

create or replace function leader_jadwal() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.tanggal, x.id) from (
    select id, tanggal, program, kota, lokasi, sumber_dana, pelaksana, jejaring, jumlah_bantuan, satuan, jumlah_pm,
           segmentasi, armada, pic_driver, keterangan, selesai, status_aksi, kendala_kategori, kendala_alasan,
           bottleneck_tahap, bottleneck,
           relawan, latitude, longitude, aset_id,
           jumlah_tersalur, story_implementasi, foto_dokumentasi, link_dokumentasi, laporan_pada
    from jadwal_aksi order by tanggal desc, id desc limit 3000) x), '[]'::jsonb);
end $$;
revoke all on function leader_jadwal() from public, anon;
grant execute on function leader_jadwal() to authenticated;

-- HASIL: kolom_bottleneck harus 2
select count(*) as kolom_bottleneck from information_schema.columns
 where table_name = 'jadwal_aksi' and column_name in ('bottleneck_tahap', 'bottleneck');
