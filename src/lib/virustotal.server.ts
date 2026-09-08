// VirusTotal file reputation check.
// We hash the file (SHA-256) and query VT for a known verdict.
// If >=3 engines flag it as malicious, we block the upload.
// If VT has no record of the file, we allow (upload is new/unknown — magic-byte
// check + type restrictions already caught obvious executables).
//
// Requires VIRUSTOTAL_API_KEY env var. Free tier: 500 lookups/day, 4/min.
// Docs: https://docs.virustotal.com/reference/file-info

export type VtVerdict =
  | { ok: true; known: boolean; malicious: number; suspicious: number }
  | { ok: false; blocked: true; reason: string; malicious: number };

async function sha256Hex(buf: Uint8Array): Promise<string> {
  // Copy into a fresh ArrayBuffer to satisfy strict BufferSource typing.
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  const bytes = new Uint8Array(digest);
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/**
 * Check a file against VirusTotal by hash.
 * Fails open on network / API errors — we never want VT downtime to break uploads.
 * Returns `{ ok: false, blocked: true }` ONLY when the file is confirmed malicious.
 */
export async function scanFileWithVirusTotal(buf: Uint8Array): Promise<VtVerdict> {
  const apiKey = process.env.VIRUSTOTAL_API_KEY;
  if (!apiKey) {
    // Not configured — skip silently. Ingest still has magic-byte + type checks.
    return { ok: true, known: false, malicious: 0, suspicious: 0 };
  }

  try {
    const hash = await sha256Hex(buf);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(`https://www.virustotal.com/api/v3/files/${hash}`, {
      method: "GET",
      headers: { "x-apikey": apiKey, accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    // 404 = file unknown to VT. That's fine — allow.
    if (res.status === 404) return { ok: true, known: false, malicious: 0, suspicious: 0 };

    // Any other non-2xx (rate limit, auth, etc.) — fail open, log later via Sentry.
    if (!res.ok) return { ok: true, known: false, malicious: 0, suspicious: 0 };

    const json = (await res.json()) as {
      data?: { attributes?: { last_analysis_stats?: { malicious?: number; suspicious?: number } } };
    };
    const stats = json.data?.attributes?.last_analysis_stats ?? {};
    const malicious = Number(stats.malicious ?? 0);
    const suspicious = Number(stats.suspicious ?? 0);

    // Threshold: 3+ AV engines flag it as malicious → definitely bad.
    if (malicious >= 3) {
      return {
        ok: false,
        blocked: true,
        reason: `File flagged as malicious by ${malicious} antivirus engines`,
        malicious,
      };
    }

    return { ok: true, known: true, malicious, suspicious };
  } catch {
    // Timeout, network error, JSON parse error — fail open.
    return { ok: true, known: false, malicious: 0, suspicious: 0 };
  }
}
