# StudyMate AI — ChatGPT app

Status: the ChatGPT app scaffold is on `feature/chatgpt-mcp-app`; the Supabase MCP function is deployed (version 4). The branch is still a draft PR and the app is not published.

## What is implemented in this branch

- A read-only MCP server at `supabase/functions/mcp/index.ts`.
- Supabase OAuth protected-resource middleware and user-scoped Supabase client middleware.
- Read-only tools: `get_profile`, `get_studymate_overview`, `list_courses`, `list_assessments`, `list_exams`, `search_lecture_materials`, and `get_master_notes`.
- A React single-page consent screen at `/oauth/consent`, using the existing StudyMate Supabase session.
- A compact responsive dashboard widget resource (`ui://studymate/dashboard.html`) attached to the overview tool. It shows course, assessment and Master Notes counts, upcoming deadlines, courses, exams and Master Notes.
- No service-role key, shared student credentials, Moodle token, or user_id tool argument.
- OAuth RLS boundary applied to the Supabase project: OAuth tokens can read only profiles, courses, assignments, course materials and Master Notes; they cannot write rows, access Moodle connection records, internal note updates, study tasks, tutorials, sync events or private Storage objects. Normal StudyMate browser sessions retain their owner-scoped write access.
- A Custom Access Token Hook function has been created and tested. When enabled in Supabase Auth, it sets the exact MCP resource URL as the audience for OAuth-client tokens while leaving normal StudyMate login tokens unchanged.
- The MCP request handler explicitly checks the verified token issuer, exact resource audience and presence of a Supabase OAuth `client_id` before any tool runs.
- No write tools.

The MCP server queries the current user's rows through the authenticated Supabase client and existing RLS. The lecture-material search repeats StudyMate's positive-only Master Notes source rule: lecturer lecture notes and lecture presentations/slides are eligible; assignments, coursework, assessments, exams, tests, past papers and general readings are excluded.

## Authentication design

Supabase Auth has an OAuth 2.1 authorization-server feature. It can reuse existing StudyMate accounts and issue user-scoped tokens. The MCP function uses the official Supabase middleware pattern:

1. `withOAuthProtectedResource()` publishes MCP protected-resource metadata.
2. `withSupabase({ auth: 'user' })` verifies the user token and provides an RLS-scoped client.
3. The MCP tools query the database only through that scoped client.
4. The handler additionally verifies the signed JWT issuer and exact MCP audience with `getClaims()` before creating the MCP tool server.

OAuth 2.1 is currently a Supabase public beta. It must be enabled in the Supabase dashboard. The existing frontend must host the consent route at the configured Authorization Path, normally `/oauth/consent`. Dynamic client registration must be enabled only after its registration behavior and access controls are reviewed.

### Required Supabase dashboard setup

The SQL function `public.studymate_oauth_access_token_hook(jsonb)` is installed but is not enabled automatically. In Supabase Dashboard:

1. Authentication → OAuth Server: enable the OAuth 2.1 server and dynamic client registration.
2. Set Authorization Path to `/oauth/consent` and confirm the Auth Site URL is the deployed StudyMate frontend origin.
3. Authentication → Hooks: enable **Custom Access Token Hook** and select `public.studymate_oauth_access_token_hook`.
4. Authentication → JWT Signing Keys: confirm the active signing algorithm is ES256 or RS256. Do not switch keys without reviewing the existing project's key-rotation impact.
5. Add the exact ChatGPT redirect URI shown in the ChatGPT MCP connection setup to the Auth redirect URL allowlist.

Do not create a separate Auth0 account. This design reuses StudyMate Supabase Auth.

### Important ChatGPT compatibility gate

OpenAI's current MCP OAuth contract requires the resource identifier to be echoed through authorization and token issuance, normally as the access token audience. Supabase OAuth tokens default to `aud: authenticated`; Supabase documents a Custom Access Token Hook for setting an MCP-specific audience based on OAuth client identity.

Before enabling the public app, verify all of the following against the actual StudyMate project and a test ChatGPT connection:

- Project JWT signing algorithm is asymmetric (ES256 or RS256), as required by the Supabase MCP middleware.
- Supabase OAuth discovery advertises the supported token endpoint authentication methods and PKCE S256.
- The ChatGPT OAuth client can register or use a supported predefined client.
- The authorization server handles ChatGPT's `resource` parameter and the issued access token has the exact MCP audience.
- The MCP endpoint validates issuer, signature, expiry and audience on every request.
- Consent page shows the requesting client and requested scopes.
- At least two test accounts cannot read each other's data.

The hook function has been installed and its output tested, but leave it disabled until the OAuth discovery and client-registration metadata have been checked. Do not change the JWT signing algorithm without reviewing the project's existing signing-key setup and rotation impact.

## Deploy sequence

1. Merge the reviewed draft PR only when ready to publish the frontend changes, then deploy the frontend to Cloudflare Pages. The `/oauth/consent` redirect is included.
2. Confirm the active Supabase JWT signing algorithm is ES256 or RS256.
3. Enable Supabase OAuth 2.1 and dynamic client registration; set Authorization Path to `/oauth/consent` and confirm the Auth Site URL.
4. Check OAuth discovery and registration metadata. Then enable `public.studymate_oauth_access_token_hook` in Authentication → Hooks.
5. Add the exact ChatGPT redirect URI to Supabase's redirect URL allowlist.
6. Test OAuth discovery and the full authorization-code + PKCE flow, including exact resource/audience validation.
7. Test all seven tools with two real student accounts, including wrong-audience and expired-token rejection.
8. Replace the support-email placeholders in the policy pages, review the policies, then configure ChatGPT's public app metadata and submit for review.

Deployed function endpoint:

`https://jjauutcqysriuqgjtdjt.supabase.co/functions/v1/mcp`

Supabase reports the function as ACTIVE, version 4, with gateway JWT verification disabled so the MCP OAuth middleware can serve protected-resource discovery and enforce user authentication. The endpoint has not yet completed an end-to-end OAuth/ChatGPT connection test. The token-audience hook is installed but still needs to be enabled in the Supabase dashboard. Do not add it to ChatGPT until the release gates above pass.

## RLS change applied

The SQL script at `chatgpt-app/oauth-read-only-policies.sql` was applied to the Supabase project and the resulting policies were re-read and checked. The test used simulated Supabase JWT claims; it is not a substitute for a live ChatGPT OAuth handshake or a two-real-account isolation test.

## Public listing materials

Static policy drafts are included at `/privacy.html` and `/terms.html` for the Cloudflare Pages site. Both currently contain a support-email placeholder and are not ready to publish or submit. Replace the placeholder with a monitored contact address and have the operator review both policies before using these URLs in the ChatGPT app listing. Cloudflare Pages also receives `public/_redirects` so `/oauth/consent` resolves to the React app.

## Known project security item

Supabase's security advisor currently reports leaked-password protection is disabled. Enable it in Supabase Auth before public launch. This is separate from MCP OAuth.

## Official references

- OpenAI MCP authentication: https://developers.openai.com/plugins/build/auth
- Supabase deploy MCP servers: https://supabase.com/docs/guides/ai-tools/byo-mcp
- Supabase OAuth MCP authentication: https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication
- Supabase OAuth token security and RLS: https://supabase.com/docs/guides/auth/oauth-server/token-security
- Supabase OAuth setup: https://supabase.com/docs/guides/auth/oauth-server/getting-started
