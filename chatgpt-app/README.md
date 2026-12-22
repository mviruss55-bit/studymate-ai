# StudyMate AI — ChatGPT app implementation

Status: design and integration preparation. This is not a deployed MCP server and is not yet submitted to the ChatGPT app directory.

## Product goal

A read-only ChatGPT companion for a student's existing StudyMate AI account. It must use the same student-owned records and must never create a shared or public view of student data.

## Initial tool surface

All tools require an authenticated, linked StudyMate account. Do not expose anonymous student-data tools.

| Tool | Purpose | Data source |
| --- | --- | --- |
| `get_studymate_overview` | Counts courses, upcoming assessments and available Master Notes | courses, assignments, master_notes |
| `list_courses` | Lists the current student's courses | courses |
| `list_assessments` | Lists written reports, presentations, coursework, essays, tests and exams; optional course filter | assignments joined to courses |
| `list_exams` | Lists exam-related assessments and dates | assignments joined to courses |
| `search_lecture_materials` | Searches only eligible lecture notes and lecture slides/presentations | course_materials |
| `get_master_notes` | Retrieves Master Notes for one course or all courses | master_notes joined to courses |

All queries must be scoped to the authenticated student's immutable Supabase Auth user ID. Never accept a `user_id` from tool arguments as an authorization decision. Verify the OAuth access token at the MCP resource server, derive the user identity from the verified token, and use that identity for every query.

## Existing database mapping

The current Supabase project has RLS enabled on the relevant public tables:

- `courses`: user-owned courses, course_code, title.
- `assignments`: user-owned assessments, due_at, status, description and source_material_id.
- `course_materials`: user-owned uploads and extracted content_text / detected_metadata.
- `master_notes`: user-owned course notes stored as JSONB body.
- `note_updates`: internal review/update records; do not expose in the first ChatGPT release.

The existing web client uses Supabase Auth and a publishable browser key. That browser session is not automatically an OAuth authorization server for ChatGPT. Do not pass a browser refresh token, publishable key, service-role key, Moodle token, or static shared secret to ChatGPT as a substitute for OAuth.

## Authentication and privacy requirements

Before any student-data tool is enabled:

1. Select an established OAuth 2.1 authorization server that supports the current MCP authorization requirements (protected-resource metadata, authorization-server discovery, PKCE, and Client ID Metadata Documents or supported dynamic registration).
2. Configure the OAuth provider to authenticate the student's StudyMate identity. Link the resulting verified subject to exactly one Supabase Auth user.
3. Configure the MCP server to validate signature, issuer, audience/resource, expiry, and required scopes on every request.
4. Derive the Supabase user ID only from the validated identity mapping. Do not trust tool arguments, user-editable profile metadata, or unverified JWT claims.
5. Query only the current user's rows. Keep RLS enabled and do not use the service-role key for ordinary student reads.
6. Request read-only scopes only. No assignment edits, uploads, deletes, Moodle connection, or other write actions in the first release.
7. Publish a privacy policy and accurate data-use disclosures before directory submission.

If OAuth is missing, invalid, expired, or not linked, return an authorization error. Never return sample, fallback, cached, or another student's records.

## ChatGPT presentation

The app should provide a compact dashboard with:
- Course count and course list.
- Upcoming and overdue assessments, clearly distinguishing due dates from exam dates.
- Exam list.
- Master Notes grouped by course.
- Lecture-material search results with source title and course.

Master Notes must contain lecturer lecture notes and lecture presentations/slides only. Assignment briefs, reports, coursework instructions, exam papers and other assessments must never be treated as Master Notes sources.

## Cloudflare deployment target

Deploy the MCP resource server as a Cloudflare Worker at a stable HTTPS URL, conventionally ending in `/mcp`. Keep OAuth secrets and server-only configuration in Worker secrets, never in Vite `VITE_*` variables or committed files.

Required deployment checks:
- HTTPS and correct CORS / MCP transport behavior.
- Protected-resource metadata and OAuth discovery.
- Per-request token validation and user mapping.
- RLS / owner-scope tests using at least two separate test accounts.
- Positive and negative tool tests, including unauthenticated, expired-token, wrong-audience, cross-user and empty-result cases.
- No user content or tokens in logs.

## Release gate

Do not mark this app as ready, publish its URL, or submit it for review until the OAuth provider and identity mapping are configured, the worker is deployed, all isolation tests pass, and the privacy/publisher materials are complete.

## Official references

- OpenAI Apps authentication: https://developers.openai.com/plugins/build/auth
- OpenAI Apps / MCP server guide: https://developers.openai.com/api/docs/mcp
- MCP authorization specification: https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
- Cloudflare Workers MCP server example: https://github.com/cloudflare/agents/tree/main/examples/mcp-server
