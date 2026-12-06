-- Keep draft RAB implementation rows aligned with Jadwal Aksi cancellation/reactivation.
-- Final RAB documents remain immutable snapshots.

create or replace function public.rab_sync_item_from_jadwal()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_rab_ids bigint[] := '{}'::bigint[];
  v_rab_id bigint;
  v_count integer := 0;
begin
  if current_setting('fpms.sync_jadwal_from_rab', true) = 'on' then
    return new;
  end if;

  if pg_trigger_depth() > 1
     and current_setting('fpms.sync_pm_from_lpd', true) is distinct from 'on'
     and current_setting('fpms.sync_pm_from_asset', true) is distinct from 'on' then
    return new;
  end if;

  select coalesce(array_agg(distinct i.rab_id), '{}'::bigint[])
    into v_rab_ids
  from public.rab_item i
  join public.rab_dokumen d on d.id = i.rab_id
  where i.jadwal_id = new.id
    and i.jenis = 'implementasi'
    and d.status = 'draft';

  if cardinality(v_rab_ids) > 0 then
    select d.program into v_rab_id
    from public.rab_dokumen d
    where d.id = any(v_rab_ids)
      and d.program <> new.program
    limit 1;

    if v_rab_id is not null then
      raise exception 'Jadwal ini sudah terhubung ke RAB dengan program berbeda. Lepaskan atau tinjau hubungan RAB terlebih dahulu.';
    end if;
  end if;

  -- A canceled activity is removed from draft RABs; final RABs stay frozen.
  if coalesce(new.status_aksi, 'terjadwal') = 'dibatalkan' then
    delete from public.rab_item i
    using public.rab_dokumen d
    where i.rab_id = d.id
      and i.jadwal_id = new.id
      and i.jenis = 'implementasi'
      and d.status = 'draft';

    update public.rab_dokumen d
    set butuh_tinjau = exists (
          select 1 from public.rab_item i
          where i.rab_id = d.id and i.jenis = 'implementasi'
            and i.tanggal is not null
            and (i.tanggal < d.periode_mulai or i.tanggal > d.periode_akhir)
        ),
        diperbarui_pada = now()
    where d.id = any(v_rab_ids) and d.status = 'draft';

    return new;
  end if;

  -- Keep all currently linked draft RAB rows synchronized from Jadwal Aksi.
  update public.rab_item i
  set uraian = new.lokasi,
      kota = new.kota,
      tanggal = new.tanggal,
      qty = coalesce(new.jumlah_bantuan, 0),
      jumlah_pm = new.jumlah_pm,
      frekuensi = coalesce(new.rab_frekuensi, 1),
      satuan = new.satuan,
      harga_satuan = coalesce(new.rab_harga_satuan, 0),
      keterangan = new.rab_keterangan,
      hari = case when new.tanggal is null then null else
        (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from new.tanggal)::int + 1] end,
      diperbarui_pada = now()
  where i.jadwal_id = new.id
    and i.jenis = 'implementasi'
    and exists (
      select 1 from public.rab_dokumen d
      where d.id = i.rab_id and d.status = 'draft'
    );

  update public.rab_dokumen d
  set butuh_tinjau = exists (
        select 1 from public.rab_item i
        where i.rab_id = d.id and i.jenis = 'implementasi'
          and i.tanggal is not null
          and (i.tanggal < d.periode_mulai or i.tanggal > d.periode_akhir)
      ),
      diperbarui_pada = now()
  where d.id = any(v_rab_ids) and d.status = 'draft';

  -- If a canceled activity is reactivated, attach it only when one draft RAB
  -- unambiguously owns its program and date.
  if coalesce(old.status_aksi, 'terjadwal') = 'dibatalkan'
     and coalesce(new.status_aksi, 'terjadwal') <> 'dibatalkan'
     and new.tanggal is not null then
    select count(*)::integer, min(d.id)
      into v_count, v_rab_id
    from public.rab_dokumen d
    where d.program = new.program
      and d.status = 'draft'
      and new.tanggal between d.periode_mulai and d.periode_akhir;

    if v_count = 1 then
      insert into public.rab_item (
        rab_id, jenis, jadwal_id, uraian, kota, tanggal, qty, jumlah_pm,
        frekuensi, satuan, harga_satuan, keterangan, hari, urutan
      )
      values (
        v_rab_id, 'implementasi', new.id, new.lokasi, new.kota, new.tanggal,
        coalesce(new.jumlah_bantuan, 0), new.jumlah_pm,
        coalesce(new.rab_frekuensi, 1), new.satuan,
        coalesce(new.rab_harga_satuan, 0), new.rab_keterangan,
        (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from new.tanggal)::int + 1],
        0
      )
      on conflict (rab_id, jadwal_id)
        where jenis = 'implementasi' and jadwal_id is not null
      do update set
        uraian = excluded.uraian,
        kota = excluded.kota,
        tanggal = excluded.tanggal,
        qty = excluded.qty,
        jumlah_pm = excluded.jumlah_pm,
        frekuensi = excluded.frekuensi,
        satuan = excluded.satuan,
        harga_satuan = excluded.harga_satuan,
        keterangan = excluded.keterangan,
        hari = excluded.hari,
        diperbarui_pada = now();
    end if;
  end if;

  return new;
