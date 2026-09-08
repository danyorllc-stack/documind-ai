import { createServerFn } from "@tanstack/react-start";

/**
 * Server-side password complexity validation. This is the authoritative
 * check — clients may mirror these rules for UX, but the server enforces.
 *
 * Rules:
 *  - min length 10
 *  - at least one uppercase, one lowercase, one number, one symbol
 *  - not in a small deny-list of very common substrings
 *
 * Returns { ok: true } when valid, otherwise { ok: false, reason }.
 * Never echoes the password back.
 */
export const validateSignupPassword = createServerFn({ method: "POST" })
  .inputValidator((input: { password: string }) => {
    if (!input || typeof input.password !== "string") throw new Error("password required");
    if (input.password.length > 512) throw new Error("password too long");
    return input;
  })
  .handler(async ({ data }) => {
    const pw = data.password;
    const checks = {
      length: pw.length >= 10,
      upper: /[A-Z]/.test(pw),
      lower: /[a-z]/.test(pw),
      number: /[0-9]/.test(pw),
      symbol: /[^A-Za-z0-9]/.test(pw),
    };
    const weakList = ["password", "12345678", "qwerty", "letmein", "welcome", "admin123", "iloveyou"];
    const notCommon = !weakList.some((w) => pw.toLowerCase().includes(w));

    const ok = checks.length && checks.upper && checks.lower && checks.number && checks.symbol && notCommon;
    if (ok) return { ok: true as const, checks: { ...checks, notCommon } };

    let reason = "Password does not meet requirements.";
    if (!checks.length) reason = "Password must be at least 10 characters.";
    else if (!checks.upper) reason = "Include an uppercase letter.";
    else if (!checks.lower) reason = "Include a lowercase letter.";
    else if (!checks.number) reason = "Include a number.";
    else if (!checks.symbol) reason = "Include a special character.";
    else if (!notCommon) reason = "Password is too common — pick something less predictable.";

    return { ok: false as const, reason, checks: { ...checks, notCommon } };
  });
