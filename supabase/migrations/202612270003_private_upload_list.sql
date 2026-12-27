-- Stops people listing every file in the uploads bucket. Pictures still open by their address,
-- because the bucket is public. Members keep access to their own files, which the existing
-- update and delete rules need. Safe to run more than once.
begin;

drop policy if exists "Anyone can view uploads" on storage.objects;
drop policy if exists "Members can see their own uploads" on storage.objects;

create policy "Members can see their own uploads"
on storage.objects
for select
to authenticated
using (bucket_id = 'uploads' and (select auth.uid()) = owner);

commit;
