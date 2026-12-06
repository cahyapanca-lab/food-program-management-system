create or replace function public.fpms_hapus_rab_dokumen(p_rab_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_status text;
  v_rab_ids bigint[] := '{}'::bigint[];
  v_lpd integer := 0;
  v_rab integer := 0;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Hanya admin yang dapat menghapus RAB.';
  end if;

  select status into v_status
  from public.rab_dokumen
  where id = p_rab_id
  for update;
  if not found then
    raise exception 'RAB tidak ditemukan atau sudah dihapus.';
  end if;

  with recursive rab_tree(id) as (
    select id from public.rab_dokumen where id = p_rab_id
    union
    select r.id from public.rab_dokumen r join rab_tree t on r.versi_dari = t.id
  )
  select coalesce(array_agg(id), '{}'::bigint[]) into v_rab_ids from rab_tree;

  perform set_config('fpms.allow_rab_delete', 'on', true);
  perform set_config('fpms.allow_schedule_delete', 'on', true);

  with recursive lpd_tree(id) as (
    select id from public.lpd_dokumen where rab_id = any(v_rab_ids)
    union
    select l.id from public.lpd_dokumen l join lpd_tree t on l.versi_dari = t.id
  )
  delete from public.lpd_dokumen where id in (select id from lpd_tree);
  get diagnostics v_lpd = row_count;

  delete from public.rab_dokumen where id = any(v_rab_ids);
  get diagnostics v_rab = row_count;

  perform set_config('fpms.allow_rab_delete', 'off', true);
  perform set_config('fpms.allow_schedule_delete', 'off', true);

  if v_rab = 0 then
    raise exception 'RAB tidak terhapus. Muat ulang daftar dokumen dan coba kembali.';
  end if;

  return jsonb_build_object(
    'deleted', v_rab,
    'items_deleted_by_fk', true,
    'lpd_documents_deleted', v_lpd,
    'revisions_deleted', greatest(v_rab - 1, 0),
    'schedules_preserved', true,
    'assets_preserved', true,
    'status_before_delete', v_status
  );
exception when others then
  perform set_config('fpms.allow_rab_delete', 'off', true);
  perform set_config('fpms.allow_schedule_delete', 'off', true);
  raise;
end
$function$;
