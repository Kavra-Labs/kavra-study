# Hosting a remote MCP server with Google sign-in: Cloudflare vs Supabase

Research date: 2026-12-10. Read-only research: no accounts or projects were created. Every claim has a source in brackets. The full list of links is at the end. Where an official page does not say something, the report says "unconfirmed". Numbers I worked out myself are labelled "my estimate".

## 0. Two things that changed since the brief was written

1. **The current MCP spec is 2026-07-28, not 2025-11-25.** It says authorization servers and clients SHOULD support Client ID Metadata Documents (CIMD). Dynamic Client Registration (DCR) is now a MAY, and the spec calls it "deprecated and retained for backwards compatibility". Protected resource metadata (RFC 9728) is still a MUST. [S1]
2. **Claude and ChatGPT both prefer CIMD and fall back to DCR.**
   - Claude uses CIMD only when the authorization server metadata advertises both `client_id_metadata_document_supported: true` and `none` in `token_endpoint_auth_methods_supported`. Otherwise it falls back to DCR. With DCR, Claude "register[s] a new client on every fresh connection". [S2]
   - Claude's callback URL is `https://claude.ai/api/mcp/auth_callback`. Claude Code needs loopback redirects on any port. [S2]
   - Claude waits at most 10 s for discovery, registration and token endpoints, and 30 s for refresh requests. [S2]
   - Free-plan Claude users can add one custom connector. [S3]
   - ChatGPT "prioritizes CIMD when it is available" and supports DCR. It requires S256 PKCE to be advertised. [S4]

So whatever we choose must support CIMD, with DCR as a fallback.

---

## A. Cloudflare: Workers, D1, KV, Durable Objects and `workers-oauth-provider`

### Free-plan limits

| Item | Free plan | Source |
|---|---|---|
| Worker requests | 100,000 per day, resets 00:00 UTC. Error 1027 when exceeded | [S5] |
| Worker CPU time | **10 ms per HTTP request** | [S5] |
| Worker memory | 128 MB | [S5] |
| Subrequests | 50 per invocation | [S5] |
| D1 | 5 M rows read/day, 100 k rows written/day, 5 GB total, 10 databases. Over the limit, queries return errors until 00:00 UTC | [S6] |
| **KV** | 100 k reads/day, **1,000 writes/day**, 1,000 deletes/day, 1 GB | [S7] |
| Durable Objects | Available on Free, **SQLite backend only**. 100 k requests/day, 13,000 GB-s/day, 5 M rows read/day, 100 k rows written/day, 5 GB | [S8] |
| Hyperdrive | Included on Free, 100,000 queries/day | [S9] |
| Workers Paid | $5/month minimum. Includes 10 M requests and 30 M CPU-ms per month. KV goes to 1 M writes/month | [S10] |

### EU data location

- **D1** supports `jurisdiction: "eu"`. Such databases "only run and store data within" the region, and read replicas stay inside it too. The jurisdiction can only be set when the database is created. The guarantee covers where the database runs and stores data. Workers can still reach it from anywhere. [S11]
- **Durable Objects** support an `eu` jurisdiction: `env.NS.jurisdiction("eu").idFromName(...)`. [S12]
- **KV:** the data-location page does not mention a KV jurisdiction. EU residency for KV is unconfirmed. This matters because `workers-oauth-provider` keeps grants in KV, including `userId`, which is stored in the clear, and encrypted props. [S11][S13]
- Whether jurisdictions work on the Free plan: the pages do not say it is paid-only. Unconfirmed either way.

### `workers-oauth-provider` (github.com/cloudflare/workers-oauth-provider)

