-- Adds who is in each conversation and its latest reply to the public Community
-- projection, so Home can draw a loop from real people. Names and aliases follow
-- the same masking as get_public_conversation; no account IDs are returned.
-- Requires 202607270001_conversation_identities.sql. Safe to run more than once.

create or replace function public.get_public_community()
returns jsonb
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  with people as (
    select
      ci.thread_id,
      ci.user_id,
      jsonb_build_object(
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
        'aliasNumber', case when ci.claimed_at is null then ci.alias_number end,
        'isModerator',
          case
            when ci.entry_mode = 'anonymous' and ci.claimed_at is null then false
            else lower(coalesce(p.role, '')) in ('moderator', 'admin')
          end,
        'isYou', auth.uid() = ci.user_id
      ) as person
    from private.conversation_identities ci
    left join public.profiles p on p.id = ci.user_id
  ),
  seats as (
    select
      c.thread_id,
      c.user_id,
      row_number() over (
        partition by c.thread_id
        order by bool_or(c.is_opener) desc, min(c.created_at), c.user_id
      ) as seat
    from (
      select id as thread_id, user_id, created_at, true as is_opener
      from public.threads
      union all
      select thread_id, user_id, created_at, false
      from public.posts
    ) c
    group by c.thread_id, c.user_id
  )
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
          'participantCount', (
            select count(*)::integer from seats s where s.thread_id = t.id
          ),
          'participants', (
            select coalesce(jsonb_agg(pe.person order by s.seat), '[]'::jsonb)
            from seats s
            join people pe on pe.thread_id = s.thread_id and pe.user_id = s.user_id
            where s.thread_id = t.id and s.seat <= 12
          ),
          'latestReply', (
            select jsonb_build_object(
              'person', pe.person,
              'createdAt', po.created_at,
              'excerpt',
                case
                  when char_length(x.body) > 160 then left(x.body, 157) || '…'
                  else x.body
                end
            )
            from public.posts po
            join people pe on pe.thread_id = po.thread_id and pe.user_id = po.user_id
            cross join lateral (
              select btrim(regexp_replace(coalesce(po.content, ''), '<[^>]*>', ' ', 'g')) as body
            ) x
            where po.thread_id = t.id
            order by po.created_at desc, po.id desc
            limit 1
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
