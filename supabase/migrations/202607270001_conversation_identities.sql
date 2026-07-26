begin;

-- Abort rather than silently merging public and anonymous contributions made by
-- the same account in one conversation. Resolve any rows returned by the
-- matching preflight script before retrying this migration.
do $$
begin
  if exists (
    with contributions as (
      select id as thread_id, user_id, coalesce(is_anonymous, false) as is_anonymous
      from public.threads
      union all
      select thread_id, user_id, coalesce(is_anonymous, false) as is_anonymous
      from public.posts
    )
    select 1
    from contributions
    group by thread_id, user_id
    having bool_or(is_anonymous) and bool_or(not is_anonymous)
  ) then
    raise exception
      'Conversation identity migration stopped: mixed public/anonymous history requires manual review.';
  end if;

  if exists (
    select 1
    from public.votes v
    left join public.threads t on t.id = v.thread_id
    left join public.posts p on p.id = v.post_id
    where num_nonnulls(v.thread_id, v.post_id) <> 1
       or coalesce(t.user_id, p.user_id) is null
       or v.user_id = coalesce(t.user_id, p.user_id)
       or v.vote_type <> 1
  ) then
    raise exception
      'Conversation identity migration stopped: malformed, self, or negative votes require review.';
  end if;

  if exists (
    select 1
    from public.votes
    where thread_id is not null
    group by user_id, thread_id
    having count(*) > 1
  ) or exists (
    select 1
    from public.votes
    where post_id is not null
    group by user_id, post_id
    having count(*) > 1
  ) then
    raise exception
      'Conversation identity migration stopped: duplicate votes require review.';
  end if;

  if exists (
    with contributors as (
      select user_id from public.threads
      union
      select user_id from public.posts
    )
    select 1
    from contributors c
    left join public.profiles p on p.id = c.user_id
    where p.id is null
  ) then
    raise exception
      'Conversation identity migration stopped: a contribution owner has no profile.';
  end if;
end
$$;

create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;

create table if not exists private.conversation_identities (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_mode text not null check (entry_mode in ('public', 'anonymous')),
  alias_number integer,
  claim_unlocked_at timestamptz,
  claimed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint conversation_identities_one_per_member
    unique (thread_id, user_id),
  constraint conversation_identities_valid_state check (
    (
      entry_mode = 'public'
      and alias_number is null
      and claim_unlocked_at is null
      and claimed_at is null
    )
    or
    (
      entry_mode = 'anonymous'
      and alias_number is not null
      and alias_number > 0
      and (claimed_at is null or claim_unlocked_at is not null)
    )
  )
);

create unique index if not exists conversation_identities_alias_per_thread
  on private.conversation_identities(thread_id, alias_number)
  where alias_number is not null;

create index if not exists conversation_identities_owner
  on private.conversation_identities(user_id, claim_unlocked_at)
  where entry_mode = 'anonymous' and claimed_at is null;

alter table private.conversation_identities enable row level security;
revoke all on private.conversation_identities from public, anon, authenticated;

