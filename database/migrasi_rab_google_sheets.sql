-- FPMS: penyimpanan koneksi Google untuk integrasi RAB.
-- Jalankan di Supabase SQL Editor setelah kode OAuth dipasang.
-- Token refresh dienkripsi di server sebelum disimpan. Jangan buka akses tabel ke client.

create table if not exists public.rab_google_sheets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_email text not null,
  google_subject text,
  refresh_token_encrypted text not null,
  scopes text not null default '',
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rab_google_oauth_state (
  nonce text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.rab_google_sheets enable row level security;
alter table public.rab_google_oauth_state enable row level security;

revoke all on public.rab_google_sheets from anon, authenticated;
revoke all on public.rab_google_oauth_state from anon, authenticated;

create index if not exists rab_google_oauth_state_expiry_idx
  on public.rab_google_oauth_state(expires_at);

-- Bersihkan state OAuth yang kedaluwarsa secara berkala saat endpoint koneksi digunakan.
