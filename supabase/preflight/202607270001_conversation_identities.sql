-- Read-only audit for the conversation-identity migration.
-- Run this in the Supabase SQL editor before applying the matching migration.
-- A clean result returns zero rows.

with contributions as (
  select
    t.id as thread_id,
    t.user_id,
    coalesce(t.is_anonymous, false) as is_anonymous,
    t.created_at,
    'thread'::text as contribution_type,
    t.id as contribution_id
  from public.threads t

  union all

  select
    p.thread_id,
    p.user_id,
    coalesce(p.is_anonymous, false) as is_anonymous,
    p.created_at,
    'post'::text as contribution_type,
    p.id as contribution_id
  from public.posts p
),
mixed_identities as (
  select
    thread_id,
    user_id,
    count(*) filter (where is_anonymous) as anonymous_count,
    count(*) filter (where not is_anonymous) as public_count
  from contributions
  group by thread_id, user_id
  having bool_or(is_anonymous) and bool_or(not is_anonymous)
),
vote_targets as (
  select
    v.id as vote_id,
    v.user_id as voter_id,
    v.vote_type,
    v.thread_id,
    v.post_id,
    coalesce(t.user_id, p.user_id) as contribution_owner_id
  from public.votes v
  left join public.threads t on t.id = v.thread_id
  left join public.posts p on p.id = v.post_id
),
duplicate_thread_votes as (
  select user_id, thread_id, count(*) as duplicate_count
  from public.votes
  where thread_id is not null
  group by user_id, thread_id
  having count(*) > 1
),
duplicate_post_votes as (
  select user_id, post_id, count(*) as duplicate_count
  from public.votes
  where post_id is not null
  group by user_id, post_id
  having count(*) > 1
),
missing_profiles as (
  select distinct c.user_id
  from contributions c
  left join public.profiles p on p.id = c.user_id
  where p.id is null
)
select
  'mixed_identity'::text as issue_type,
  jsonb_build_object(
    'thread_id', thread_id,
    'user_id', user_id,
    'anonymous_contributions', anonymous_count,
    'public_contributions', public_count
  ) as details
from mixed_identities

union all

select
  'malformed_vote_target',
  jsonb_build_object(
    'vote_id', vote_id,
    'thread_id', thread_id,
    'post_id', post_id
  )
from vote_targets
where num_nonnulls(thread_id, post_id) <> 1
   or contribution_owner_id is null

union all

select
  'self_vote',
  jsonb_build_object(
    'vote_id', vote_id,
    'voter_id', voter_id,
    'thread_id', thread_id,
    'post_id', post_id
  )
from vote_targets
where voter_id = contribution_owner_id

union all

select
  'negative_vote',
  jsonb_build_object('vote_id', vote_id, 'vote_type', vote_type)
from vote_targets
where vote_type <> 1

union all

select
  'duplicate_thread_vote',
  jsonb_build_object(
    'user_id', user_id,
    'thread_id', thread_id,
    'count', duplicate_count
  )
from duplicate_thread_votes

union all

select
  'duplicate_post_vote',
  jsonb_build_object(
    'user_id', user_id,
    'post_id', post_id,
    'count', duplicate_count
  )
from duplicate_post_votes

union all

select
  'missing_profile',
  jsonb_build_object('user_id', user_id)
from missing_profiles

order by issue_type, details;
