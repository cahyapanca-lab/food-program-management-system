-- =====================================================================
-- FPMS v41 - DETAIL DASHBOARD LEADERS: OPERASIONAL, RAB, DAN LPD
-- Jalankan setelah migrasi_v25.sql, migrasi_v22.sql, migrasi_v23.sql,
-- dan migrasi_v24.sql berhasil diterapkan.
-- Leaders hanya menerima data baca-saja melalui RPC; tabel mentah tetap
-- terkunci oleh RLS. Nomor telepon, dokumen santri, dan nama penerima sisa
-- dana tidak dikirim ke fungsi ini.
-- =====================================================================

create or replace function public.leader_operasional_detail(p_mulai date, p_akhir date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return jsonb_build_object(
    'tugas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'judul', t.judul, 'deskripsi', t.deskripsi, 'status', t.status,
        'prioritas', t.prioritas, 'tenggat', t.tenggat, 'pj', t.penanggung_jawab,
        'selesai_pada', t.selesai_pada, 'aset_id', t.aset_id, 'aset_nama', a.nama,
        'jadwal_id', t.jadwal_id, 'jadwal_lokasi', j.lokasi, 'jadwal_tanggal', j.tanggal
      ) order by case when t.status = 'selesai' then 1 else 0 end, t.tenggat nulls last, t.id desc)
      from public.tugas t
      left join public.aset a on a.id = t.aset_id
      left join public.jadwal_aksi j on j.id = t.jadwal_id
      where (t.tenggat between p_mulai and p_akhir)
         or (t.selesai_pada is not null and (t.selesai_pada at time zone 'Asia/Jakarta')::date between p_mulai and p_akhir)
         or (t.status <> 'selesai' and (t.tenggat is null or t.tenggat < p_mulai))
    ), '[]'::jsonb),
    'alat', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'nama', a.nama, 'kategori', a.kategori, 'satuan', a.satuan,
        'lokasi', a.lokasi, 'standar', a.jumlah_standar, 'tanggal', o.tanggal,
        'baik', o.jumlah_baik, 'rusak', o.jumlah_rusak, 'hilang', o.jumlah_hilang,
        'petugas', o.petugas, 'catatan', o.catatan
      ) order by a.nama, a.id)
      from public.alat a
      left join lateral (
        select tanggal, jumlah_baik, jumlah_rusak, jumlah_hilang, petugas, catatan
        from public.opname where alat_id = a.id
        order by tanggal desc, id desc limit 1
      ) o on true
    ), '[]'::jsonb),
    'kolaborasi', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'tanggal', k.tanggal, 'mitra', k.mitra, 'jenis', k.jenis,
        'program', k.program, 'nilai', k.nilai, 'deskripsi', k.deskripsi
      ) order by k.tanggal desc, k.id desc)
      from public.kolaborasi k where k.tanggal between p_mulai and p_akhir
    ), '[]'::jsonb),
    'dana', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.id, 'tanggal', u.tanggal, 'sumber', u.sumber, 'kategori', u.kategori,
        'program', u.program, 'jumlah', u.jumlah, 'uraian', u.uraian
      ) order by u.tanggal desc, u.id desc)
      from public.penggunaan_dana u where u.tanggal between p_mulai and p_akhir
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.leader_keuangan_detail(p_mulai date, p_akhir date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return jsonb_build_object(
    'rab', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'program', d.program, 'judul', d.judul, 'lokasi', d.lokasi,
        'sumber_dana', d.sumber_dana, 'periode_mulai', d.periode_mulai,
        'periode_akhir', d.periode_akhir, 'nilai_spt', d.nilai_spt,
        'status', d.status, 'revisi', d.revisi, 'template_nama', d.template_nama,
        'template_versi', d.template_versi, 'butuh_tinjau', d.butuh_tinjau,
        'dibuat_pada', d.dibuat_pada,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', i.id, 'jenis', i.jenis, 'uraian', i.uraian, 'kota', i.kota,
            'tanggal', i.tanggal, 'qty', i.qty, 'jumlah_pm', i.jumlah_pm,
            'frekuensi', i.frekuensi, 'satuan', i.satuan,
            'harga_satuan', i.harga_satuan,
            'jumlah', coalesce(i.qty,0) * coalesce(i.frekuensi,1) * coalesce(i.harga_satuan,0),
            'keterangan', i.keterangan, 'hari', i.hari
          ) order by i.jenis, i.urutan, i.id)
          from public.rab_item i where i.rab_id = d.id
        ), '[]'::jsonb),
        'total_anggaran', coalesce((
          select sum(coalesce(i.qty,0) * coalesce(i.frekuensi,1) * coalesce(i.harga_satuan,0))
          from public.rab_item i where i.rab_id = d.id
        ), 0)
      ) order by d.periode_mulai desc, d.id desc)
      from public.rab_dokumen d
      where d.periode_mulai <= p_akhir and d.periode_akhir >= p_mulai
    ), '[]'::jsonb),
    'lpd', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'program', d.program, 'no_lpd', d.no_lpd,
        'kegiatan', d.kegiatan, 'divisi', d.divisi, 'tanggal', d.tanggal,
        'status', d.status, 'jumlah_pm', d.jumlah_pm,
        'dana_bank', d.dana_dicairkan_bank, 'dana_petty_cash', d.dana_dicairkan_petty_cash,
        'template_nama', d.template_nama, 'template_versi', d.template_versi,
        'revisi', d.revisi, 'rab_id', d.rab_id, 'jadwal_id', d.jadwal_id,
        'transaksi', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', i.id, 'kanal', i.kanal, 'tanggal', i.tanggal,
            'deskripsi', i.deskripsi, 'rincian', i.rincian,
            'jumlah', coalesce((
              select sum(case when e.value ~ '^-?[0-9]+([.][0-9]+)?$' then e.value::numeric else 0 end)
              from jsonb_each_text(coalesce(i.rincian, '{}'::jsonb)) e
              where e.key in (
                select c.col->>'key'
                from jsonb_array_elements(
                  case when jsonb_typeof(d.template_snapshot->'kolom_transaksi') = 'array' then
                    case when jsonb_array_length(d.template_snapshot->'kolom_transaksi') > 0
                      then d.template_snapshot->'kolom_transaksi'
                      else '[{"key":"bantuan_program","type":"currency"},{"key":"perkap_program","type":"currency"},{"key":"bbm","type":"currency"}]'::jsonb end
                  else '[{"key":"bantuan_program","type":"currency"},{"key":"perkap_program","type":"currency"},{"key":"bbm","type":"currency"}]'::jsonb end
                ) as c(col)
                where c.col->>'type' = 'currency' and c.col->>'key' is not null
              )
            ), 0)
          ) order by i.kanal, i.tanggal, i.urutan, i.id)
          from public.lpd_item i where i.lpd_id = d.id
        ), '[]'::jsonb),
        'total_realisasi', coalesce((
          select sum((
            select coalesce(sum(case when e.value ~ '^-?[0-9]+([.][0-9]+)?$' then e.value::numeric else 0 end),0)
            from jsonb_each_text(coalesce(i.rincian, '{}'::jsonb)) e
            where e.key in (
              select c.col->>'key'
              from jsonb_array_elements(
                case when jsonb_typeof(d.template_snapshot->'kolom_transaksi') = 'array' then
                  case when jsonb_array_length(d.template_snapshot->'kolom_transaksi') > 0
                    then d.template_snapshot->'kolom_transaksi'
                    else '[{"key":"bantuan_program","type":"currency"},{"key":"perkap_program","type":"currency"},{"key":"bbm","type":"currency"}]'::jsonb end
                else '[{"key":"bantuan_program","type":"currency"},{"key":"perkap_program","type":"currency"},{"key":"bbm","type":"currency"}]'::jsonb end
              ) as c(col)
              where c.col->>'type' = 'currency' and c.col->>'key' is not null
            )
          ))
          from public.lpd_item i where i.lpd_id = d.id
        ), 0)
      ) order by d.tanggal desc, d.id desc)
      from public.lpd_dokumen d where d.tanggal between p_mulai and p_akhir
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.leader_operasional_detail(date,date) from public, anon;
revoke all on function public.leader_keuangan_detail(date,date) from public, anon;
grant execute on function public.leader_operasional_detail(date,date) to authenticated;
grant execute on function public.leader_keuangan_detail(date,date) to authenticated;

select
  to_regprocedure('public.leader_operasional_detail(date,date)') is not null as fungsi_operasional_tersedia,
  to_regprocedure('public.leader_keuangan_detail(date,date)') is not null as fungsi_keuangan_tersedia;
