import { createFileRoute } from "@tanstack/react-router";

// Serves /widget.js — embed loader. Injects a launcher + iframe with
// premium mobile UX (safe-area, full-height sheet on small screens),
// smooth open/close, and postMessage-driven close from inside the iframe.
export const Route = createFileRoute("/widget.js")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const key = url.searchParams.get("key") ?? "";
        const origin = url.origin;
        const safeKey = key.replace(/[^a-zA-Z0-9]/g, "");

        const script = `(function(){
  if (!${JSON.stringify(safeKey)}) { console.error("[DocuMind] Missing widget key"); return; }
  var origin = ${JSON.stringify(origin)};
  var key = ${JSON.stringify(safeKey)};
  var Z = 2147483000;

  // ---------- Launcher button ----------
  var btn = document.createElement("button");
  btn.setAttribute("aria-label", "Open chat");
  btn.style.cssText = [
    "position:fixed",
    "bottom:calc(20px + env(safe-area-inset-bottom, 0px))",
    "right:calc(20px + env(safe-area-inset-right, 0px))",
    "width:60px","height:60px","border-radius:50%","border:none","cursor:pointer",
    "background:linear-gradient(135deg,#8B5CF6,#22D3EE)","color:#000",
    "box-shadow:0 12px 40px rgba(139,92,246,.45),0 4px 12px rgba(0,0,0,.25)",
    "z-index:"+(Z+1),"display:flex","align-items:center","justify-content:center",
    "transition:transform .25s cubic-bezier(.22,1,.36,1),box-shadow .25s"
  ].join(";");
  btn.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  btn.onmouseenter = function(){ btn.style.transform = "translateY(-2px) scale(1.05)"; };
  btn.onmouseleave = function(){ btn.style.transform = "translateY(0) scale(1)"; };

  // ---------- Iframe (chat panel) ----------
  var iframe = document.createElement("iframe");
  iframe.src = origin + "/widget/" + encodeURIComponent(key);
  iframe.setAttribute("title", "DocuMind Chat Widget");
  iframe.setAttribute("allow", "clipboard-write");
  var expanded = false;
  var isMobile = function(){ return window.matchMedia("(max-width: 640px)").matches; };

  function baseStyle(){
    return [
      "position:fixed","border:none","z-index:"+Z,
      "background:transparent",
      "box-shadow:0 30px 80px rgba(0,0,0,.45),0 8px 24px rgba(0,0,0,.25)",
      "transition:opacity .28s ease, transform .3s cubic-bezier(.22,1,.36,1)",
      "opacity:0","transform:translateY(12px) scale(.98)","pointer-events:none",
      "display:none"
    ].join(";");
  }

  function applyLayout(){
    var mobile = isMobile();
    var s = iframe.style;
    if (mobile) {
      // Full-screen sheet with safe-area padding
      s.left = "0"; s.right = "0"; s.top = "0"; s.bottom = "0";
      s.width = "100vw"; s.height = "100dvh";
      s.maxWidth = "100vw"; s.maxHeight = "100dvh";
      s.borderRadius = "0";
    } else {
      s.left = "auto"; s.top = "auto";
      s.right = "calc(20px + env(safe-area-inset-right, 0px))";
      s.bottom = "calc(96px + env(safe-area-inset-bottom, 0px))";
      var w = expanded ? 480 : 400;
      var h = expanded ? 720 : 620;
      s.width = w + "px";
      s.height = h + "px";
      s.maxWidth = "calc(100vw - 32px)";
      s.maxHeight = "calc(100dvh - 120px)";
      s.borderRadius = "20px";
    }
  }

  iframe.style.cssText = baseStyle();
  applyLayout();

  var open = false;
  function setOpen(next){
    open = next;
    if (open) {
      iframe.style.display = "block";
      // next frame -> animate in
      requestAnimationFrame(function(){
        iframe.style.opacity = "1";
        iframe.style.transform = "translateY(0) scale(1)";
        iframe.style.pointerEvents = "auto";
      });
      btn.style.transform = "scale(0)";
      btn.style.opacity = "0";
      btn.style.pointerEvents = "none";
      if (isMobile()) document.documentElement.style.overflow = "hidden";
    } else {
      iframe.style.opacity = "0";
      iframe.style.transform = "translateY(12px) scale(.98)";
      iframe.style.pointerEvents = "none";
      setTimeout(function(){ if (!open) iframe.style.display = "none"; }, 280);
      btn.style.opacity = "1";
      btn.style.transform = "scale(1)";
      btn.style.pointerEvents = "auto";
      document.documentElement.style.overflow = "";
    }
  }

  btn.addEventListener("click", function(){ setOpen(!open); });

  // Listen for messages ONLY from our own iframe origin — reject anything else
  // so third-party scripts on the host page can't force-close/resize the widget.
  window.addEventListener("message", function(e){
    if (!e || e.origin !== origin) return;
    if (e.source && e.source !== iframe.contentWindow) return;
    var d = e.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "documind:close") setOpen(false);
    if (d.type === "documind:expand") { expanded = !!d.expanded; applyLayout(); }
  });

  window.addEventListener("resize", applyLayout);

  function mount(){
    document.body.appendChild(iframe);
    document.body.appendChild(btn);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();`;

        return new Response(script, {
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=300",
          },
        });
      },
    },
  },
});
