create table public.products (
  path text primary key,
  title text not null,
  category text not null,
  kind text not null check (kind in ('image', 'pdf')),
  size bigint not null,
  storage_key text not null unique,
  created_at timestamptz not null default now()
);

-- Ziyaretçiler yalnızca okuyabilir; yazma yalnızca gizli anahtarla yapılır.
alter table public.products enable row level security;
revoke all on public.products from anon, authenticated;
grant select on public.products to anon, authenticated;
grant all on public.products to service_role;
create policy "Herkes okuyabilir" on public.products for select to anon, authenticated using (true);

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('katalog', 'katalog', true, array['image/png','image/jpeg','image/gif','image/webp','application/pdf']);
