-- Post-migration invariant checks.
-- Run in the Supabase SQL editor after applying the identity migration.
-- The script is read-only and raises an exception when an invariant fails.

do $$
declare
  v_expected_identities integer;
  v_actual_identities integer;
  v_public_community jsonb;
begin
  if to_regclass('private.conversation_identities') is null then
    raise exception 'private.conversation_identities is missing.';
  end if;

  if to_regprocedure('public.create_conversation(text,text,text,text,text)') is null
     or to_regprocedure('public.create_reply(uuid,uuid,text,text,text)') is null
     or to_regprocedure('public.toggle_contribution_upvote(text,uuid)') is null
     or to_regprocedure('public.claim_conversation_identity(uuid)') is null
     or to_regprocedure('public.get_public_community()') is null
     or to_regprocedure('public.get_public_conversation(uuid)') is null
     or to_regprocedure('public.get_my_claimable_identities()') is null
     or to_regprocedure('public.get_my_activity()') is null then
    raise exception 'One or more conversation identity functions are missing.';
  end if;

  with participants as (
    select id as thread_id, user_id from public.threads
    union
    select thread_id, user_id from public.posts
  )
  select count(*)::integer into v_expected_identities from participants;

  select count(*)::integer
  into v_actual_identities
  from private.conversation_identities;

  if v_expected_identities <> v_actual_identities then
    raise exception
      'Identity backfill mismatch: expected %, found %.',
      v_expected_identities,
      v_actual_identities;
  end if;

  if exists (
    select 1
    from private.conversation_identities
    group by thread_id, user_id
    having count(*) > 1
  ) then
    raise exception 'A member has multiple identities in one conversation.';
  end if;

  if exists (
    select 1
    from private.conversation_identities
    where (
      entry_mode = 'public'
      and (
        alias_number is not null
        or claim_unlocked_at is not null
        or claimed_at is not null
      )
    ) or (
      entry_mode = 'anonymous'
      and (
        alias_number is null
        or alias_number < 1
        or (claimed_at is not null and claim_unlocked_at is null)
      )
    )
  ) then
    raise exception 'An identity has an invalid state.';
  end if;

  if exists (
    select 1
    from private.conversation_identities
    where alias_number is not null
    group by thread_id, alias_number
    having count(*) > 1
  ) then
    raise exception 'An anonymous alias is duplicated within a conversation.';
  end if;

  select public.get_public_community() into v_public_community;

  if v_public_community::text ~ '"(user_id|userId|email|claimUnlockedAt)"' then
    raise exception 'The public Community projection contains a private field.';
  end if;

  raise notice
    'Conversation identity checks passed: % identities verified.',
    v_actual_identities;
end
$$;

select
  'passed'::text as status,
  count(*)::integer as identities_verified
from private.conversation_identities;
