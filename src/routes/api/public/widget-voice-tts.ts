import { createFileRoute } from "@tanstack/react-router";
import {
  WIDGET_CORS as CORS,
  clientIp,
  originAllowed,
  checkRateLimit,
} from "@/lib/widget-guard.server";

export const Route = createFileRoute("/api/public/widget-voice-tts")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const apiKey = process.env.LOVABLE_API_KEY;
        if (!apiKey) return new Response("Missing LOVABLE_API_KEY", { status: 500, headers: CORS });

        let body: { widget_key?: string; text?: string };
        try { body = await request.json(); } catch {
          return new Response("Invalid JSON", { status: 400, headers: CORS });
        }
        const widgetKey = body.widget_key;
        const text = (body.text ?? "").trim();
        if (!widgetKey || !text) return new Response("Missing fields", { status: 400, headers: CORS });
        if (text.length > 1000) return new Response("Text too long (max 1000 chars)", { status: 400, headers: CORS });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: ctxRows } = await supabaseAdmin.rpc("get_widget_context", { _widget_key: widgetKey });
        const ctx = (ctxRows ?? [])[0] as any;
        if (!ctx) return new Response("Unknown widget key", { status: 404, headers: CORS });
        if (!ctx.voice_enabled) return new Response("Voice disabled", { status: 403, headers: CORS });

        if (!originAllowed(request, ctx.allowed_origins)) {
          return new Response("Origin not allowed", { status: 403, headers: CORS });
        }
        if (!(await checkRateLimit(supabaseAdmin, widgetKey, clientIp(request)))) {
          return new Response("Rate limit exceeded", { status: 429, headers: { ...CORS, "Retry-After": "60" } });
        }

        // F-1: workspace usage cap gate — mirror widget-chat behaviour.
        const { data: usageAllowed } = await supabaseAdmin.rpc("check_workspace_usage_allowed", {
          _workspace_id: ctx.workspace_id,
        });
        const usageRow = (usageAllowed as any[])?.[0];
        if (usageRow && usageRow.allowed === false) {
          return new Response(
            JSON.stringify({ error: "usage_cap", reason: usageRow.reason ?? "Usage limit reached" }),
            { status: 429, headers: { ...CORS, "Content-Type": "application/json", "Retry-After": "3600" } },
          );
        }

        const voice = (ctx.voice_id || "alloy").toString();

        const res = await fetch("https://ai.gateway.lovable.dev/v1/audio/speech", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: "openai/gpt-4o-mini-tts",
            voice,
            input: text,
            response_format: "mp3",
          }),
        });
        if (!res.ok) {
          const t = await res.text();
          console.error("[widget-voice-tts] upstream failed", res.status, t.slice(0, 500));
          // Failed upstream is not billed (F-1).
          return new Response("Voice service temporarily unavailable", { status: 502, headers: CORS });
        }

        // F-1: Account usage on success. TTS priced by input character count;
        // conservative 1 cent per 500 chars.
        const costCents = Math.max(1, Math.ceil(text.length / 500));
        try {
          await supabaseAdmin.rpc("bump_workspace_usage", {
            _workspace_id: ctx.workspace_id,
            _messages: 0, _cost_cents: costCents, _input_tokens: Math.ceil(text.length / 4), _output_tokens: 0, _cached: 0, _leads: 0,
          } as any);
        } catch (e) {
          console.error("[widget-voice-tts] usage accounting failed", e);
        }

        return new Response(res.body, {
          headers: { ...CORS, "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