create or replace function private.normalize_community_category(value text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select case lower(btrim(coalesce(value, '')))
    when 'tech & science' then 'Tech & Science'
    when 'technology' then 'Tech & Science'
    when 'education' then 'Tech & Science'
    when 'creative' then 'Creative'
    when 'culture' then 'Culture'
    when 'entertainment' then 'Culture'
    when 'lifestyle' then 'Life & Work'
    when 'business' then 'Life & Work'
    when 'life & work' then 'Life & Work'
    when 'games' then 'Games & Play'
    when 'gaming' then 'Games & Play'
    when 'games & play' then 'Games & Play'
    when 'general' then 'Everything Else'
    when 'everything else' then 'Everything Else'
    else 'Everything Else'
  end;
$$;

-- Backfill stable conversation identities. Anonymous aliases follow first
-- appearance, with an anonymous opener always receiving alias 01.
with contributions as (
  select
    t.id as thread_id,
    t.user_id,
    coalesce(t.is_anonymous, false) as is_anonymous,
    t.created_at,
    true as is_opener
  from public.threads t

  union all

  select
    p.thread_id,
    p.user_id,
    coalesce(p.is_anonymous, false) as is_anonymous,
    p.created_at,
    false as is_opener
  from public.posts p
),
participants as (
  select
    thread_id,
    user_id,
    bool_or(is_anonymous) as is_anonymous,
    min(created_at) as first_contribution_at,
    bool_or(is_opener) as is_opener
  from contributions
  group by thread_id, user_id
),
anonymous_participants as (
  select
    thread_id,
    user_id,
    row_number() over (
      partition by thread_id
      order by is_opener desc, first_contribution_at, user_id
    )::integer as alias_number
  from participants
  where is_anonymous
),
prepared as (
  select
    p.thread_id,
    p.user_id,
    case when p.is_anonymous then 'anonymous' else 'public' end as entry_mode,
    a.alias_number,
    p.first_contribution_at
  from participants p
  left join anonymous_participants a
    on a.thread_id = p.thread_id and a.user_id = p.user_id
)
insert into private.conversation_identities (
  thread_id,
  user_id,
  entry_mode,
  alias_number,
  created_at,
  updated_at
)
select
  thread_id,
  user_id,
  entry_mode,
  alias_number,
  first_contribution_at,
  timezone('utc', now())
from prepared
on conflict (thread_id, user_id) do nothing;

-- Existing valid external upvotes unlock claiming retroactively but never
-- claim an identity automatically.
with upvoted_contributions as (
  select
    t.id as thread_id,
    t.user_id as contribution_owner_id,
    v.user_id as voter_id,
    v.created_at
  from public.votes v
  join public.threads t on t.id = v.thread_id
  where v.vote_type = 1

  union all

  select
    p.thread_id,
    p.user_id as contribution_owner_id,
    v.user_id as voter_id,
    v.created_at
  from public.votes v
  join public.posts p on p.id = v.post_id
  where v.vote_type = 1
),
first_unlocks as (
  select
    thread_id,
    contribution_owner_id,
    min(created_at) as claim_unlocked_at
  from upvoted_contributions
  where voter_id <> contribution_owner_id
  group by thread_id, contribution_owner_id
)
update private.conversation_identities ci
set
  claim_unlocked_at = u.claim_unlocked_at,
  updated_at = timezone('utc', now())
from first_unlocks u
where ci.thread_id = u.thread_id
  and ci.user_id = u.contribution_owner_id
  and ci.entry_mode = 'anonymous'
  and ci.claim_unlocked_at is null;

create unique index if not exists votes_one_thread_vote_per_user
  on public.votes(user_id, thread_id)
  where thread_id is not null;

create unique index if not exists votes_one_post_vote_per_user
  on public.votes(user_id, post_id)
  where post_id is not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'votes_exactly_one_target'
      and conrelid = 'public.votes'::regclass
  ) then
    alter table public.votes
      add constraint votes_exactly_one_target
      check (num_nonnulls(thread_id, post_id) = 1);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'votes_positive_only'
      and conrelid = 'public.votes'::regclass
  ) then
    alter table public.votes
      add constraint votes_positive_only
      check (vote_type = 1);
  end if;
end
$$;

create or replace function public.create_conversation(
  p_title text,
  p_content text,
  p_category text,
  p_image_url text,
  p_entry_mode text
)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_thread_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if p_entry_mode not in ('public', 'anonymous') then
    raise exception 'Choose a public or anonymous identity.';
  end if;

  if nullif(btrim(p_title), '') is null
     or nullif(btrim(p_content), '') is null
     or nullif(btrim(p_category), '') is null then
    raise exception 'Title, context, and category are required.';
  end if;

  if char_length(btrim(p_title)) > 140 then
    raise exception 'Conversation titles are limited to 140 characters.';
  end if;

  if p_entry_mode = 'public' and not exists (
    select 1
    from public.profiles
    where id = v_user_id and nullif(btrim(display_name), '') is not null
  ) then
    raise exception 'Set a public display name before posting publicly.';
  end if;

  insert into public.threads (
    title,
    content,
    user_id,
    image_url,
    category,
    tags,
    is_anonymous
  )
  values (
    btrim(p_title),
    btrim(p_content),
    v_user_id,
    nullif(btrim(p_image_url), ''),
    private.normalize_community_category(p_category),
    array[]::text[],
    p_entry_mode = 'anonymous'
  )
  returning id into v_thread_id;

  insert into private.conversation_identities (
    thread_id,
    user_id,
    entry_mode,
    alias_number
  )
  values (
    v_thread_id,
    v_user_id,
    p_entry_mode,
    case when p_entry_mode = 'anonymous' then 1 else null end
  );

  return v_thread_id;