- **Standards:** supports DCR (RFC 7591), CIMD (`clientIdMetadataDocumentEnabled: true`, which needs the `global_fetch_strictly_public` compatibility flag), RFC 9728 protected resource metadata and PKCE. [S13][S14]
- **CIMD hardening:** recent releases fixed problems seen with real clients. CIMD documents are now fetched without following redirects (1.4.1). Grants from the same CIMD client on different devices no longer revoke each other (1.4.0). A last good copy of a client's document is cached, so users stay signed in when `chatgpt.com/oauth/client.json` returns 404, which happened on 22 Oct 2026 (1.3.0). [S15]
- **Google upstream:** you write the `/authorize` page yourself. The library provides `beginConsent`, `approveConsent`, `beginUpstream` and `finishUpstream`. These cover what the MCP spec requires against the "confused deputy" problem: per-client consent, a page that cannot be framed, and a `state` bound to the user's browser. Your code then exchanges Google's code and calls `completeAuthorization()`. [S16]
- **Official Google example:** `cloudflare/ai/demos/remote-mcp-google-oauth`. The worker is the OAuth server for MCP clients and an OAuth client of Google. The README warns that it is a demo, and that you "must implement all preventive and defense-in-depth security measures before deploying to production". A GitHub variant (`remote-mcp-github-oauth`) also exists. [S17][S18]
- **Storage:** all OAuth state lives in one KV namespace, `OAUTH_KV`. Tokens, codes and secrets are stored only as hashes, and props are encrypted. [S13][S19]
- **Token defaults:**
  - Access token: 1 hour (`accessTokenTTL` 3,600 s). [S20]
  - Refresh token: 30 days from the code exchange. With `refreshTokenIdleTTL` the lifetime slides instead. Refresh tokens rotate on every use, and every refresh rewrites the grant in KV. [S14][S19]
  - DCR clients expire after 90 days of non-use. [S14]
- **Maturity:**
  - Latest version is 1.4.2, published 2026-12-09. There were six releases between 22 Oct and 9 Dec 2026. [S21]
  - 1.4.2 is a hardening release for consent and upstream cookies. Upgrading from 1.4.1 or earlier needs an atomic cutover, and in-flight sign-ins must restart. [S15]
  - The authors say the library was "largely written with the help of Claude" and that every line was reviewed by Cloudflare security engineers. [S22]
- **Security advisories:** two, both from 1 May 2025, both rated medium by the repo, both in 0.0.x versions and both fixed. NVD lists the PKCE issue at 9.8, so severity sources disagree. Two more IDs (GHSA-vh4h…, GHSA-7cp4…) were withdrawn as duplicates. [S23][S24]
  - GHSA-4pc9-x2fx-p7vj / CVE-2025-4143: redirect_uri was not validated.
  - GHSA-qgp8-v765-qxx9 / CVE-2025-4144: PKCE downgrade.
- **Cloudflare's own MCP docs:**
  - The current guide uses `createMcpHandler`, which is stateless and needs no Durable Object, over Streamable HTTP.
  - It describes `McpAgent` as the older API and points to a migration guide.
  - The auth pattern is now `OAuthAuthorizationServer` plus `OAuthResourceServer`, linked by a Service Binding. A single Worker can also do both jobs (`examples/split-workers` shows the split version). [S25][S26]
  - SSE is not mentioned on that page. Unconfirmed.

### Risks specific to Cloudflare

1. **The 1,000 KV writes per day is the real ceiling on the Free plan.** Every sign-in writes several keys: consent transaction, upstream transaction, code, grant and token. Every hourly refresh writes again. My estimate: a student who studies for 2–3 hours writes roughly 5–10 keys a day. That means the free KV quota runs out at around 100–200 daily active users. After that, sign-ins and refreshes fail until 00:00 UTC. [S7][S19][S20] Workers Paid ($5/month, 1 M KV writes/month) removes this limit. [S10]
2. **10 ms CPU per request on the Free plan.** OAuth token work is mostly hashing and AES, which normally fits. Whether a full code exchange fits reliably in 10 ms is unconfirmed. Test it before launch. [S5]

---

## B. Supabase (Free plan)

### Free-plan limits

