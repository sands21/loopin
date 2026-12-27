# Loopin

**Have you been Loopin'?**

Loopin is a public-read community forum for open-ended conversations. A member can enter a
conversation publicly or start without their name; the first upvote from someone else unlocks the
option to claim that anonymous identity later. Claiming is always explicit. Staying anonymous is
always allowed.

The project takes its name from “looping” with the final **g** removed. Its open-loop mark carries
the same idea: a conversation is intentionally left open for another person to enter.

## What you can do

- Browse conversations through Active, Latest, Unanswered, Following, and six category lenses.
- Read public conversation pages without signing in.
- Start Markdown conversations with an optional image and a locally saved draft.
- Reply one level deep, upvote contributions, and follow conversations.
- Enter each conversation under a public profile or one stable anonymous identity such as
  `Anonymous 01`.
- Unlock the option to claim an anonymous identity when another member upvotes one of its
  contributions.
- Search conversations, replies, and the people who spoke by name, filtered by category.
- See what is new since your last visit in Activity, and answer or upvote from there.
- Open anyone's public profile, which lists only conversations they joined by name.
- Sign in with email and password, Google, or GitHub.
- Edit your name, picture, and bio, see your own anonymous conversations privately, and sign out.
- Pin or lock conversations when signed in with a moderator account.

Loopin deliberately does not invent trending modules, activity metrics, or fake community content
to make a small forum look busy. When the community is quiet, the interface says so.

## Anonymity, honestly

Anonymous participation hides a member's public profile from other readers and gives them one
stable numbered identity within that conversation. The identity choice is fixed for that
conversation.

The first upvote from another account permanently unlocks claiming. Claiming is optional,
irreversible, and reveals every contribution made through that anonymous identity in the
conversation. Removing the upvote does not remove the unlock, and an unlocked identity may remain
anonymous forever.

Anonymous participation is **pseudonymous**, not untraceable: the underlying account association is
retained so moderation and infrastructure-level safety work remain possible.

A production Supabase project must enforce this boundary with Row Level Security, restricted column
grants, and safe public projections. Public clients should never be able to select account IDs or
private profile fields from anonymous contributions.

## Design

The current redesign uses a system called **Loop & Notch**:

- an open loop represents a conversation with room for another person;
- a dot represents a person or contribution;
- arcs and soft notches organize categories, replies, and selected states.

The visual system pairs a warm canvas with Loop blue and restrained pastel category colours. GT
Maru is used for expressive headings and Instrument Sans handles interface and reading text.

## Stack

- [Next.js 15](https://nextjs.org/) App Router
- React 19 and TypeScript
- Tailwind CSS 3
- [Supabase](https://supabase.com/) for Postgres, Auth, Storage, and RLS
- React Markdown with GitHub Flavored Markdown
- Framer Motion
- Vercel Analytics

## Run locally

You will need Node.js 20 or newer, npm, and access to a compatible Supabase project.

```bash
git clone https://github.com/sands21/loopin.git
cd loopin
npm ci
```

Create `.env.local` in the project root:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Then start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Supabase requirements

The application currently expects:

- `profiles`, `threads`, `posts`, `votes`, and `thread_follows` tables;
- a public `uploads` Storage bucket where signed-in members can add files under `images/`; run
  `supabase/migrations/202612270003_private_upload_list.sql` so nobody can list everyone's files;
- RLS policies for public reading and authenticated mutations;
- the safe public projections and transactional creation, voting, and claiming functions installed
  by `supabase/migrations/202607270001_conversation_identities.sql`;
- the people and latest-reply fields the Community home draws its loops from, installed by
  `supabase/migrations/202612270001_community_participants.sql` (safe to run more than once; until
  it is applied each loop shows only the person who opened the conversation);
- search, Activity since the last visit, and public profiles, installed by
  `supabase/migrations/202612270002_search_activity_profiles.sql` (safe to run more than once; until
  it is applied those pages say the connection was lost);
- profile creation and counter-maintenance triggers used by the existing application.

Before applying the migration to an existing project, run the read-only audit at
`supabase/preflight/202607270001_conversation_identities.sql`. The migration deliberately stops
when it finds mixed public/anonymous history, malformed votes, self-votes, negative votes,
duplicates, or missing profiles instead of silently changing identity.

The complete base Supabase schema, earlier policies, triggers, and seed data are **not yet versioned
in this repository**, so a fresh Supabase project still cannot be bootstrapped from the codebase
alone. The committed identity migration targets an existing compatible Loopin backend.

Google, GitHub, email confirmation, and password reset links all return through one address. Enable
the providers in Supabase and add these allowed redirect URLs. The ending lets a link carry the page
someone was on:

```text
http://localhost:3000/auth/callback**
https://your-production-domain.com/auth/callback**
```

Emailed links work once, and only in the browser that asked for them.

Also add the matching site URLs to the provider's own OAuth application settings.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Turbopack development server |
| `npm run lint` | Run ESLint |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run verify:public-api` | Probe the configured anonymous API for identity leaks and migration status |

## Current status

The redesigned public community, conversation-level identity lifecycle, composer, search,
authentication, profile, positive upvoting, following, uploads, and light moderation flows are
implemented. The project still has a few important limitations:

- automated tests cover only small helpers, not the application's pages;
- updates are fetch-and-refresh rather than realtime subscriptions;
- Activity covers replies in your conversations since your last visit, not moderation actions, and
  sends no email or push notifications;
- pictures are redrawn before upload to remove hidden details such as location, but GIFs are not;
- names are checked for duplicates in the app, not by a database rule;
- replies support one nested level;
- the complete base backend remains unreproducible until its earlier Supabase schema and policies
  are committed.

Before deploying publicly, run `npm run lint` and `npm run build`, then smoke-test registration,
email confirmation, password reset, both OAuth providers, public/anonymous conversation entry, first external
upvote unlocking, vote removal preserving the unlock, claiming all contributions, replies,
uploads, following, profile updates, and moderator actions against the production Supabase
project.

## Deployment

The frontend is set up for Vercel:

1. Import the repository into Vercel.
2. Add the three environment variables shown above, using the production domain for
   `NEXT_PUBLIC_SITE_URL`.
3. Add the production callback URL to Supabase Auth and to the Google/GitHub OAuth applications.
4. Run the preflight audit, then apply the committed migrations to the production Supabase project
   in filename order.
5. Verify RLS and confirm the public projections expose no account IDs or private profile fields.
6. Deploy, then repeat the authenticated smoke tests on the production URL.

## Fonts and license

The repository currently contains Grilli Type trial font files. Those files remain subject to
Grilli Type's own terms and are not automatically covered by any license later chosen for Loopin.

Loopin does not currently include a project license. Until one is added, the source is publicly
visible but no open-source reuse rights are granted.