end
$$;

create or replace function public.create_reply(
  p_thread_id uuid,
  p_parent_id uuid,
  p_content text,
  p_image_url text,
  p_entry_mode text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_identity private.conversation_identities%rowtype;
  v_alias_number integer;
  v_post_id uuid;
  v_is_locked boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if nullif(btrim(p_content), '') is null then
    raise exception 'Reply content is required.';
  end if;

  select is_locked
  into v_is_locked
  from public.threads
  where id = p_thread_id
  for update;

  if not found then
    raise exception 'Conversation not found.';
  end if;

  if v_is_locked then
    raise exception 'This conversation is locked.';
  end if;

  if p_parent_id is not null and not exists (
    select 1
    from public.posts
    where id = p_parent_id and thread_id = p_thread_id
  ) then
    raise exception 'Reply target does not belong to this conversation.';
  end if;

  select *
  into v_identity
  from private.conversation_identities
  where thread_id = p_thread_id and user_id = v_user_id
  for update;

  if not found then
    if p_entry_mode not in ('public', 'anonymous') then
      raise exception 'Choose how to enter this conversation.';
    end if;

    if p_entry_mode = 'public' and not exists (
      select 1
      from public.profiles
      where id = v_user_id and nullif(btrim(display_name), '') is not null
    ) then
      raise exception 'Set a public display name before replying publicly.';
    end if;

    if p_entry_mode = 'anonymous' then
      select coalesce(max(alias_number), 0) + 1
      into v_alias_number
      from private.conversation_identities
      where thread_id = p_thread_id;
    end if;

    insert into private.conversation_identities (
      thread_id,
      user_id,
      entry_mode,
      alias_number
    )
    values (
      p_thread_id,
      v_user_id,
      p_entry_mode,
      v_alias_number
    )
    returning * into v_identity;
  elsif p_entry_mode is not null and p_entry_mode <> v_identity.entry_mode then
    raise exception 'Your identity is fixed for this conversation.';
  end if;

  insert into public.posts (
    thread_id,
    content,
    user_id,
    parent_id,
    image_url,
    is_anonymous
  )
  values (
    p_thread_id,
    btrim(p_content),
    v_user_id,
    p_parent_id,
    nullif(btrim(p_image_url), ''),
    v_identity.entry_mode = 'anonymous' and v_identity.claimed_at is null
  )
  returning id into v_post_id;

  update public.threads
  set last_post_at = timezone('utc', now())
  where id = p_thread_id;

  return v_post_id;
end
$$;

create or replace function public.toggle_contribution_upvote(
  p_target_type text,
  p_target_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_thread_id uuid;
  v_owner_id uuid;
  v_vote_id uuid;
  v_has_upvoted boolean;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if p_target_type = 'thread' then
    select id, user_id
    into v_thread_id, v_owner_id
    from public.threads
    where id = p_target_id
    for update;
  elsif p_target_type = 'post' then
    select thread_id, user_id
    into v_thread_id, v_owner_id
    from public.posts
    where id = p_target_id
    for update;
  else
    raise exception 'Unknown contribution type.';
  end if;

  if v_owner_id is null then
    raise exception 'Contribution not found.';
  end if;

  if v_owner_id = v_user_id then
    raise exception 'You cannot upvote your own contribution.';
  end if;

  if p_target_type = 'thread' then
    select id
    into v_vote_id
    from public.votes
    where user_id = v_user_id and thread_id = p_target_id
    for update;
  else
    select id
    into v_vote_id
    from public.votes
    where user_id = v_user_id and post_id = p_target_id
    for update;
  end if;

  if v_vote_id is not null then
    delete from public.votes where id = v_vote_id;
    v_has_upvoted := false;
  else
    insert into public.votes (
      user_id,
      thread_id,
      post_id,
      vote_type
    )
    values (
      v_user_id,
      case when p_target_type = 'thread' then p_target_id else null end,
      case when p_target_type = 'post' then p_target_id else null end,
      1
    );

    update private.conversation_identities
    set
      claim_unlocked_at = coalesce(claim_unlocked_at, timezone('utc', now())),
      updated_at = timezone('utc', now())
    where thread_id = v_thread_id
      and user_id = v_owner_id
      and entry_mode = 'anonymous'
      and claimed_at is null;

    v_has_upvoted := true;
  end if;

  if p_target_type = 'thread' then
    select count(*)::integer
    into v_count
    from public.votes
    where thread_id = p_target_id and vote_type = 1;
  else
    select count(*)::integer
    into v_count
    from public.votes
    where post_id = p_target_id and vote_type = 1;
  end if;

  return jsonb_build_object(
    'hasUpvoted', v_has_upvoted,
    'upvoteCount', v_count
  );
end
$$;

create or replace function public.claim_conversation_identity(
  p_thread_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_identity private.conversation_identities%rowtype;
  v_contribution_count integer;
  v_display_name text;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select *
  into v_identity
  from private.conversation_identities
  where thread_id = p_thread_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'You have not joined this conversation.';
  end if;

  if v_identity.entry_mode <> 'anonymous' then
    raise exception 'This identity was public from the start.';
  end if;

  if v_identity.claim_unlocked_at is null then
    raise exception 'This identity has not been unlocked for claiming.';
  end if;

  if v_identity.claimed_at is not null then
    raise exception 'This identity has already been claimed.';
  end if;

  select nullif(btrim(display_name), '')
  into v_display_name
  from public.profiles
  where id = v_user_id;

  if v_display_name is null then
    raise exception 'Set a public display name before claiming.';
  end if;

  update private.conversation_identities
  set
    claimed_at = timezone('utc', now()),
    updated_at = timezone('utc', now())
  where id = v_identity.id;

  -- Compatibility for older clients during the cutover window.
  update public.threads
  set is_anonymous = false
  where id = p_thread_id and user_id = v_user_id;

  update public.posts
  set is_anonymous = false
  where thread_id = p_thread_id and user_id = v_user_id;

  select
    (case when exists (
      select 1
      from public.threads
      where id = p_thread_id and user_id = v_user_id
    ) then 1 else 0 end)
    + (
      select count(*)::integer
      from public.posts
      where thread_id = p_thread_id and user_id = v_user_id
    )
  into v_contribution_count;

  return jsonb_build_object(
    'state', 'claimed',
    'claimedAt', timezone('utc', now()),
    'displayName', v_display_name,
    'contributionCount', v_contribution_count
  );
end
$$;

create or replace function public.get_public_community()
returns jsonb
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select jsonb_build_object(
    'threads',
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'title', t.title,
          'excerpt',
            case
              when nullif(btrim(regexp_replace(coalesce(t.content, ''), '<[^>]*>', ' ', 'g')), '') is null
                then 'This conversation is waiting for its first thought.'
              when char_length(btrim(regexp_replace(t.content, '<[^>]*>', ' ', 'g'))) > 220
                then left(btrim(regexp_replace(t.content, '<[^>]*>', ' ', 'g')), 217) || '…'
              else btrim(regexp_replace(t.content, '<[^>]*>', ' ', 'g'))
            end,
          'category', private.normalize_community_category(t.category),
          'createdAt', t.created_at,
          'lastPostAt', t.last_post_at,
          'imageUrl', t.image_url,
          'isPinned', coalesce(t.is_pinned, false),
          'isLocked', coalesce(t.is_locked, false),
          'replyCount', (
            select count(*)::integer from public.posts pc where pc.thread_id = t.id
          ),
          'upvoteCount', (
            select count(*)::integer
            from public.votes vt
            where vt.thread_id = t.id and vt.vote_type = 1
          ),
          'author', jsonb_build_object(
            'kind',
              case
                when ci.entry_mode = 'anonymous' and ci.claimed_at is null then 'anonymous'
                when ci.entry_mode = 'anonymous' then 'claimed'
                else 'public'
              end,
            'name',
              case
                when ci.entry_mode = 'anonymous' and ci.claimed_at is null
                  then 'Anonymous ' || lpad(ci.alias_number::text, 2, '0')
                else coalesce(nullif(btrim(p.display_name), ''), 'Member')
              end,
            'avatarUrl',
              case
                when ci.entry_mode = 'anonymous' and ci.claimed_at is null then null
                else p.avatar_url
              end,
            'aliasNumber', ci.alias_number,
            'isAnonymous', ci.entry_mode = 'anonymous' and ci.claimed_at is null,
            'isModerator',
              case
                when ci.entry_mode = 'anonymous' and ci.claimed_at is null then false
                else lower(coalesce(p.role, '')) in ('moderator', 'admin')
              end,
            'claimedAt', ci.claimed_at,
            'isYou', auth.uid() = ci.user_id
          ),
          'viewer', jsonb_build_object(
            'ownsThread', auth.uid() = t.user_id,
            'hasUpvoted', exists (
              select 1
              from public.votes vv
              where vv.user_id = auth.uid()
                and vv.thread_id = t.id
                and vv.vote_type = 1
            ),
            'isFollowing', exists (
              select 1
              from public.thread_follows tf
              where tf.user_id = auth.uid() and tf.thread_id = t.id
            )
          )
        )
        order by coalesce(t.is_pinned, false) desc,
          coalesce(t.last_post_at, t.created_at) desc,
          t.created_at desc
      ),
      '[]'::jsonb
    )
  )
  from public.threads t
  join private.conversation_identities ci
    on ci.thread_id = t.id and ci.user_id = t.user_id
  left join public.profiles p on p.id = ci.user_id;