| Item | Free plan | Source |
|---|---|---|
| Database | 500 MB per project, shared CPU, 500 MB RAM | [S27] |
| Egress | 5 GB, plus 5 GB cached | [S27] |
| Auth MAU | 50,000 (third-party MAU: 50,000) | [S27] |
| Edge Function invocations | 500,000 | [S27] |
| Active projects | 2 | [S27] |
| OAuth 2.1 Server | Listed as included | [S27] |
| Edge Functions | 150 s wall clock (400 s on Pro), 2 s CPU, 256 MB, 150 s idle timeout, 100 functions | [S28] |
| Direct Postgres | IPv6 only on Free. The Supavisor pooler is IPv4 (port 6543 in transaction mode) | [S29] |

### Pausing on the Free plan

- A free project is paused when it shows "low activity over a 7-day period". "A few user requests to the database each day" is usually enough to stay active. [S30]
- One warning email goes out about a week before the pause, and another once it is paused. [S30]
- **Restoring is manual:** someone has to open the dashboard and click "Resume project". The docs say a project can be restored up to 1 year after the pause. A 2024 changelog says 90 days, so the current docs win. [S30][S31]
- **What a paused project does to a live service:** the docs do not say what API calls or Edge Functions return while paused (unconfirmed). In practice the database is stopped, so the MCP server would fail until someone resumes it by hand.
- Once we have real daily users this will not trigger. The risk is the quiet weeks before launch and during university holidays.

### Supabase OAuth 2.1 Server

- **Status: BETA.** The docs say "OAuth 2.1 server is in beta and available on all Supabase plans". The public beta was announced on 26 Nov 2025. [S32][S33]
- **DCR:** supported, but optional. You turn it on in the dashboard. The docs warn that it "allows any MCP client to register with your project". [S34]
- **CIMD:** not documented anywhere in the OAuth server docs. There is an open community question asking for it, with no official answer. Treat CIMD support as **not available (unconfirmed)**. Claude would therefore use DCR and create a new client on every connection. [S2][S35]
- **MCP guide:** yes. "MCP Authentication" uses `@supabase/server`. `withOAuthProtectedResource()` serves RFC 9728 metadata and the 401 challenge, and `withSupabase({ auth: 'user' })` verifies tokens against the project JWKS. [S34][S36]
- **Consent page:** you host it yourself at an "Authorization Path" on your Site URL. It uses `getAuthorizationDetails`, `approveAuthorization` and `denyAuthorization`. [S32]
- **Google sign-in:** works. Users can sign in with any enabled method, social providers included. [S37]
- **Token signing:** tokens are JWTs. The default is HS256. Asymmetric keys (RS256/ES256) are needed for JWKS verification and for the `openid` scope, and the MCP helper rejects HS256 tokens. [S32][S36]
- **Price:** no separate charge. Signed-in users count as MAU. [S37]

### MCP server on Supabase Edge Functions

- There is an official guide, "Deploy MCP servers". It uses the official MCP TS SDK (`createMcpHandler`) over Streamable HTTP and builds a fresh server per request. It names mcp-lite as an alternative. [S36]
- Limits stated in the guide: functions are stateless, so MCP sampling is not supported. A custom domain needs `MCP_AUTH_ISSUER` set. [S36]
- Region: functions run nearest to the user by default. You can pin a region with the `x-region` header or the `forceFunctionRegion` parameter, but MCP clients will not send these. Pinning would need a proxy or a custom domain. [S38]

### Regions

EU regions: Ireland `eu-west-1`, Paris `eu-west-3`, Frankfurt `eu-central-1` and Stockholm `eu-north-1`. London `eu-west-2` and Zurich `eu-central-2` are outside the EU. [S39] Whether every region can be chosen on the Free plan is unconfirmed.

---

## C. Combinations

**C1. Cloudflare Worker (MCP + OAuth) with Supabase Postgres as the database.**
- Hyperdrive is free (100 k queries/day) and Cloudflare has an official Supabase guide. Workers can also use `supabase-js` over HTTP. [S9][S40]
- Downsides: the 7-day pause risk comes back, and every tool call takes an extra network hop.
- Our data is a few KB a day per user, and D1 already gives us 5 GB with an EU jurisdiction. Postgres buys us little here.

