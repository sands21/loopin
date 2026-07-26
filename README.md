# Loopin

**Have you been Loopin'?**

Loopin is a public-read community forum for open-ended conversations. Anyone can browse the
community, read threads, and search without an account; signing in is only required when someone
wants to participate.

The project takes its name from “looping” with the final **g** removed. Its open-loop mark carries
the same idea: a conversation is intentionally left open for another person to enter.

## What you can do

- Browse conversations through Active, Latest, Unanswered, Following, and six category lenses.
- Read public conversation pages without signing in.
- Start Markdown conversations with an optional image and a locally saved draft.
- Reply one level deep, upvote contributions, and follow conversations.
- Post each conversation or reply under a public profile or a conversation-specific anonymous
  identity such as `Anonymous 01`.
- Search public conversations by title, context, or category.
- Sign in with email and password, Google, or GitHub.
- Edit a public profile and upload an avatar.
- Pin or lock conversations when signed in with a moderator account.

Loopin deliberately does not invent trending modules, activity metrics, or fake community content
to make a small forum look busy. When the community is quiet, the interface says so.

## Anonymity, honestly

Anonymous posting hides a member's public profile from other readers and gives them a stable
numbered identity within that conversation. It is **pseudonymous**, not untraceable: the underlying
account association is retained so moderation and infrastructure-level safety work remain possible.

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
- a public `uploads` Storage bucket with suitable upload policies;
- RLS policies for public reading and authenticated mutations;
- `get_public_community()` and `get_public_conversation(uuid)` database functions that return safe
  public projections without exposing email addresses or contribution owner IDs;
- profile creation and counter-maintenance triggers used by the existing application.

The complete Supabase schema, policies, functions, and seed data are **not yet versioned in this
repository**, so a fresh Supabase project cannot currently be bootstrapped from the codebase alone.
For now, local development requires a project already configured with the expected backend.

For Google or GitHub authentication, enable the provider in Supabase and add these allowed redirect
URLs:

```text
http://localhost:3000/auth/callback
https://your-production-domain.com/auth/callback
```

Also add the matching site URLs to the provider's own OAuth application settings.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Turbopack development server |
| `npm run lint` | Run ESLint |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |

## Current status

The redesigned public community, conversation, composer, search, authentication, profile, voting,
following, uploads, and light moderation flows are implemented. The project still has a few
important limitations:

- there is no automated test suite;
- updates are fetch-and-refresh rather than realtime subscriptions;
- Activity is currently a simple list of the signed-in member's conversations, not a notification
  inbox;
- Search currently covers conversations, not replies or people;
- replies support one nested level;
- the backend is not reproducible until its Supabase schema and policies are committed.

Before deploying publicly, run `npm run lint` and `npm run build`, then smoke-test registration,
email confirmation, both OAuth providers, posting, anonymous identities, replies, uploads,
voting/following, profile updates, and moderator actions against the production Supabase project.

## Deployment

The frontend is set up for Vercel:

1. Import the repository into Vercel.
2. Add the three environment variables shown above, using the production domain for
   `NEXT_PUBLIC_SITE_URL`.
3. Add the production callback URL to Supabase Auth and to the Google/GitHub OAuth applications.
4. Verify the production Supabase RLS and public projections before inviting users.
5. Deploy, then repeat the authenticated smoke tests on the production URL.

## Fonts and license

The repository currently contains Grilli Type trial font files. Those files remain subject to
Grilli Type's own terms and are not automatically covered by any license later chosen for Loopin.

Loopin does not currently include a project license. Until one is added, the source is publicly
visible but no open-source reuse rights are granted.
