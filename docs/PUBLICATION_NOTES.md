# Public Repository Publication Notes

This repository is a **sanitized portfolio / technical-review copy**, not a byte-for-byte production deployment snapshot.

Before publication the following categories were intentionally removed or changed:

- Real `.env` files and runtime credentials.
- Lovable project metadata / agent instructions not needed to review the implementation.
- Internal audit / sprint notes that were process artifacts rather than product source.
- Real Supabase project references.
- Privileged seed identities (emails / user UUIDs) in historical migrations.
- Hardcoded telemetry or notification destinations where they could be moved to environment configuration.
- Marketing language that implied unsupported customer, production, enterprise, uptime, accuracy, or benchmark proof.

Historical Git metadata was not included in the uploaded ZIP, so this copy cannot prove whether a secret existed in an earlier commit. Run a repository-history secret scan before publishing any pre-existing Git history.

The goal of this copy is to make the engineering inspectable without publishing live credentials or private operator configuration.

DocuMind-specific note: public-facing claims were calibrated to match what the code can demonstrate; no SLA, benchmark, zero-hallucination, or compliance certification is claimed.