end
$function$;

create or replace function public.rab_sinkron_jadwal(p_rab_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  d public.rab_dokumen;
  v_synced integer := 0;
  v_removed integer := 0;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Hanya admin yang dapat menyusun RAB';
  end if;

  select * into d
  from public.rab_dokumen
  where id = p_rab_id
  for update;

  if not found then
    raise exception 'Dokumen RAB tidak ditemukan';
  end if;

  if d.status = 'final' then
    raise exception 'RAB final terkunci; sinkronisasi tidak dapat mengubah dokumen final';
  end if;

  delete from public.rab_item i
  using public.jadwal_aksi j
  where i.rab_id = d.id
    and i.jenis = 'implementasi'
    and i.jadwal_id = j.id
    and coalesce(j.status_aksi, 'terjadwal') = 'dibatalkan';
  get diagnostics v_removed = row_count;

  insert into public.rab_item (
    rab_id, jenis, jadwal_id, uraian, kota, tanggal, qty, jumlah_pm,
    frekuensi, satuan, harga_satuan, keterangan, hari, urutan
  )
  select
    d.id, 'implementasi', j.id, j.lokasi, j.kota, j.tanggal,
    coalesce(j.jumlah_bantuan, 0), j.jumlah_pm,
    coalesce(j.rab_frekuensi, 1), j.satuan,
    coalesce(j.rab_harga_satuan, 0), j.rab_keterangan,
    (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from j.tanggal)::int + 1],
    0
  from public.jadwal_aksi j
  where j.program = d.program
    and coalesce(j.status_aksi, 'terjadwal') <> 'dibatalkan'
    and (
      j.tanggal between d.periode_mulai and d.periode_akhir
      or exists (
        select 1 from public.rab_item linked
        where linked.rab_id = d.id
          and linked.jadwal_id = j.id
          and linked.jenis = 'implementasi'
      )
    )
  order by j.tanggal, j.id
  on conflict (rab_id, jadwal_id)
    where jenis = 'implementasi' and jadwal_id is not null
  do update set
    uraian = excluded.uraian,
    kota = excluded.kota,
    tanggal = excluded.tanggal,
    qty = excluded.qty,
    jumlah_pm = excluded.jumlah_pm,
    frekuensi = excluded.frekuensi,
    satuan = excluded.satuan,
    harga_satuan = excluded.harga_satuan,
    keterangan = excluded.keterangan,
    hari = excluded.hari,
    diperbarui_pada = now()
  where (
    rab_item.uraian, rab_item.kota, rab_item.tanggal, rab_item.qty,
    rab_item.jumlah_pm, rab_item.frekuensi, rab_item.satuan,
    rab_item.harga_satuan, rab_item.keterangan, rab_item.hari
  ) is distinct from (
    excluded.uraian, excluded.kota, excluded.tanggal, excluded.qty,
    excluded.jumlah_pm, excluded.frekuensi, excluded.satuan,
    excluded.harga_satuan, excluded.keterangan, excluded.hari
  );
  get diagnostics v_synced = row_count;

  update public.rab_dokumen d
  set butuh_tinjau = exists (
        select 1 from public.rab_item i
        where i.rab_id = d.id and i.jenis = 'implementasi'
          and i.tanggal is not null
          and (i.tanggal < d.periode_mulai or i.tanggal > d.periode_akhir)
      ),
      diperbarui_pada = now()
  where d.id = p_rab_id;

  return jsonb_build_object(
    'disinkronkan', v_synced,
    'jadwal_dibatalkan_dilepas', v_removed
  );
end
$function$;