$$;

create or replace function public.get_public_conversation(
  p_thread_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_thread jsonb;
  v_posts jsonb;
  v_viewer_identity jsonb;
  v_viewer jsonb;
begin
  select jsonb_build_object(
    'id', t.id,
    'title', t.title,
    'content', t.content,
    'excerpt', left(coalesce(t.content, ''), 220),
    'category', private.normalize_community_category(t.category),
    'createdAt', t.created_at,
    'lastPostAt', t.last_post_at,
    'imageUrl', t.image_url,
    'isPinned', coalesce(t.is_pinned, false),
    'isLocked', coalesce(t.is_locked, false),
    'replyCount', (
      select count(*)::integer from public.posts pc where pc.thread_id = t.id
    ),
    'upvoteCount', (
      select count(*)::integer
      from public.votes vt
      where vt.thread_id = t.id and vt.vote_type = 1
    ),
    'followCount', (
      select count(*)::integer
      from public.thread_follows tf
      where tf.thread_id = t.id
    ),
    'author', jsonb_build_object(
      'kind',
        case
          when ci.entry_mode = 'anonymous' and ci.claimed_at is null then 'anonymous'
          when ci.entry_mode = 'anonymous' then 'claimed'
          else 'public'
        end,
      'name',
        case
          when ci.entry_mode = 'anonymous' and ci.claimed_at is null
            then 'Anonymous ' || lpad(ci.alias_number::text, 2, '0')
          else coalesce(nullif(btrim(p.display_name), ''), 'Member')
        end,
      'avatarUrl',
        case
          when ci.entry_mode = 'anonymous' and ci.claimed_at is null then null
          else p.avatar_url
        end,
      'aliasNumber', ci.alias_number,
      'isAnonymous', ci.entry_mode = 'anonymous' and ci.claimed_at is null,
      'isModerator',
        case
          when ci.entry_mode = 'anonymous' and ci.claimed_at is null then false
          else lower(coalesce(p.role, '')) in ('moderator', 'admin')
        end,
      'claimedAt', ci.claimed_at,
      'isYou', auth.uid() = ci.user_id
    ),
    'viewer', jsonb_build_object(
      'ownsThread', auth.uid() = t.user_id,
      'hasUpvoted', exists (
        select 1
        from public.votes vv
        where vv.user_id = auth.uid()
          and vv.thread_id = t.id
          and vv.vote_type = 1
      ),
      'isFollowing', exists (
        select 1
        from public.thread_follows tf
        where tf.user_id = auth.uid() and tf.thread_id = t.id
      )
    )
  )
  into v_thread
  from public.threads t
  join private.conversation_identities ci
    on ci.thread_id = t.id and ci.user_id = t.user_id
  left join public.profiles p on p.id = ci.user_id
  where t.id = p_thread_id;

  if v_thread is null then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', po.id,
        'content', po.content,
        'imageUrl', po.image_url,
        'parentId', po.parent_id,
        'createdAt', po.created_at,
        'upvoteCount', (
          select count(*)::integer
          from public.votes vp
          where vp.post_id = po.id and vp.vote_type = 1
        ),
        'isSolution', coalesce(po.is_solution, false),
        'author', jsonb_build_object(
          'kind',
            case
              when ci.entry_mode = 'anonymous' and ci.claimed_at is null then 'anonymous'
              when ci.entry_mode = 'anonymous' then 'claimed'
              else 'public'
            end,
          'name',
            case
              when ci.entry_mode = 'anonymous' and ci.claimed_at is null
                then 'Anonymous ' || lpad(ci.alias_number::text, 2, '0')
              else coalesce(nullif(btrim(pr.display_name), ''), 'Member')
            end,
          'avatarUrl',
            case
              when ci.entry_mode = 'anonymous' and ci.claimed_at is null then null
              else pr.avatar_url
            end,
          'aliasNumber', ci.alias_number,
          'isAnonymous', ci.entry_mode = 'anonymous' and ci.claimed_at is null,
          'isModerator',
            case
              when ci.entry_mode = 'anonymous' and ci.claimed_at is null then false
              else lower(coalesce(pr.role, '')) in ('moderator', 'admin')
            end,
          'claimedAt', ci.claimed_at,
          'isYou', auth.uid() = ci.user_id
        ),
        'viewer', jsonb_build_object(
          'ownsPost', auth.uid() = po.user_id,
          'hasUpvoted', exists (
            select 1
            from public.votes vv
            where vv.user_id = auth.uid()
              and vv.post_id = po.id
              and vv.vote_type = 1
          )
        )
      )
      order by po.created_at, po.id
    ),
    '[]'::jsonb
  )
  into v_posts
  from public.posts po
  join private.conversation_identities ci
    on ci.thread_id = po.thread_id and ci.user_id = po.user_id
  left join public.profiles pr on pr.id = ci.user_id
  where po.thread_id = p_thread_id;

  select jsonb_build_object(
    'state',
      case
        when ci.entry_mode = 'public' then 'public'
        when ci.claimed_at is not null then 'claimed'
        when ci.claim_unlocked_at is not null then 'anonymous_claimable'
        else 'anonymous_locked'
      end,
    'aliasNumber', ci.alias_number,
    'contributionCount',
      (case when exists (
        select 1
        from public.threads t
        where t.id = p_thread_id and t.user_id = auth.uid()
      ) then 1 else 0 end)
      + (
        select count(*)::integer
        from public.posts po
        where po.thread_id = p_thread_id and po.user_id = auth.uid()
      ),
    'canClaim',
      ci.entry_mode = 'anonymous'
      and ci.claim_unlocked_at is not null
      and ci.claimed_at is null,
    'claimedAt', ci.claimed_at
  )
  into v_viewer_identity
  from private.conversation_identities ci
  where ci.thread_id = p_thread_id and ci.user_id = auth.uid();

  if v_viewer_identity is null then
    v_viewer_identity := jsonb_build_object(
      'state', 'not_joined',
      'aliasNumber', null,
      'contributionCount', 0,
      'canClaim', false,
      'claimedAt', null
    );
  end if;

  select jsonb_build_object(
    'isAuthenticated', auth.uid() is not null,
    'displayName',
      case
        when auth.uid() is null then null
        else coalesce(nullif(btrim(p.display_name), ''), 'Member')
      end,
    'canModerate',
      auth.uid() is not null
      and lower(coalesce(p.role, '')) in ('moderator', 'admin'),
    'identity', v_viewer_identity
  )
  into v_viewer
  from (select 1) seed
  left join public.profiles p on p.id = auth.uid();

  return jsonb_build_object(
    'thread', v_thread,
    'posts', v_posts,
    'viewer', v_viewer
  );
