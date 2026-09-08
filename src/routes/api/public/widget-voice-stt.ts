import { createFileRoute } from "@tanstack/react-router";
import {
  WIDGET_CORS as CORS,
  clientIp,
  originAllowed,
  checkRateLimit,
} from "@/lib/widget-guard.server";

export const Route = createFileRoute("/api/public/widget-voice-stt")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const apiKey = process.env.LOVABLE_API_KEY;
        if (!apiKey) return new Response("Missing LOVABLE_API_KEY", { status: 500, headers: CORS });

        const form = await request.formData();
        const widgetKey = (form.get("widget_key") as string | null) ?? "";
        const file = form.get("audio");
        if (!widgetKey) return new Response("Missing widget_key", { status: 400, headers: CORS });
        if (!(file instanceof File)) return new Response("Missing audio", { status: 400, headers: CORS });
        if (file.size > 5 * 1024 * 1024) return new Response("Audio too large (max 5MB)", { status: 413, headers: CORS });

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

        // F-1: workspace usage cap. Voice STT bypassed the check_workspace_usage_allowed
        // gate before this fix, so a suspended/over-quota workspace could still burn
        // AI credits via voice input. Fail closed like widget-chat does.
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

        const upstream = new FormData();
        upstream.append("file", file, file.name || "audio.webm");
        upstream.append("model", "openai/whisper-1");

        const res = await fetch("https://ai.gateway.lovable.dev/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
          body: upstream,
        });
        if (!res.ok) {
          const t = await res.text();
          console.error("[widget-voice-stt] upstream failed", res.status, t.slice(0, 500));
          // Do NOT bill failed upstream requests (F-1).
          return new Response("Voice service temporarily unavailable", { status: 502, headers: CORS });
        }
        const j = await res.json();

        // F-1: Only account usage on success. STT cost ~ audio size proxy;
        // conservative 1 cent per 100KB, min 1 cent per successful call.
        const costCents = Math.max(1, Math.ceil(file.size / (100 * 1024)));
        try {
          await supabaseAdmin.rpc("bump_workspace_usage", {
            _workspace_id: ctx.workspace_id,
            _messages: 0, _cost_cents: costCents, _input_tokens: 0, _output_tokens: 0, _cached: 0, _leads: 0,
          } as any);
        } catch (e) {
          console.error("[widget-voice-stt] usage accounting failed", e);
        }

        return new Response(JSON.stringify({ text: j.text ?? "" }), {
          headers: { ...CORS, "Content-Type": "application/json" },
        });
      },
    },
  },
});
