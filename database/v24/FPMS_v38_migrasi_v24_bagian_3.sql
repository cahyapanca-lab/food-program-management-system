-- 3) LPD: jumlah PM mengikuti jadwal untuk dokumen draft. Perubahan PM LPD draft
--    juga mengalir kembali ke jadwal yang ditautkan.
create or replace function public.fpms_sync_lpd_pm_from_jadwal() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.jumlah_pm is not distinct from old.jumlah_pm then return new; end if;
  update public.lpd_dokumen d
  set jumlah_pm = new.jumlah_pm, diperbarui_pada = now()
  where d.jadwal_id = new.id and d.status <> 'final'
    and d.jumlah_pm is distinct from new.jumlah_pm;
  return new;
end $$;
drop trigger if exists trg_fpms_sync_lpd_pm_from_jadwal on public.jadwal_aksi;
create trigger trg_fpms_sync_lpd_pm_from_jadwal
after update of jumlah_pm on public.jadwal_aksi
for each row when (old.jumlah_pm is distinct from new.jumlah_pm)
execute function public.fpms_sync_lpd_pm_from_jadwal();

create or replace function public.fpms_sync_jadwal_pm_from_lpd() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.jadwal_id is null or new.jumlah_pm is not distinct from old.jumlah_pm then return new; end if;
  perform set_config('fpms.sync_pm_from_lpd', 'on', true);
  update public.jadwal_aksi j
  set jumlah_pm = new.jumlah_pm
  where j.id = new.jadwal_id and j.jumlah_pm is distinct from new.jumlah_pm;
  perform set_config('fpms.sync_pm_from_lpd', 'off', true);
  return new;
end $$;
drop trigger if exists trg_fpms_sync_jadwal_pm_from_lpd on public.lpd_dokumen;
create trigger trg_fpms_sync_jadwal_pm_from_lpd
after update of jumlah_pm on public.lpd_dokumen
for each row when (old.jumlah_pm is distinct from new.jumlah_pm)
execute function public.fpms_sync_jadwal_pm_from_lpd();

-- 4) Data Aset menjadi nilai acuan/default untuk jadwal mendatang.
--    Perubahan profil aset mengisi jadwal mendatang yang masih kosong atau
--    masih memakai nilai profil sebelumnya. Jumlah aktual per kegiatan tidak
--    ditulis balik ke profil Data Aset agar angka master lokasi tidak tertimpa.
create or replace function public.fpms_sync_future_schedule_pm_from_asset() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.jumlah_pm is null or new.jumlah_pm is not distinct from old.jumlah_pm then return new; end if;
  perform set_config('fpms.sync_pm_from_asset', 'on', true);
  update public.jadwal_aksi j set jumlah_pm = new.jumlah_pm
  where j.aset_id = new.id and j.tanggal >= current_date
    and j.status_aksi in ('terjadwal','ditunda')
    and (j.jumlah_pm is null or j.jumlah_pm is not distinct from old.jumlah_pm);
  perform set_config('fpms.sync_pm_from_asset', 'off', true);
  return new;
end $$;
drop trigger if exists trg_fpms_sync_future_schedule_pm_from_asset on public.aset;
create trigger trg_fpms_sync_future_schedule_pm_from_asset
after update of jumlah_pm on public.aset
for each row when (old.jumlah_pm is distinct from new.jumlah_pm)
execute function public.fpms_sync_future_schedule_pm_from_asset();

-- 5) Isi jadwal mendatang dari profil Data Aset bila jadwal masih kosong.
--    Angka yang diisi di Jadwal akan diteruskan oleh trigger ke RAB/LPD draft.
update public.jadwal_aksi j
set jumlah_pm = a.jumlah_pm
from public.aset a
where j.aset_id = a.id
  and j.jumlah_pm is null
  and a.jumlah_pm is not null
  and j.tanggal >= current_date
  and coalesce(j.status_aksi, 'terjadwal') in ('terjadwal','ditunda');

-- Backfill metadata PM lama. Dokumen FINAL hanya menerima pengisian kolom PM yang
-- sebelumnya kosong; seluruh nilai keuangan dan kolom lain tetap terkunci.
do $$
begin
  perform set_config('fpms.allow_pm_backfill', 'on', true);

  update public.rab_item i
  set jumlah_pm = j.jumlah_pm
  from public.jadwal_aksi j
  where i.jadwal_id = j.id and i.jenis = 'implementasi'
    and i.jumlah_pm is null and j.jumlah_pm is not null;

  update public.lpd_dokumen d
  set jumlah_pm = j.jumlah_pm
  from public.jadwal_aksi j
  where d.jadwal_id = j.id and d.jumlah_pm is null and j.jumlah_pm is not null;

  update public.lpd_dokumen d
  set jumlah_pm = x.jumlah_pm
  from (
    select i.rab_id, sum(i.jumlah_pm)::integer as jumlah_pm
    from public.rab_item i
    where i.jenis = 'implementasi' and i.jumlah_pm is not null
    group by i.rab_id
  ) x
  where d.rab_id = x.rab_id and d.jadwal_id is null and d.jumlah_pm is null;

  perform set_config('fpms.allow_pm_backfill', 'off', true);
end $$;

