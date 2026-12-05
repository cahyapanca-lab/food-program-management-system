-- =====================================================================
-- FPMS v39 - REKOMENDASI & PENUGASAN ASET UNTUK KEGIATAN UMUM
-- Prasyarat: migrasi_v6, v9, v11, v12, dan v16 sudah diterapkan.
-- Tidak mengubah Jadwal Aksi FFC/BUYD, RAB, LPD, atau Data Aset yang sudah ada.
-- =====================================================================

create table if not exists public.rekomendasi_kegiatan (
  id bigint generated always as identity primary key,
  -- Jangan cascade-delete riwayat rekomendasi ketika aset/usulan dihapus.
  -- Sumber hanya dapat dihapus setelah rekomendasi terkait ditangani PIC.
  aset_id bigint,
  pengajuan_id bigint,
  kategori text not null default 'lainnya' check (char_length(kategori) between 1 and 80),
  nama_kegiatan text not null check (char_length(trim(nama_kegiatan)) between 1 and 180),
  tanggal_mulai date,
  tanggal_selesai date,
  jumlah_pm integer check (jumlah_pm is null or jumlah_pm >= 0),
  penanggung_jawab text check (char_length(coalesce(penanggung_jawab,'')) <= 160),
  prioritas text not null default 'sedang' check (prioritas in ('rendah','sedang','tinggi')),
  status text not null default 'direkomendasikan' check (status in ('direkomendasikan','ditinjau','disetujui','ditugaskan','terjadwal','selesai','ditolak')),
  kebutuhan text check (char_length(coalesce(kebutuhan,'')) <= 3000),
  catatan text check (char_length(coalesce(catatan,'')) <= 3000),
  dibuat_oleh uuid default auth.uid(),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint rekomendasi_kegiatan_sumber_check check (num_nonnulls(aset_id, pengajuan_id) = 1),
  constraint rekomendasi_kegiatan_tanggal_check check (tanggal_mulai is null or tanggal_selesai is null or tanggal_selesai >= tanggal_mulai)
);

-- Pakai RESTRICT agar riwayat rekomendasi tidak hilang ketika sumber dihapus.
-- Drop nama constraint lama/standar terlebih dahulu supaya skrip aman diulang.
alter table public.rekomendasi_kegiatan drop constraint if exists rekomendasi_kegiatan_aset_id_fkey;
alter table public.rekomendasi_kegiatan drop constraint if exists rekomendasi_kegiatan_pengajuan_id_fkey;
alter table public.rekomendasi_kegiatan drop constraint if exists rekomendasi_kegiatan_aset_fk;
alter table public.rekomendasi_kegiatan drop constraint if exists rekomendasi_kegiatan_pengajuan_fk;
alter table public.rekomendasi_kegiatan
  add constraint rekomendasi_kegiatan_aset_fk foreign key (aset_id) references public.aset(id) on delete restrict;
alter table public.rekomendasi_kegiatan
  add constraint rekomendasi_kegiatan_pengajuan_fk foreign key (pengajuan_id) references public.pengajuan(id) on delete restrict;

create index if not exists rekomendasi_kegiatan_aset_idx on public.rekomendasi_kegiatan(aset_id);
create index if not exists rekomendasi_kegiatan_pengajuan_idx on public.rekomendasi_kegiatan(pengajuan_id);
create index if not exists rekomendasi_kegiatan_filter_idx on public.rekomendasi_kegiatan(kategori, status, tanggal_mulai);

alter table public.rekomendasi_kegiatan enable row level security;
drop policy if exists admin_rekomendasi_kegiatan on public.rekomendasi_kegiatan;
create policy admin_rekomendasi_kegiatan on public.rekomendasi_kegiatan
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.rekomendasi_kegiatan to authenticated;
grant usage, select on sequence public.rekomendasi_kegiatan_id_seq to authenticated;

-- Saat usulan relawan disetujui menjadi Data Aset, rekomendasinya ikut berpindah
-- dari sumber pengajuan ke aset yang baru dibuat. Riwayat rekomendasi tidak hilang.
create or replace function public.rekomendasi_tautkan_pengajuan_ke_aset()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.aset_id is not null and new.aset_id is distinct from old.aset_id then
    update public.rekomendasi_kegiatan
       set aset_id = new.aset_id,
           pengajuan_id = null,
           diperbarui_pada = now()
     where pengajuan_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists trg_rekomendasi_pengajuan_ke_aset on public.pengajuan;
