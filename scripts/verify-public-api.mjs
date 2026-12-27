import fs from "node:fs";
import path from "node:path";

function loadLocalEnv() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed
      .slice(separator + 1)
      .trim()
      .replace(/^(['"])(.*)\1$/, "$2");
    if (!process.env[key]) process.env[key] = value;
  }
}

loadLocalEnv();

const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!baseUrl || !anonKey) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required.",
  );
}

const headers = {
  apikey: anonKey,
  Authorization: `Bearer ${anonKey}`,
  "Content-Type": "application/json",
};

async function request(pathname, body) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { response, data };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const blockedColumns = [
  ["/rest/v1/profiles?select=email&limit=1", "profiles.email"],
  ["/rest/v1/threads?select=user_id&limit=1", "threads.user_id"],
  ["/rest/v1/posts?select=user_id&limit=1", "posts.user_id"],
];

for (const [pathname, label] of blockedColumns) {
  const { response } = await request(pathname);
  assert(!response.ok, `${label} is still selectable with the anonymous key.`);
}

const communityResult = await request(
  "/rest/v1/rpc/get_public_community",
  {},
);
assert(
  communityResult.response.ok,
  `get_public_community failed: ${JSON.stringify(communityResult.data)}`,
);

const communityText = JSON.stringify(communityResult.data);
assert(
  !/"(user_id|userId|email|claimUnlockedAt)"/.test(communityText),
  "The public Community payload contains a private field.",
);

const threads = communityResult.data?.threads;
assert(Array.isArray(threads), "The public Community payload has no threads array.");

if (threads.length) {
  assert(
    ["public", "anonymous", "claimed"].includes(threads[0]?.author?.kind),
    "The Community payload does not use the conversation identity contract.",
  );
  assert(
    threads.every((thread) => Array.isArray(thread.participants)),
    "The Community payload has no participants; apply 202612270001_community_participants.sql.",
  );
  const conversationResult = await request(
    "/rest/v1/rpc/get_public_conversation",
    { p_thread_id: threads[0].id },
  );
  assert(
    conversationResult.response.ok,
    `get_public_conversation failed: ${JSON.stringify(conversationResult.data)}`,
  );
  assert(
    !/"(user_id|userId|email|claimUnlockedAt)"/.test(
      JSON.stringify(conversationResult.data),
    ),
    "The public Conversation payload contains a private field.",
  );
  assert(
    conversationResult.data?.viewer?.identity?.state === "not_joined",
    "The signed-out Conversation payload has no safe viewer identity state.",
  );
}

const privateActivityResult = await request(
  "/rest/v1/rpc/get_my_claimable_identities",
  {},
);
assert(
  privateActivityResult.response.status !== 404,
  "get_my_claimable_identities is missing; apply the identity migration.",
);
assert(
  !privateActivityResult.response.ok,
  "Anonymous callers can execute the private claimable-identities function.",
);

const privateActivityPageResult = await request(
  "/rest/v1/rpc/get_my_activity",
  {},
);
assert(
  privateActivityPageResult.response.status !== 404,
  "get_my_activity is missing; apply the identity migration.",
);
assert(
  !privateActivityPageResult.response.ok,
  "Anonymous callers can execute the private Activity function.",
);

const migration = "202612270002_search_activity_profiles.sql";
const searchResult = await request("/rest/v1/rpc/search_public", {
  p_query: "e",
});
assert(
  searchResult.response.status !== 404,
  `search_public is missing; apply ${migration}.`,
);
assert(
  searchResult.response.ok && Array.isArray(searchResult.data?.people),
  `search_public failed: ${JSON.stringify(searchResult.data)}`,
);

const profileResult = await request("/rest/v1/rpc/get_public_profile", {
  p_name: searchResult.data.people[0]?.name ?? "nobody",
});
assert(
  profileResult.response.ok,
  `get_public_profile failed: ${JSON.stringify(profileResult.data)}`,
);
assert(
  !/"(user_id|userId|email|claimUnlockedAt)"/.test(
    JSON.stringify([searchResult.data, profileResult.data]),
  ),
  "Public search or profiles contain a private field.",
);

assert(
  !/\/object\/public\/uploads\/[^"]*[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\//i.test(
    JSON.stringify([communityResult.data, searchResult.data, profileResult.data]),
  ),
  "A public image address contains an account ID.",
);

const fileListResult = await request("/storage/v1/object/list/uploads", {
  prefix: "",
  limit: 1,
});
assert(
  !Array.isArray(fileListResult.data) || fileListResult.data.length === 0,
  "Anyone can list every uploaded file.",
);

const markSeenResult = await request("/rest/v1/rpc/mark_activity_seen", {
  p_read_at: new Date().toISOString(),
});
assert(
  markSeenResult.response.status !== 404,
  `mark_activity_seen is missing; apply ${migration}.`,
);
assert(
  !markSeenResult.response.ok,
  "Anonymous callers can execute the private mark_activity_seen function.",
);

console.log(
  `Public API verification passed (${threads.length} ${
    threads.length === 1 ? "conversation" : "conversations"
  } checked).`,
);
