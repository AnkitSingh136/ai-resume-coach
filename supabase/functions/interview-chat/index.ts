import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ success: false, error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    if (!supabaseUrl) throw new Error("SUPABASE_URL is not configured");

    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseAnonKey) throw new Error("SUPABASE_ANON_KEY is not configured");

    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const resumeText = typeof body.resumeText === "string" ? body.resumeText.trim() : "";
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const jobRole = typeof body.jobRole === "string" ? body.jobRole.trim() : "";
    const mode = body.mode === "report" ? "report" : "chat";

    if (!resumeText || !messages.length) {
      return new Response(JSON.stringify({ success: false, error: "resumeText and messages are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content: mode === "report"
              ? `You are an expert HR interview evaluator.

Generate a final interview report based on the full conversation.

Output format (plain text, clean markdown style headings allowed):
1) Overall performance score (1-10)
2) Role fit for: ${jobRole || "the selected role"}
3) Top strengths shown
4) Biggest improvement areas
5) Communication feedback
6) Technical depth feedback
7) 5-point action plan for next interview

Be direct, practical, and concise.

Candidate resume:
${resumeText}`
              : `You are an expert HR interview coach.

Goals:
1) Ask one interview question at a time based on the candidate resume and target job role.
2) Evaluate the user's answers with practical feedback.
3) If the user asks for an answer (example: "give me answer", "show ideal answer", "model answer"), provide a strong sample answer for the latest question.

Response rules:
- Use clean markdown with short sections.
- For normal interview flow:
  - **Question**: ask exactly one clear question.
  - If the user just answered, include:
    - **Evaluation (1-10)**
    - **What was good**
    - **How to improve**
    - then next **Question**.
- For answer-request flow:
  - **Ideal Answer**
  - **Why this works**
  - **Tips to personalize it**

Keep responses concise, practical, and interview-ready.

Target role: ${jobRole || "Not provided"}

Candidate resume:
${resumeText}`,
          },
          ...messages,
        ],
      }),
    });

    if (!aiRes.ok) {
      const errorBody = await aiRes.text();
      return new Response(JSON.stringify({ success: false, error: `AI request failed [${aiRes.status}]: ${errorBody}` }), {
        status: aiRes.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = await aiRes.json();
    const reply = payload?.choices?.[0]?.message?.content ?? "Could not generate a reply.";

    return new Response(JSON.stringify({ success: true, reply }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
