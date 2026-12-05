-- 6) RPC penghapusan Jadwal Aksi. Checklist persiapan dihapus; to-do biasa,
--    RAB, dan LPD dipertahankan, hanya relasinya yang dilepas (FK SET NULL).
create or replace function public.fpms_hapus_jadwal_aksi(p_jadwal_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_checklist integer := 0; v_deleted integer := 0; v_todo integer := 0;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Hanya admin yang dapat menghapus Jadwal Aksi.'; end if;
  if not exists (select 1 from public.jadwal_aksi where id = p_jadwal_id) then
    raise exception 'Jadwal Aksi tidak ditemukan atau sudah dihapus.';
  end if;
  select count(*)::integer into v_todo from public.tugas where jadwal_id = p_jadwal_id and tahap is null;
  perform set_config('fpms.allow_schedule_delete', 'on', true);
  delete from public.tugas where jadwal_id = p_jadwal_id and tahap is not null;
  get diagnostics v_checklist = row_count;
  delete from public.jadwal_aksi where id = p_jadwal_id;
  get diagnostics v_deleted = row_count;
  perform set_config('fpms.allow_schedule_delete', 'off', true);
  if v_deleted = 0 then raise exception 'Jadwal Aksi tidak terhapus. Muat ulang halaman dan coba kembali.'; end if;
  return jsonb_build_object('deleted', v_deleted, 'checklist_deleted', v_checklist, 'todo_unlinked', v_todo,
    'rab_lpd_preserved', true);
exception when others then
  perform set_config('fpms.allow_schedule_delete', 'off', true);
  raise;
end $$;
revoke all on function public.fpms_hapus_jadwal_aksi(bigint) from public, anon;
grant execute on function public.fpms_hapus_jadwal_aksi(bigint) to authenticated;

-- 7) RPC penghapusan RAB/revisi. Item ikut dihapus, tetapi Jadwal Aksi dan LPD
--    tidak dihapus; referensi LPD/RAB turunan dilepas agar arsip tetap aman.
create or replace function public.fpms_hapus_rab_dokumen(p_rab_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_status text; v_items integer := 0; v_lpd integer := 0; v_revisi integer := 0; v_deleted integer := 0;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Hanya admin yang dapat menghapus RAB.'; end if;
  select status into v_status from public.rab_dokumen where id = p_rab_id for update;
  if not found then raise exception 'RAB tidak ditemukan atau sudah dihapus.'; end if;
  select count(*)::integer into v_items from public.rab_item where rab_id = p_rab_id;
  select count(*)::integer into v_lpd from public.lpd_dokumen where rab_id = p_rab_id;
  select count(*)::integer into v_revisi from public.rab_dokumen where versi_dari = p_rab_id;
  perform set_config('fpms.allow_rab_delete', 'on', true);
  delete from public.rab_dokumen where id = p_rab_id;
  get diagnostics v_deleted = row_count;
  perform set_config('fpms.allow_rab_delete', 'off', true);
  if v_deleted = 0 then raise exception 'RAB tidak terhapus. Muat ulang daftar dokumen dan coba kembali.'; end if;
  return jsonb_build_object('deleted', v_deleted, 'items_deleted', v_items,
    'lpd_preserved_and_unlinked', v_lpd, 'revisions_preserved_and_unlinked', v_revisi, 'status_before_delete', v_status);
exception when others then
  perform set_config('fpms.allow_rab_delete', 'off', true);
  raise;
end $$;
revoke all on function public.fpms_hapus_rab_dokumen(bigint) from public, anon;
grant execute on function public.fpms_hapus_rab_dokumen(bigint) to authenticated;

-- Verifikasi kolom dan fungsi utama.
select
  (select count(*) from information_schema.columns where table_schema='public' and table_name='rab_item' and column_name='jumlah_pm') as kolom_pm_rab,
  (select count(*) from information_schema.columns where table_schema='public' and table_name='lpd_dokumen' and column_name='jumlah_pm') as kolom_pm_lpd,
  (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in ('fpms_hapus_jadwal_aksi','fpms_hapus_rab_dokumen')) as fungsi_hapus;
