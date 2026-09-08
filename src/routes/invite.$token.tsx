import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { acceptInvite } from "@/lib/workspace.functions";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({ meta: [{ title: "Accept invite — DocuMind AI" }, { name: "robots", content: "noindex" }] }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const accept = useServerFn(acceptInvite);
  const [status, setStatus] = useState<"checking" | "need-auth" | "accepting" | "done" | "error">("checking");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        // Store token then redirect to auth
        sessionStorage.setItem("documind:pendingInvite", token);
        navigate({ to: "/auth" });
        setStatus("need-auth");
        return;
      }
      setStatus("accepting");
      try {
        await accept({ data: { token } });
        setStatus("done");
        setTimeout(() => navigate({ to: "/app" }), 1200);
      } catch (e: any) {
        setStatus("error");
        setErr(e.message ?? String(e));
      }
    })();
  }, [token, navigate, accept]);

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass-strong w-full max-w-md rounded-3xl p-8 text-center">
        {status === "accepting" || status === "checking" ? (
          <>
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[var(--violet)]" />
            <h1 className="mt-4 text-xl font-semibold">Accepting your invite…</h1>
          </>
        ) : status === "done" ? (
          <>
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
            <h1 className="mt-4 text-xl font-semibold">You're in! Redirecting…</h1>
          </>
        ) : status === "error" ? (
          <>
            <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
            <h1 className="mt-4 text-xl font-semibold">Couldn't accept invite</h1>
            <p className="mt-2 text-sm text-muted-foreground">{err}</p>
          </>
        ) : null}
      </motion.div>
    </div>
  );
}
