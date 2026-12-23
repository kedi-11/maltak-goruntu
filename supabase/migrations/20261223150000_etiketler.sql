alter table public.products add column tags text[] not null default '{}' check (cardinality(tags) <= 30);

-- Yetkililer yalnızca etiketleri değiştirebilir; ad ve bağlantı bilgileri siteden değiştirilemez.
grant update (tags) on public.products to authenticated;
create policy "Yetkililer etiketler" on public.products for update to authenticated
  using (exists (select 1 from public.editors where user_id = (select auth.uid())))
  with check (exists (select 1 from public.editors where user_id = (select auth.uid())));
