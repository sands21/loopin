-- Adds search across replies and people, what is new since a member's last visit,
-- and public profiles. Names and aliases follow the same masking as the other public
-- functions; no account IDs are returned, and nothing public says whether someone
-- has posted anonymously.
-- Requires 202607270001_conversation_identities.sql. Safe to run more than once.

begin;

-- When each member last opened Activity. "since" is what the page shows; it moves on
-- only after a break, so reloading does not hide what the member is still reading.
create table if not exists private.activity_visits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  since timestamptz not null,
  opened_at timestamptz not null
);
alter table private.activity_visits enable row level security;
revoke all on private.activity_visits from public, anon, authenticated;

-- Someone as everyone else in that conversation sees them.
create or replace function private.conversation_person(p_thread_id uuid, p_user_id uuid)
returns jsonb
language sql
stable
set search_path = public, private, pg_temp
as $$
  select jsonb_build_object(
    'kind',
      case
        when masked then 'anonymous'
        when ci.entry_mode = 'anonymous' then 'claimed'
        else 'public'
      end,
    'name',
      case
        when masked then 'Anonymous ' || lpad(ci.alias_number::text, 2, '0')
        else coalesce(nullif(btrim(p.display_name), ''), 'Member')
      end,
    'avatarUrl', case when not masked then p.avatar_url end,
    'aliasNumber', case when masked then ci.alias_number end,
    'isModerator',
      not masked and lower(coalesce(p.role, '')) in ('moderator', 'admin'),
    'isYou', coalesce(auth.uid() = ci.user_id, false)
  )
  from private.conversation_identities ci
  cross join lateral (
    select ci.entry_mode = 'anonymous' and ci.claimed_at is null as masked
  ) m
  left join public.profiles p on p.id = ci.user_id
  where ci.thread_id = p_thread_id and ci.user_id = p_user_id;
$$;

create or replace function private.plain_text(value text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select btrim(regexp_replace(coalesce(value, ''), '<[^>]*>', ' ', 'g'));
$$;

-- Up to p_size characters, starting shortly before the first match of p_term.
create or replace function private.excerpt(p_body text, p_term text, p_size integer)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select
    case
      when s.start > 1
        then '…' || regexp_replace(substr(p_body, s.start, p_size), '^\S{0,40}\s+', '')
      else left(p_body, p_size)
    end
    || case when char_length(p_body) >= s.start + p_size then '…' else '' end
  from (
    select
      case
        when p_term <> '' and strpos(lower(p_body), p_term) > p_size / 2
          then strpos(lower(p_body), p_term) - p_size / 3
        else 1
      end as start
  ) s;
$$;

-- shortcut: reads every conversation and reply on each search, and returns at most
-- 100 of each; add trigram indexes and paging once there are thousands.
create or replace function public.search_public(p_query text)
returns jsonb
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  with q as (
    select lower(btrim(left(coalesce(p_query, ''), 100))) as term
  ),
  found_threads as (
    select
      t.id,
      private.excerpt(x.body, q.term, 220) as excerpt,
      case
        when lower(btrim(t.title)) = q.term then 0
        when starts_with(lower(btrim(t.title)), q.term) then 1
        when strpos(lower(t.title), q.term) > 0 then 2
        when strpos(lower(x.body), q.term) > 0 then 3
        else 4
      end as place,
      coalesce(t.last_post_at, t.created_at) as active_at
    from q
    cross join public.threads t
    cross join lateral (select private.plain_text(t.content) as body) x
    where q.term <> ''
      and (
        strpos(lower(t.title), q.term) > 0
        or strpos(lower(x.body), q.term) > 0
        or strpos(lower(private.normalize_community_category(t.category)), q.term) > 0
      )
    order by place, active_at desc
    limit 100
  ),
  found_replies as (
    select
      po.id,
      po.created_at,
      jsonb_build_object(
        'id', po.id,
        'threadId', t.id,
        'threadTitle', t.title,
        'category', private.normalize_community_category(t.category),
        'createdAt', po.created_at,
        'excerpt', private.excerpt(x.body, q.term, 280),
        'person', private.conversation_person(po.thread_id, po.user_id),
        'replyingTo',
          private.conversation_person(parent.thread_id, parent.user_id) ->> 'name'
      ) as reply
    from q
    cross join public.posts po
    join public.threads t on t.id = po.thread_id
    left join public.posts parent on parent.id = po.parent_id
    cross join lateral (select private.plain_text(po.content) as body) x
    where q.term <> '' and strpos(lower(x.body), q.term) > 0
    order by po.created_at desc, po.id
    limit 100
  ),
  -- Only people who have spoken by name, counted only where they did.
  found_people as (
    select
      btrim(p.display_name) as name,
      p.avatar_url,
      count(*)::integer as conversations
    from q
    cross join public.profiles p
    join private.conversation_identities ci on ci.user_id = p.id
    where q.term <> ''
      and strpos(lower(p.display_name), q.term) > 0
      and (ci.entry_mode = 'public' or ci.claimed_at is not null)
    group by p.id, p.display_name, p.avatar_url
    order by lower(p.display_name)
    limit 100
  )
  select jsonb_build_object(
    'conversations', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('id', id, 'excerpt', excerpt)
          order by place, active_at desc
        ),
        '[]'::jsonb
      )
      from found_threads
    ),
    'replies', (
      select coalesce(jsonb_agg(reply order by created_at desc, id), '[]'::jsonb)
      from found_replies
    ),
    'people', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'name', name,
            'avatarUrl', avatar_url,
            'conversationCount', conversations
          )
        ),
        '[]'::jsonb
      )
      from found_people
    )
  );