end
$$;

create or replace function public.get_my_claimable_identities()
returns jsonb
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select jsonb_build_object(
    'identities',
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'threadId', ci.thread_id,
          'title', t.title,
          'aliasNumber', ci.alias_number,
          'claimUnlockedAt', ci.claim_unlocked_at,
          'contributionCount',
            (case when t.user_id = ci.user_id then 1 else 0 end)
            + (
              select count(*)::integer
              from public.posts p
              where p.thread_id = ci.thread_id and p.user_id = ci.user_id
            )
        )
        order by ci.claim_unlocked_at desc
      ),
      '[]'::jsonb
    )
  )
  from private.conversation_identities ci
  join public.threads t on t.id = ci.thread_id
  where ci.user_id = auth.uid()
    and ci.entry_mode = 'anonymous'
    and ci.claim_unlocked_at is not null
    and ci.claimed_at is null;
$$;

create or replace function public.get_my_activity()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_claimable jsonb;
  v_conversations jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  select coalesce(public.get_my_claimable_identities() -> 'identities', '[]'::jsonb)
  into v_claimable;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'title', t.title,
        'createdAt', t.created_at,
        'replyCount', (
          select count(*)::integer
          from public.posts p
          where p.thread_id = t.id
        )
      )
      order by t.created_at desc
    ),
    '[]'::jsonb
  )
  into v_conversations
  from (
    select *
    from public.threads
    where user_id = auth.uid()
    order by created_at desc
    limit 12
  ) t;

  return jsonb_build_object(
    'claimable', v_claimable,
    'conversations', v_conversations
  );