**C2. Supabase Auth as the OAuth server, Cloudflare Worker as the MCP resource server.**
- Possible. The Worker serves RFC 9728 metadata pointing at Supabase and verifies Supabase JWTs against the JWKS. [S34][S32]
- Downsides: Supabase's OAuth server is still beta and CIMD is undocumented, so it falls behind the 2026-07-28 spec. [S1][S35]
- Claude only reads the first entry in `authorization_servers`, and the issuer stays on the Supabase project domain. [S2][S36]

---

## Google sign-in notes

- **Verification:** "If your app utilizes only non-sensitive scopes, it is not mandatory for your app to complete the app verification process." [S41] `openid email profile` are basic scopes.
- **Brand verification:** this lighter check is required if the app is External, Published, and shows a logo or app name on the consent screen. [S42]
  - The automated check usually takes a few minutes. A manual review takes 2–3 business days.
  - A passing result is valid for 7 days. If you do not publish in that window, you must verify again.
  - What it needs: a homepage on a domain you own, a privacy policy on the same domain, the domain proven in Search Console, and contact details. [S43]
- **Cost:** Google's pages mention no fee. A zero cost is unconfirmed as an explicit statement.
- **User caps:**
  - The 100-user lifetime cap applies only to apps that show the "unverified app" screen, which comes from unapproved sensitive or restricted scopes. A basic-scope app should not hit it (implied, not stated outright). [S44]
  - "Testing" mode is limited to 100 test users. For anything but basic scopes, their authorizations expire after 7 days. So publish to "In production" before launch. [S44]

---

## Recommendation

**Go with Option A, all on Cloudflare:**
- one Worker running `workers-oauth-provider` with Google as the upstream sign-in, plus `createMcpHandler`
- D1 created with `jurisdiction: "eu"` for the course map, answer log and profile
- KV for OAuth state.

Why:
1. **Spec fit.** It is the only option here that supports CIMD, which the current spec, Claude and ChatGPT all prefer, as well as DCR. It is actively fixing real-world problems with Claude, ChatGPT, Cursor and VS Code clients. [S1][S2][S4][S15]
2. **No pausing.** Cloudflare's free plan has no inactivity pause. Supabase Free pauses after 7 quiet days and needs a manual click to come back. [S30]
3. **EU data.** D1's EU jurisdiction keeps study data in the EU and is fixed at creation. [S11]
4. **Maturity.** The auth library is at 1.x, released often, and its only advisories were fixed in 2025. Supabase's OAuth server is still beta. [S21][S23][S32]

Conditions and caveats:
- **Plan for Workers Paid ($5/month) from launch,** or at least once daily users pass roughly 100. The free 1,000 KV writes a day are spent by token refreshes. This is my estimate. [S7][S10]
- KV has no documented EU jurisdiction. OAuth grants, which include the Google user ID, may be stored outside the EU. Keep props small, or put only an opaque internal user ID in them. Say this in the privacy policy. [S11][S13]
- Treat the Google demo as a starting point only. Read the "Securing MCP Servers" guide and use the library's consent helpers. [S17][S16]
- Measure CPU per request on the Free plan's 10 ms limit before launch. [S5]
- Fall back to Supabase only if we need Postgres features or an admin dashboard. In that case use it as the database only (C1), on a paid plan or with steady traffic so it never pauses.

---

## Sources

