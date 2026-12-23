-- Yükleme yetkisi olan hesaplar. Buraya eklenmeyen hesap, giriş yapsa bile yükleyemez.
create table public.editors (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.editors enable row level security;
revoke all on public.editors from anon, authenticated;
grant select on public.editors to authenticated;
grant all on public.editors to service_role;
create policy "Kendi yetkisini görür" on public.editors for select to authenticated
  using (user_id = (select auth.uid()));

grant insert on public.products to authenticated;
create policy "Yetkililer ekler" on public.products for insert to authenticated
  with check (storage_key like 'yukleme/%' and exists (select 1 from public.editors where user_id = (select auth.uid())));

create policy "Yetkililer katalog dosyası yükler" on storage.objects for insert to authenticated
  with check (bucket_id = 'katalog' and name like 'yukleme/%' and exists (select 1 from public.editors where user_id = (select auth.uid())));

update storage.buckets set file_size_limit = 20971520 where id = 'katalog';
