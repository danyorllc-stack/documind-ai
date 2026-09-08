import { motion, AnimatePresence } from "framer-motion";
import { Check, X } from "lucide-react";

export type PwChecks = {
  length: boolean;
  upper: boolean;
  lower: boolean;
  number: boolean;
  symbol: boolean;
  notCommon: boolean;
};

export function computeChecks(pw: string): PwChecks {
  const weakList = ["password", "12345678", "qwerty", "letmein", "welcome", "admin123", "iloveyou"];
  return {
    length: pw.length >= 10,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /[0-9]/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
    notCommon: pw.length === 0 ? true : !weakList.some((w) => pw.toLowerCase().includes(w)),
  };
}

const items: { key: keyof PwChecks; label: string }[] = [
  { key: "length", label: "At least 10 characters" },
  { key: "upper", label: "One uppercase letter (A-Z)" },
  { key: "lower", label: "One lowercase letter (a-z)" },
  { key: "number", label: "One number (0-9)" },
  { key: "symbol", label: "One special character (!@#$…)" },
  { key: "notCommon", label: "Not a common password" },
];

export function PasswordChecklist({ password }: { password: string }) {
  if (!password) return null;
  const checks = computeChecks(password);
  const passed = items.filter((i) => checks[i.key]).length;
  const strength = passed / items.length;
  const strengthLabel = strength < 0.4 ? "Weak" : strength < 0.75 ? "Fair" : strength < 1 ? "Good" : "Strong";
  const strengthColor =
    strength < 0.4
      ? "bg-red-500"
      : strength < 0.75
        ? "bg-amber-500"
        : strength < 1
          ? "bg-sky-500"
          : "bg-emerald-500";

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2 }}
      className="overflow-hidden"
    >
      <div className="rounded-xl border border-border/60 bg-background/40 p-3">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="text-muted-foreground">Password strength</span>
          <span className="font-medium text-foreground">{strengthLabel}</span>
        </div>
        <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-border/60">
          <motion.div
            className={`h-full ${strengthColor}`}
            initial={{ width: 0 }}
            animate={{ width: `${strength * 100}%` }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          />
        </div>
        <ul className="space-y-1.5">
          {items.map((it) => {
            const ok = checks[it.key];
            return (
              <li key={it.key} className="flex items-center gap-2 text-[11px]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={ok ? "y" : "n"}
                    initial={{ scale: 0.5, opacity: 0, rotate: -30 }}
                    animate={{ scale: 1, opacity: 1, rotate: 0 }}
                    exit={{ scale: 0.5, opacity: 0, rotate: 30 }}
                    transition={{ duration: 0.18 }}
                    className={`flex h-4 w-4 items-center justify-center rounded-full ${
                      ok ? "bg-emerald-500/20 text-emerald-500" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {ok ? <Check className="h-3 w-3" strokeWidth={3} /> : <X className="h-3 w-3" strokeWidth={3} />}
                  </motion.span>
                </AnimatePresence>
                <span className={ok ? "text-foreground" : "text-muted-foreground"}>{it.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </motion.div>
  );
}

export function allPassed(pw: string): boolean {
  const c = computeChecks(pw);
  return c.length && c.upper && c.lower && c.number && c.symbol && c.notCommon;
}
