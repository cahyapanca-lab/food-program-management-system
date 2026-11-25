-- =====================================================================
-- migrasi_v14.sql - LAPORAN IMPLEMENTASI WAJIB UNTUK AKSI TERLAKSANA
-- Jalankan SEKALI di Supabase > SQL Editor (aman diulang). Prasyarat: migrasi_v4, v9, v10 sudah dijalankan.
-- Saat status aksi diubah menjadi Terlaksana, PIC wajib mengisi: jumlah tersalurkan, relawan yang terlibat,
-- story implementasi, dan dokumentasi (minimal 1 foto atau link). Aturan ini dijaga di form DAN di database.
-- Impor lewat SQL Editor / Table Editor tidak diperiksa. Aksi lama yang sudah Terlaksana tidak berubah.
-- =====================================================================
alter table jadwal_aksi
  add column if not exists jumlah_tersalur numeric check (jumlah_tersalur is null or jumlah_tersalur >= 0),
  add column if not exists story_implementasi text check (char_length(story_implementasi) <= 5000),
  add column if not exists foto_dokumentasi text[] not null default '{}' check (coalesce(array_length(foto_dokumentasi, 1), 0) <= 10),
  add column if not exists link_dokumentasi text,
  add column if not exists laporan_pada timestamptz;
alter table jadwal_aksi drop constraint if exists jadwal_aksi_link_dokumentasi_cek;
alter table jadwal_aksi add constraint jadwal_aksi_link_dokumentasi_cek
  check (link_dokumentasi is null or (char_length(link_dokumentasi) <= 1000 and link_dokumentasi ~* '^https?://'));

-- Aksi lama yang sudah Terlaksana: anggap yang tersalur = jumlah di jadwal (total tidak berubah)
update jadwal_aksi set jumlah_tersalur = jumlah_bantuan where status_aksi = 'terlaksana' and jumlah_tersalur is null;

create or replace function wajib_laporan_implementasi() returns trigger
language plpgsql as $$
begin
  if auth.uid() is null then return new; end if;
  if new.status_aksi = 'terlaksana' and (tg_op = 'INSERT' or old.status_aksi is distinct from 'terlaksana') then
    if new.jumlah_tersalur is null then raise exception 'Laporan implementasi belum lengkap: isi jumlah yang tersalurkan'; end if;
    if coalesce(array_length(new.relawan, 1), 0) = 0 then raise exception 'Laporan implementasi belum lengkap: isi relawan yang terlibat'; end if;
    if coalesce(btrim(new.story_implementasi), '') = '' then raise exception 'Laporan implementasi belum lengkap: tulis story implementasi'; end if;
    if coalesce(array_length(new.foto_dokumentasi, 1), 0) = 0 and coalesce(btrim(new.link_dokumentasi), '') = '' then
      raise exception 'Laporan implementasi belum lengkap: tambahkan minimal 1 foto atau link dokumentasi';
    end if;
    new.laporan_pada := coalesce(new.laporan_pada, now());
  end if;
  return new;
end $$;
drop trigger if exists trg_wajib_laporan on jadwal_aksi;
create trigger trg_wajib_laporan before insert or update on jadwal_aksi for each row execute function wajib_laporan_implementasi();

-- Leaders (hanya lihat) ikut menerima kolom laporan
create or replace function leader_jadwal() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.tanggal, x.id) from (
    select id, tanggal, program, kota, lokasi, sumber_dana, pelaksana, jejaring, jumlah_bantuan, satuan, jumlah_pm,
           segmentasi, armada, pic_driver, keterangan, selesai, status_aksi, kendala_kategori, kendala_alasan,
           relawan, latitude, longitude, aset_id,
           jumlah_tersalur, story_implementasi, foto_dokumentasi, link_dokumentasi, laporan_pada
    from jadwal_aksi order by tanggal desc, id desc limit 3000) x), '[]'::jsonb);
end $$;
revoke all on function leader_jadwal() from public, anon;
grant execute on function leader_jadwal() to authenticated;

-- HASIL: kolom_baru harus 5; trigger_ada harus 1
select (select count(*) from information_schema.columns where table_name = 'jadwal_aksi'
          and column_name in ('jumlah_tersalur', 'story_implementasi', 'foto_dokumentasi', 'link_dokumentasi', 'laporan_pada')) as kolom_baru,
       (select count(*) from pg_trigger where tgname = 'trg_wajib_laporan') as trigger_ada,
       (select count(*) from jadwal_aksi where status_aksi = 'terlaksana') as aksi_terlaksana;