$$;

-- The same answer for everyone, the member included: only conversations by name.
create or replace function public.get_public_profile(p_name text)
returns jsonb
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select jsonb_build_object(
    'name', btrim(p.display_name),
    'avatarUrl', p.avatar_url,
    'bio', nullif(btrim(p.bio), ''),
    'joinedAt', p.created_at,
    'isModerator', lower(coalesce(p.role, '')) in ('moderator', 'admin'),
    'isYou', coalesce(auth.uid() = p.id, false),
    'conversations', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', t.id,
            'relation', case when t.user_id = p.id then 'opened' else 'replied' end,
            'joinedAt', ci.created_at
          )
          order by ci.created_at desc
        ),
        '[]'::jsonb
      )
      from private.conversation_identities ci
      join public.threads t on t.id = ci.thread_id
      where ci.user_id = p.id
        and (ci.entry_mode = 'public' or ci.claimed_at is not null)
    )
  )
  from public.profiles p
  where btrim(p_name) <> ''
    and lower(btrim(p.display_name)) = lower(btrim(p_name))
  -- Names are not unique in the database yet, so an exact match and age decide.
  order by btrim(p.display_name) = btrim(p_name) desc, p.created_at, p.id
  limit 1;
$$;

-- Replaces the July version. It returns everything that one did, so an older
-- deployment keeps working.
create or replace function public.get_my_activity()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_last timestamptz;
  v_since timestamptz;
  v_conversations jsonb;
