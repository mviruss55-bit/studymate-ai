import "jsr:@supabase/functions-js/edge-runtime.d.ts";

Deno.serve((_req: Request) => {
  return new Response(
    JSON.stringify({
      success: false,
      code: "INTEGRATION_PAUSED",
      error: "External learning-platform integration is temporarily paused. Use StudyMate's manual course and document upload features."
    }),
    {
      status: 410,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      }
    }
  );
});
