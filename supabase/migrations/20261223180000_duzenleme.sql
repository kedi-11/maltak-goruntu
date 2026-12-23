-- Fotoğraf değişince önizlemenin yenilenmesi için kullanılır.
alter table public.products add column updated_at timestamptz;

-- Bağlantıyı belirleyen storage_key ve path siteden değiştirilemez; görsel linki bu yüzden sabittir.
grant update (title, size, updated_at) on public.products to authenticated;

create policy "Yetkililer katalog dosyasını okur" on storage.objects for select to authenticated
  using (bucket_id = 'katalog' and exists (select 1 from public.editors where user_id = (select auth.uid())));
create policy "Yetkililer katalog dosyasını değiştirir" on storage.objects for update to authenticated
  using (bucket_id = 'katalog' and exists (select 1 from public.editors where user_id = (select auth.uid())))
  with check (bucket_id = 'katalog' and exists (select 1 from public.editors where user_id = (select auth.uid())));