end
$$;

revoke execute on function public.create_conversation(text, text, text, text, text)
  from public, anon;
revoke execute on function public.create_reply(uuid, uuid, text, text, text)
  from public, anon;
revoke execute on function public.toggle_contribution_upvote(text, uuid)
  from public, anon;
revoke execute on function public.claim_conversation_identity(uuid)
  from public, anon;
revoke execute on function public.get_my_claimable_identities()
  from public, anon;
revoke execute on function public.get_my_activity()
  from public, anon;

grant execute on function public.create_conversation(text, text, text, text, text)
  to authenticated;
grant execute on function public.create_reply(uuid, uuid, text, text, text)
  to authenticated;
grant execute on function public.toggle_contribution_upvote(text, uuid)
  to authenticated;
grant execute on function public.claim_conversation_identity(uuid)
  to authenticated;
grant execute on function public.get_my_claimable_identities()
  to authenticated;
grant execute on function public.get_my_activity()
  to authenticated;

revoke execute on function public.get_public_community() from public;
revoke execute on function public.get_public_conversation(uuid) from public;
grant execute on function public.get_public_community() to anon, authenticated;
grant execute on function public.get_public_conversation(uuid) to anon, authenticated;

-- New clients use only the transactional functions above. Revoking these
-- direct mutation paths prevents bypassing the conversation identity invariant.
revoke insert on public.threads from authenticated;
revoke insert on public.posts from authenticated;
revoke insert, update, delete on public.votes from authenticated;

commit;