- [S1] MCP Authorization spec (latest = 2026-07-28): https://modelcontextprotocol.io/specification/latest/basic/authorization
- [S2] Claude, Authentication for connectors: https://claude.com/docs/connectors/building/authentication
- [S3] Claude, Add a connector that isn't in the directory: https://claude.com/docs/connectors/custom/add-unlisted
- [S4] OpenAI Apps SDK, Authentication: https://developers.openai.com/apps-sdk/build/auth
- [S5] Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- [S6] Cloudflare D1 pricing and limits: https://developers.cloudflare.com/d1/platform/pricing/
- [S7] Cloudflare Workers KV pricing: https://developers.cloudflare.com/kv/platform/pricing/
- [S8] Cloudflare Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/
- [S9] Cloudflare Hyperdrive pricing: https://developers.cloudflare.com/hyperdrive/platform/pricing/
- [S10] Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- [S11] Cloudflare D1 data location: https://developers.cloudflare.com/d1/configuration/data-location/
- [S12] Cloudflare Durable Objects data location: https://developers.cloudflare.com/durable-objects/reference/data-location/
- [S13] workers-oauth-provider README: https://github.com/cloudflare/workers-oauth-provider
- [S14] workers-oauth-provider, authorization server reference: https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/authorization-server.md
- [S15] workers-oauth-provider CHANGELOG: https://github.com/cloudflare/workers-oauth-provider/blob/main/CHANGELOG.md
- [S16] workers-oauth-provider, signing in through another provider: https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/upstream-sign-in.md
- [S17] Cloudflare demo, remote-mcp-google-oauth: https://github.com/cloudflare/ai/tree/main/demos/remote-mcp-google-oauth
- [S18] Cloudflare demo, remote-mcp-github-oauth: https://github.com/cloudflare/ai/tree/main/demos/remote-mcp-github-oauth
- [S19] workers-oauth-provider storage schema: https://github.com/cloudflare/workers-oauth-provider/blob/main/storage-schema.md
- [S20] workers-oauth-provider advanced configuration (token TTLs): https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/advanced-configuration.md
- [S21] npm registry, @cloudflare/workers-oauth-provider (versions and dates): https://registry.npmjs.org/@cloudflare/workers-oauth-provider
- [S22] workers-oauth-provider HISTORY: https://github.com/cloudflare/workers-oauth-provider/blob/main/HISTORY.md
- [S23] GitHub security advisories for the repo: https://github.com/cloudflare/workers-oauth-provider/security/advisories
- [S24] GitLab advisory DB (withdrawn duplicates, CVEs): https://advisories.gitlab.com/pkg/npm/@cloudflare/workers-oauth-provider/ and https://osv.dev/vulnerability/CVE-2025-4144
- [S25] Cloudflare, Build a remote MCP server: https://developers.cloudflare.com/agents/guides/remote-mcp-server/
- [S26] Cloudflare, MCP authorization: https://developers.cloudflare.com/agents/model-context-protocol/authorization/ and https://github.com/cloudflare/workers-oauth-provider/tree/main/examples/split-workers
- [S27] Supabase pricing: https://supabase.com/pricing
- [S28] Supabase Edge Function limits: https://supabase.com/docs/guides/functions/limits
- [S29] Supabase, Connecting to Postgres: https://supabase.com/docs/guides/database/connecting-to-postgres
- [S30] Supabase, Project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- [S31] Supabase changelog (older 90-day window): https://supabase.com/changelog/27497-paused-free-plan-projects-are-restorable-for-90-days
- [S32] Supabase, Getting started with OAuth 2.1 Server: https://supabase.com/docs/guides/auth/oauth-server/getting-started
- [S33] Supabase, OAuth 2.1 server announcement: https://supabase.com/blog/oauth2-provider and https://supabase.com/changelog/38022-oauth-2-1-server-capabilities-for-supabase-auth
- [S34] Supabase, MCP Authentication: https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication
- [S35] Community question on CIMD support (no official answer): https://www.answeroverflow.com/m/1457226093818806343
- [S36] Supabase, Deploy MCP servers on Edge Functions: https://supabase.com/docs/guides/getting-started/byo-mcp
- [S37] Supabase, OAuth 2.1 Server overview: https://supabase.com/docs/guides/auth/oauth-server
- [S38] Supabase, Edge Functions regional invocation: https://supabase.com/docs/guides/functions/regional-invocation
- [S39] Supabase, regions: https://supabase.com/docs/guides/platform/regions
- [S40] Cloudflare Hyperdrive, Supabase guide: https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/supabase/
- [S41] Google Cloud Help, OAuth app verification: https://support.google.com/cloud/answer/13463073
- [S42] Google, Brand verification: https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification
- [S43] Google Cloud Help, verification requirements: https://support.google.com/cloud/answer/13464321
- [S44] Google Cloud Help, Manage app audience (Testing vs production, caps): https://support.google.com/cloud/answer/15549945 and https://support.google.com/cloud/answer/7454865
