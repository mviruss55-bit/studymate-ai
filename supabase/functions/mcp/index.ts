// StudyMate AI authenticated MCP server.
// Student data is read through the request-scoped Supabase client supplied by
// @supabase/server. Never use a service-role key or accept a user_id argument.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createMcpHandler, McpServer } from 'npm:@modelcontextprotocol/server@^2.0.0'
import { pipeline } from 'npm:@supabase/middleware@1'
import { withOAuthProtectedResource, withSupabase } from 'npm:@supabase/server@1'
import { z } from 'npm:zod@^4.3.6'
import { dashboardHtml } from './dashboard.ts'

const PROJECT_URL = 'https://jjauutcqysriuqgjtdjt.supabase.co'
const MCP_URL = `${PROJECT_URL}/functions/v1/mcp`
const AUTH_ISSUER = `${PROJECT_URL}/auth/v1`
const DASHBOARD_URI = 'ui://studymate/dashboard.html'

type CourseRef = { title?: string; course_code?: string | null } | null

function textResult(value: unknown) {
  const text = JSON.stringify(value, null, 2)
  return { content: [{ type: 'text' as const, text }], structuredContent: value }
}

function isAssessmentDocument(title = '', materialType = '', content = '') {
  const name = title.toLowerCase()
  const type = materialType.toLowerCase()
  const body = content.slice(0, 12000).toLowerCase()
  if (/past.?paper|exam(ination)? paper|question paper|mid.?term|final exam|final examination|exam schedule/.test(name)) return true
  if (/assignment|coursework|course[\s_-]*work|assessment|quiz|test|submission|answer.?guide|answer.?sheet/.test(name)) return true
  if (/assignment brief|assignment task|assignment question|assessment brief|assessment task|coursework brief|submission requirements|written report assignment|presentation assessment|test assessment|quiz assessment|answer guide|model answer|assessment criteria/.test(body)) return true
  return /assignment brief|past paper|assessment|coursework|submission|answer guide|exam|quiz|test/.test(type)
}

function isLectureSource(row: {
  title?: string | null
  material_type?: string | null
  content_text?: string | null
}) {
  const title = String(row.title || '')
  const type = String(row.material_type || '').trim().toLowerCase()
  const body = String(row.content_text || '')
  if (isAssessmentDocument(title, type, body)) return false
  const name = title.trim().toLowerCase()
  const notes = /^(lecture\s*)?notes?$/.test(type) || /lecture.?notes?|class.?notes?/.test(name)
  const slides = /^(lecture\s*)?(slides?|presentation|pptx?)$/.test(type) || /lecture.?slides?|lecture.?presentation|presentation.?slides?/.test(name)
  return notes || slides
}

function assignmentKind(title = '', description = '') {
  const name = title.toLowerCase()
  if (/in[\s-]?class\s+essay|essay/.test(name)) return 'In-class essay'
  if (/presentation|presenting|powerpoint|\bpptx?\b|slides/.test(name)) return 'Presentation'
  if (/written\s+report|report writing|research report|individual report|group report|\breport\b/.test(name)) return 'Written report'
  if (/course[\s_-]*work/.test(name)) return 'Coursework'
  if (/past.?paper|exam|examination|mid.?term/.test(name)) return 'Exam'
  if (/test|quiz/.test(name)) return 'Test'
  const value = (title + ' ' + description).toLowerCase()
  const presentation = /presentation|presenting|powerpoint|\bpptx?\b|slides/.test(value)
  const report = /written report|report writing|research report|individual report|group report|essay/.test(value)
  const exam = /past.?paper|exam|examination|mid.?term/.test(value)
  const test = /test|quiz/.test(value)
  if ([presentation, report, exam, test].filter(Boolean).length > 1) return 'Assignment'
  if (presentation) return 'Presentation'
  if (report) return 'Written report'
  if (exam) return 'Exam'
  if (test) return 'Test'
  if (/course[\s_-]*work/.test(value)) return 'Coursework'
  return 'Assignment'
}

function courseLabel(course: CourseRef) {
  if (!course) return null
  return { title: course.title || 'Course', course_code: course.course_code || null }
}

