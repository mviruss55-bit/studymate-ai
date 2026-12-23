import "jsr:@supabase/functions-js/edge-runtime.d.ts";
Deno.serve(async (req: Request) => {
 if (req.method === "OPTIONS") return new Response("ok");
 return new Response(JSON.stringify({ok:true}), {headers:{"Content-Type":"application/json"}});
});