create trigger trg_rekomendasi_pengajuan_ke_aset
after update of aset_id on public.pengajuan
for each row execute function public.rekomendasi_tautkan_pengajuan_ke_aset();

-- Leaders hanya membaca data rekomendasi melalui RPC ini. Nomor telepon dan
-- dokumen pribadi santri tidak disertakan; foto dan tautan dokumentasi publik disertakan.
create or replace function public.leader_rekomendasi_kegiatan()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'tidak diizinkan';
  end if;

  return coalesce((
    select jsonb_agg(x.payload order by x.dibuat_pada desc, x.id desc)
    from (
      select r.id, r.dibuat_pada,
        jsonb_build_object(
          'id', r.id,
          'aset_id', r.aset_id,
          'pengajuan_id', r.pengajuan_id,
          'kategori', r.kategori,
          'nama_kegiatan', r.nama_kegiatan,
          'tanggal_mulai', r.tanggal_mulai,
          'tanggal_selesai', r.tanggal_selesai,
          'jumlah_pm', r.jumlah_pm,
          'penanggung_jawab', r.penanggung_jawab,
          'prioritas', r.prioritas,
          'status', r.status,
          'kebutuhan', r.kebutuhan,
          'catatan', r.catatan,
          'dibuat_pada', r.dibuat_pada,
          'diperbarui_pada', r.diperbarui_pada,
          'profil', case when a.id is not null then jsonb_build_object(
            'sumber', 'Data Aset', 'id', a.id, 'nama', a.nama, 'program', a.program,
            'kota', a.kota, 'cluster', a.cluster, 'alamat', a.alamat, 'pimpinan', a.pimpinan,
            'jumlah_pm', a.jumlah_pm, 'kg_beras_per_hari', a.kg_beras_per_hari,
            'pic', a.pic, 'organisasi', a.organisasi, 'alamat_pengaju', a.alamat_pengaju,
            'tahun_aset', a.tahun_aset, 'tahun_pembaruan', a.tahun_pembaruan,
            'status_aset', a.status, 'sudah_implementasi', a.sudah_implementasi,
            'implementasi_terakhir', a.implementasi_terakhir,
            'lokasi_maps', a.lokasi_maps, 'latitude', a.latitude, 'longitude', a.longitude,
            'story', a.story, 'keterangan', a.keterangan, 'rekomendasi', a.rekomendasi,
            'kondisi', a.kondisi, 'kebutuhan', a.kebutuhan,
            'foto_urls', to_jsonb(coalesce(a.foto_urls, array[]::text[])),
            'link_dokumentasi', a.link_dokumentasi
          ) else jsonb_build_object(
            'sumber', 'Usulan Aset', 'id', p.id, 'nama', p.nama_pondok, 'program', p.program,
            'kota', p.kota, 'cluster', p.jenis, 'alamat', p.alamat_pondok, 'pimpinan', p.pimpinan,
            'jumlah_pm', p.jumlah_penghuni, 'kg_beras_per_hari', p.konsumsi_beras_kg,
            'pic', p.nama_pengaju, 'organisasi', p.organisasi,
            'kategori', p.kategori, 'story', p.story, 'rekomendasi', p.rekomendasi,
            'lokasi_maps', p.lokasi_maps, 'latitude', p.latitude, 'longitude', p.longitude,
            'foto_urls', to_jsonb(coalesce(p.foto_urls, array[]::text[])),
            'status_usulan', p.status
          ) end
        ) as payload
      from public.rekomendasi_kegiatan r
      left join public.aset a on a.id = r.aset_id
      left join public.pengajuan p on p.id = r.pengajuan_id
      order by r.dibuat_pada desc, r.id desc
      limit 3000
    ) x
  ), '[]'::jsonb);
end $$;

revoke all on function public.leader_rekomendasi_kegiatan() from public, anon;
grant execute on function public.leader_rekomendasi_kegiatan() to authenticated;

-- Verifikasi: 1 tabel, 1 trigger, 1 fungsi baca leaders.
select
  to_regclass('public.rekomendasi_kegiatan') is not null as tabel_tersedia,
  exists (select 1 from pg_trigger where tgname = 'trg_rekomendasi_pengajuan_ke_aset' and not tgisinternal) as trigger_usulan_aktif,
  exists (select 1 from pg_proc where proname = 'leader_rekomendasi_kegiatan') as fungsi_leaders_aktif;
