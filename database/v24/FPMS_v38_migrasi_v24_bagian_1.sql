-- =====================================================================
-- FPMS v38 - FIX HAPUS JADWAL + PENERIMA MANFAAT TERINTEGRASI + HAPUS RAB
-- Jalankan setelah migrasi_v23.sql. Aman dijalankan ulang.
-- Data RAB/LPD dan transaksi historis tidak dihapus oleh migrasi ini.
-- =====================================================================

-- 1) Jumlah penerima manfaat pada rincian RAB dan header LPD.
alter table public.rab_item
  add column if not exists jumlah_pm integer check (jumlah_pm is null or jumlah_pm >= 0);
alter table public.lpd_dokumen
  add column if not exists jumlah_pm integer check (jumlah_pm is null or jumlah_pm >= 0);

-- Kunci dokumen final dan pengecualian yang sangat terbatas untuk sinkronisasi relasi/backfill.
--    Dokumen FINAL tetap terkunci dan nilainya tetap; hanya relasi jadwal yang dilepas.
create or replace function public.rab_kunci_dokumen_final() returns trigger
language plpgsql set search_path = public as $$
declare v_status text;
begin
  if tg_op = 'UPDATE'
     and current_setting('fpms.allow_pm_backfill', true) = 'on'
     and old.jumlah_pm is null and new.jumlah_pm is not null
     and (to_jsonb(old) - 'jumlah_pm') = (to_jsonb(new) - 'jumlah_pm') then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and current_setting('fpms.allow_schedule_delete', true) = 'on'
     and old.jadwal_id is not null and new.jadwal_id is null
     and (to_jsonb(old) - 'jadwal_id') = (to_jsonb(new) - 'jadwal_id') then
    return new;
  end if;
  if tg_op = 'DELETE' and current_setting('fpms.allow_rab_delete', true) = 'on' then
    return old;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    select status into v_status from public.rab_dokumen where id = old.rab_id;
    if v_status = 'final' then raise exception 'RAB asal berstatus FINAL dan terkunci. Buat revisi baru untuk mengubahnya.'; end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    select status into v_status from public.rab_dokumen where id = new.rab_id;
    if v_status = 'final' then raise exception 'RAB tujuan berstatus FINAL dan terkunci. Buat revisi baru untuk mengubahnya.'; end if;
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;

create or replace function public.rab_kunci_header_final() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.status = 'final' then
    if tg_op = 'DELETE' and current_setting('fpms.allow_rab_delete', true) = 'on' then return old; end if;
    if tg_op = 'UPDATE'
       and current_setting('fpms.allow_rab_delete', true) = 'on'
       and old.versi_dari is not null and new.versi_dari is null
       and (to_jsonb(old) - 'versi_dari') = (to_jsonb(new) - 'versi_dari') then
      return new;
    end if;
    raise exception 'RAB berstatus FINAL dan terkunci. Hapus melalui aksi hapus RAB yang terkonfirmasi atau buat revisi baru.';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;

create or replace function public.lpd_kunci_header_final() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.status = 'final' then
    if tg_op = 'UPDATE'
       and current_setting('fpms.allow_pm_backfill', true) = 'on'
       and old.jumlah_pm is null and new.jumlah_pm is not null
       and (to_jsonb(old) - 'jumlah_pm') = (to_jsonb(new) - 'jumlah_pm') then
      return new;
    end if;
    if tg_op = 'UPDATE'
       and current_setting('fpms.allow_schedule_delete', true) = 'on'
       and old.jadwal_id is not null and new.jadwal_id is null
       and (to_jsonb(old) - 'jadwal_id') = (to_jsonb(new) - 'jadwal_id') then
      return new;
    end if;
    if tg_op = 'UPDATE'
       and current_setting('fpms.allow_rab_delete', true) = 'on'
       and old.rab_id is not null and new.rab_id is null
       and (to_jsonb(old) - 'rab_id') = (to_jsonb(new) - 'rab_id') then
      return new;
    end if;
    raise exception 'LPD final terkunci. Buat revisi baru untuk mengubahnya.';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;


