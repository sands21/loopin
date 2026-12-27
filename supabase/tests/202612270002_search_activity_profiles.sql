-- Post-migration privacy checks for search, Activity and public profiles.
-- Run in the Supabase SQL editor. It reads only, and raises an exception on failure.

do $$
declare
  v_name text;
  v_payload jsonb;
  v_expected integer;
  v_checked integer := 0;
begin
  if has_function_privilege('anon', 'public.get_my_activity()', 'execute')
     or has_function_privilege('anon', 'public.mark_activity_seen(timestamptz)', 'execute')
     or has_table_privilege('authenticated', 'private.activity_visits', 'select') then
    raise exception 'Private Activity data is reachable without the owner.';
  end if;

  for v_name in
    select min(btrim(display_name))
    from public.profiles
    where nullif(btrim(display_name), '') is not null
    group by lower(btrim(display_name))
    having count(*) = 1
  loop
    v_payload := public.get_public_profile(v_name);
    select count(*)::integer
    into v_expected
    from private.conversation_identities ci
    join public.profiles p on p.id = ci.user_id
    where btrim(p.display_name) = v_name
      and (ci.entry_mode = 'public' or ci.claimed_at is not null);

    if jsonb_array_length(v_payload -> 'conversations') <> v_expected then
      raise exception 'A public profile does not match the conversations by name.';
    end if;
    -- The visible text can contain any word, so only field names are checked.
    if (v_payload || public.search_public(v_name))::text
       ~ '"(user_id|userId|email|claimable|claimUnlockedAt)":' then
      raise exception 'A public payload contains a private field.';
    end if;
    v_checked := v_checked + 1;
  end loop;

  raise notice 'Search, Activity and profile checks passed: % people.', v_checked;
end
$$;

select 'passed'::text as status;