begin
  if v_me is null then
    raise exception 'Authentication required.';
  end if;

  select
    case when now() - opened_at > interval '30 minutes' then opened_at else since end
  into v_last
  from private.activity_visits
  where user_id = v_me;
  v_since := coalesce(v_last, now() - interval '7 days');

  with mine as (
    select
      ci.thread_id,
      case when t.user_id = v_me then 'opened' else 'replied' end as relation,
      case when ci.claimed_at is null then ci.alias_number end as alias_number,
      ci.claim_unlocked_at is not null and ci.claimed_at is null as claimable,
      ci.created_at as joined_at
    from private.conversation_identities ci
    join public.threads t on t.id = ci.thread_id
    where ci.user_id = v_me

    union all

    select tf.thread_id, 'following', null, false, min(tf.created_at)
    from public.thread_follows tf
    where tf.user_id = v_me
      and not exists (
        select 1
        from private.conversation_identities ci
        where ci.thread_id = tf.thread_id and ci.user_id = v_me
      )
    group by tf.thread_id
  ),
  fresh as (
    select
      po.id,
      po.thread_id,
      po.user_id,
      po.content,
      po.created_at,
      coalesce(parent.user_id, t.user_id) = v_me as to_you,
      coalesce(parent.content, t.content) as answered
    from mine m
    join public.threads t on t.id = m.thread_id
    join public.posts po on po.thread_id = m.thread_id
    left join public.posts parent on parent.id = po.parent_id
    where po.user_id <> v_me
      and po.created_at > greatest(v_since, m.joined_at)
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'title', t.title,
        'createdAt', t.created_at,
        'replyCount', (
          select count(*)::integer from public.posts pc where pc.thread_id = t.id
        ),
        'relation', m.relation,
        'aliasNumber', m.alias_number,
        'claimable', m.claimable,
        'joinedAt', m.joined_at,
        'newCount', (
          select count(*)::integer from fresh f where f.thread_id = t.id
        ),
        'newToYou', (
          select count(*)::integer from fresh f where f.thread_id = t.id and f.to_you
        ),
        'spoke', (
          select coalesce(
            jsonb_agg(distinct private.conversation_person(f.thread_id, f.user_id) ->> 'name'),
            '[]'::jsonb
          )
          from fresh f
          where f.thread_id = t.id
        ),
        'latest', (
          select jsonb_build_object(
            'id', f.id,
            'person', private.conversation_person(f.thread_id, f.user_id),
            'createdAt', f.created_at,
            'excerpt', private.excerpt(private.plain_text(f.content), '', 220),
            'answered',
              case
                when f.to_you
                  then private.excerpt(private.plain_text(f.answered), '', 160)
              end,
            'upvoteCount', (
              select count(*)::integer
              from public.votes v
              where v.post_id = f.id and v.vote_type = 1
            ),
            'hasUpvoted', exists (
              select 1
              from public.votes v
              where v.post_id = f.id and v.vote_type = 1 and v.user_id = v_me
            )
          )
          from fresh f
          where f.thread_id = t.id
          order by f.to_you desc, f.created_at desc, f.id
          limit 1
        )
      )
      order by t.created_at desc
    ),
    '[]'::jsonb
  )
  into v_conversations
  from mine m
  join public.threads t on t.id = m.thread_id;

  return jsonb_build_object(
    'claimable',
      coalesce(public.get_my_claimable_identities() -> 'identities', '[]'::jsonb),
    'conversations', v_conversations,
    'since', v_since,
    'isFirstVisit', v_last is null,
    'readAt', now()
  );
end
$$;

-- p_read_at is when the page was read, so a reply that arrived after that, or a page
-- restored from the browser's history, never counts as seen.
create or replace function public.mark_activity_seen(p_read_at timestamptz)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_read_at timestamptz := least(coalesce(p_read_at, now()), now());
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  insert into private.activity_visits as v (user_id, since, opened_at)
  values (auth.uid(), v_read_at - interval '7 days', v_read_at)
  on conflict (user_id) do update set
    since =
      case
        when excluded.opened_at - v.opened_at > interval '30 minutes' then v.opened_at
        else v.since
      end,
    opened_at = greatest(v.opened_at, excluded.opened_at);
end
$$;

revoke execute on function private.conversation_person(uuid, uuid) from public;
revoke execute on function public.search_public(text) from public;
revoke execute on function public.get_public_profile(text) from public;
revoke execute on function public.get_my_activity() from public, anon;
revoke execute on function public.mark_activity_seen(timestamptz) from public, anon;

grant execute on function public.search_public(text) to anon, authenticated;
grant execute on function public.get_public_profile(text) to anon, authenticated;
grant execute on function public.get_my_activity() to authenticated;
grant execute on function public.mark_activity_seen(timestamptz) to authenticated;

commit;