Deno.serve(
  pipeline(
    [
      withOAuthProtectedResource({ authorizationServer: AUTH_ISSUER }),
      withSupabase({ auth: 'user' }),
    ],
    async (req, { supabase }) => {
      // withSupabase verifies the user token and scopes the client through RLS.
      // Also enforce the MCP resource audience explicitly: a valid Supabase
      // token for another API must not be accepted by this resource server.
      const bearer = req.headers.get('authorization')?.match(/^Bearer\\s+(.+)$/i)?.[1]
      if (!bearer) {
        return new Response(JSON.stringify({ error: 'unauthorized' }), {
          status: 401,
          headers: {
            'Content-Type': 'application/json',
            'WWW-Authenticate': `Bearer resource_metadata="${MCP_URL}/oauth-protected-resource"`,
          },
        })
      }
      const { data: tokenData, error: tokenError } = await supabase.auth.getClaims(bearer)
      const claims = tokenData?.claims as Record<string, unknown> | undefined
      const tokenAudience = claims?.aud
      const audienceMatches = typeof tokenAudience === 'string'
        ? tokenAudience === MCP_URL
        : Array.isArray(tokenAudience) && tokenAudience.includes(MCP_URL)
      if (
        tokenError ||
        claims?.iss !== AUTH_ISSUER ||
        !audienceMatches ||
        typeof claims?.client_id !== 'string' ||
        claims.client_id.length === 0
      ) {
        return new Response(JSON.stringify({ error: 'invalid_token' }), {
          status: 401,
          headers: {
            'Content-Type': 'application/json',
            'WWW-Authenticate': `Bearer resource_metadata="${MCP_URL}/oauth-protected-resource"`,
          },
        })
      }

      const handler = createMcpHandler(() => {
        const server = new McpServer({
          name: 'studymate-ai',
          version: '0.1.0',
        })

        server.registerResource(
          'studymate-dashboard',
          DASHBOARD_URI,
          {},
          async () => ({
            contents: [{
              uri: DASHBOARD_URI,
              mimeType: 'text/html;profile=mcp-app',
              text: dashboardHtml,
              _meta: { ui: { prefersBorder: true } },
            }],
          }),
        )

        // Required profile identity for account-aware ChatGPT connections.
        server.registerTool(
          'get_profile',
          {
            title: 'Get connected StudyMate profile',
            description: 'Returns the identity of the currently authenticated StudyMate account. Never accepts an account ID.',
            inputSchema: z.object({}),
            outputSchema: z.object({
              id: z.string().min(1).regex(/\\S/),
              name: z.string().optional(),
              email: z.string().optional(),
              nickname: z.string().optional(),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
            securitySchemes: [{ type: 'oauth2', scopes: [] }],
            _meta: { 'openai/profile': true },
          },
          async () => {
            const { data: userData, error: userError } = await supabase.auth.getUser()
            if (userError || !userData.user) throw new Error('A valid StudyMate sign-in is required.')
            const { data: profile, error } = await supabase
              .from('profiles')
              .select('display_name')
              .eq('id', userData.user.id)
              .maybeSingle()
            if (error) throw new Error('Could not load the connected StudyMate profile.')
            const profileData = {
              id: userData.user.id,
              ...(profile?.display_name ? { name: profile.display_name } : {}),
              ...(userData.user.email ? { email: userData.user.email } : {}),
              nickname: 'StudyMate AI student account',
            }
            return textResult(profileData)
          },
        )

        server.registerTool(
          'get_studymate_overview',
          {
            title: 'StudyMate overview',
            description: 'Shows the signed-in student’s course count, assessment count, upcoming deadlines and Master Notes count in a compact dashboard.',
            inputSchema: z.object({}),
            annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
            _meta: { ui: { resourceUri: DASHBOARD_URI } },
          },
          async () => {
            const now = new Date().toISOString()
            const [courses, assessments, notes] = await Promise.all([
              supabase.from('courses').select('id, title, course_code').order('title').limit(100),
              supabase.from('assignments').select('id, title, due_at, status, description, courses(title, course_code)').order('due_at', { ascending: true, nullsFirst: false }).limit(200),
              supabase.from('master_notes').select('id, title, course_id').limit(100),
            ])
            if (courses.error || assessments.error || notes.error) throw new Error('Could not load the StudyMate overview.')
            const rows = assessments.data || []
            const upcoming = rows
              .filter((item: any) => item.due_at && item.due_at >= now && !['submitted', 'completed'].includes(String(item.status || '').toLowerCase()))
              .slice(0, 8)
              .map((item: any) => ({
                title: item.title,
                category: assignmentKind(item.title, item.description || ''),
                due_at: item.due_at,
                status: item.status,
                course: courseLabel(item.courses),
              }))
            return textResult({
              course_count: courses.data?.length || 0,
              assessment_count: rows.length,
              master_notes_count: notes.data?.length || 0,
              upcoming_assessments: upcoming,
              courses: (courses.data || []).map((course: any) => ({ id: course.id, title: course.title, course_code: course.course_code })),
            })
          },
        )

        server.registerTool(
          'list_courses',
          {
            title: 'List courses',
            description: 'Lists only the courses belonging to the currently authenticated StudyMate student.',
            inputSchema: z.object({}),
            annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
          },
          async () => {
            const { data, error } = await supabase
              .from('courses')
              .select('id, title, course_code, description')
              .order('title')
              .limit(100)
            if (error) throw new Error('Could not load courses.')
            return textResult(data || [])
          },
        )

        server.registerTool(
          'list_assessments',
          {
            title: 'List assessments',
            description: 'Lists the signed-in student’s written reports, presentations, coursework, essays, tests, quizzes and other assessments.',
            inputSchema: z.object({
              course_id: z.string().uuid().optional(),
              limit: z.number().int().min(1).max(100).default(50),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
          },
          async ({ course_id, limit }) => {
            let query = supabase
              .from('assignments')
              .select('id, title, description, due_at, status, course_id, courses(title, course_code)')
              .order('due_at', { ascending: true, nullsFirst: false })
              .limit(limit)
            if (course_id) query = query.eq('course_id', course_id)
            const { data, error } = await query
            if (error) throw new Error('Could not load assessments.')
            return textResult((data || []).map((item: any) => ({
              id: item.id,
              title: item.title,
              category: assignmentKind(item.title, item.description || ''),
              description: item.description,
              due_at: item.due_at,
              status: item.status,
              course: courseLabel(item.courses),
            })))
          },
        )

        server.registerTool(
          'list_exams',
          {
            title: 'List exams',
            description: 'Lists exam and examination-related records from the signed-in student’s assessment list, including any saved exam dates.',
            inputSchema: z.object({
              course_id: z.string().uuid().optional(),
              limit: z.number().int().min(1).max(100).default(50),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
          },
          async ({ course_id, limit }) => {
            let query = supabase
              .from('assignments')
              .select('id, title, description, due_at, status, course_id, courses(title, course_code)')
              .order('due_at', { ascending: true, nullsFirst: false })
              .limit(200)
            if (course_id) query = query.eq('course_id', course_id)
            const { data, error } = await query
            if (error) throw new Error('Could not load exam records.')
            const exams = (data || [])
              .filter((item: any) => assignmentKind(item.title, item.description || '') === 'Exam')
              .slice(0, limit)
              .map((item: any) => ({
                id: item.id,
                title: item.title,
                due_at: item.due_at,
                status: item.status,
                course: courseLabel(item.courses),
              }))
            return textResult(exams)
          },
        )

        server.registerTool(
          'search_lecture_materials',
          {
            title: 'Search lecture materials',
            description: 'Searches only lecturer lecture notes and lecture presentations/slides. Assignment briefs, coursework, tests, exams, past papers and general readings are excluded.',
            inputSchema: z.object({
              query: z.string().max(200).default(''),
              course_id: z.string().uuid().optional(),
              limit: z.number().int().min(1).max(30).default(10),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
          },
          async ({ query: searchTerm, course_id, limit }) => {
            let query = supabase
              .from('course_materials')
              .select('id, title, material_type, week_label, content_text, detected_metadata, course_id, courses(title, course_code), created_at')
              .order('created_at', { ascending: false })
              .limit(150)
            if (course_id) query = query.eq('course_id', course_id)
            const { data, error } = await query
            if (error) throw new Error('Could not search lecture materials.')
            const needle = searchTerm.trim().toLowerCase()
            const matches = (data || [])
              .filter((item: any) => isLectureSource(item))
              .filter((item: any) => !needle || [item.title, item.week_label, item.content_text].some((value: unknown) => String(value || '').toLowerCase().includes(needle)))
              .slice(0, limit)
              .map((item: any) => ({
                id: item.id,
                title: item.title,
                material_type: item.material_type,
                week_label: item.week_label,
                course: courseLabel(item.courses),
                excerpt: String(item.content_text || '').slice(0, 1200),
                detected_metadata: item.detected_metadata || {},
              }))
            return textResult(matches)
          },
        )

        server.registerTool(
          'get_master_notes',
          {
            title: 'Get Master Notes',
            description: 'Retrieves the signed-in student’s Master Notes, grouped by course. These notes are separate from assignment and assessment documents.',
            inputSchema: z.object({
              course_id: z.string().uuid().optional(),
              limit: z.number().int().min(1).max(20).default(10),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
          },
          async ({ course_id, limit }) => {
            let query = supabase
              .from('master_notes')
              .select('id, title, body, revision, updated_at, course_id, courses(title, course_code)')
              .order('updated_at', { ascending: false })
              .limit(limit)
            if (course_id) query = query.eq('course_id', course_id)
            const { data, error } = await query
            if (error) throw new Error('Could not load Master Notes.')
            return textResult((data || []).map((item: any) => ({
              id: item.id,
              title: item.title,
              revision: item.revision,
              updated_at: item.updated_at,
              course: courseLabel(item.courses),
              body: item.body,
            })))
          },
        )

        return server
      })
      return handler.fetch(req)
    },
  ),
)
