import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, H2, P, UL, Note } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/security")({
  head: () => ({
    meta: [
      { title: "Security — DocuMind AI" },
      { name: "description", content: "How DocuMind AI protects customer data: encryption, access control, tenant isolation, and monitoring." },
      { property: "og:title", content: "Security — DocuMind AI" },
      { property: "og:description", content: "How DocuMind AI protects customer data: encryption, access control, tenant isolation, and monitoring." },
    ],
  }),
  component: SecurityPage,
});

function SecurityPage() {
  return (
    <LegalPage
      title="Security"
      subtitle="This page is maintained by the operator of DocuMind AI to describe the security controls currently in place. It is not an independent certification."
      effective="11 July 2026"
    >
      <Note>
        DocuMind AI is an independent technical/product build operated by Muhammad Daniyal.
        We do not currently hold SOC 2, ISO 27001, HIPAA, or PCI attestations. The
        controls below are the ones actually enabled in the product today. If a
        specific control is required for your procurement, contact{" "}
        <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>
        {" "}before signing.
      </Note>

      <H2>1. Hosting and platform</H2>
      <UL>
        <li>The application, database, storage, and authentication run on Lovable Cloud, a managed backend platform.</li>
        <li>The edge and DNS layer are provided by Cloudflare.</li>
        <li>Server-side code runs in a serverless edge runtime; no long-lived servers we manage directly.</li>
      </UL>

      <H2>2. Encryption</H2>
      <UL>
        <li>All traffic to the app, dashboard, widget, and API is served over HTTPS (TLS).</li>
        <li>Data at rest in the managed database and object storage is encrypted by the platform provider.</li>
        <li>Secrets are stored in the platform's secret store, not in source code.</li>
      </UL>

      <H2>3. Authentication</H2>
      <UL>
        <li>Email + password sign-in via the managed auth provider, with Google OAuth also supported.</li>
        <li>New passwords are checked against the Have I Been Pwned breach corpus (k-anonymity; only a 5-character hash prefix is sent) and rejected if compromised.</li>
        <li>Optional two-factor authentication (TOTP authenticator app) with one-time recovery codes stored as salted hashes.</li>
        <li>Sign-up and sensitive auth flows (sign-in, forgot-password) are gated by Cloudflare Turnstile and per-IP rate limits.</li>
        <li>Sessions are managed by the platform's auth service with signed tokens; passwords are hashed by the auth provider and we never see plaintext passwords.</li>
      </UL>

      <H2>3a. Transport and application security headers</H2>
      <UL>
        <li>HTTP Strict Transport Security (HSTS) with a one-year max-age and <code>includeSubDomains; preload</code>.</li>
        <li>Content Security Policy locks scripts, styles, and connections to an explicit allowlist; <code>object-src 'none'</code>; no <code>unsafe-eval</code>.</li>
        <li>Cross-Origin-Opener-Policy, X-Content-Type-Options, Referrer-Policy, and Permissions-Policy applied to every response.</li>
      </UL>

      <H2>4. Authorization and tenant isolation</H2>
      <UL>
        <li>Every workspace is isolated at the database layer using row-level security policies keyed to the workspace and the authenticated user.</li>
        <li>Roles (owner, admin, member) are stored in a dedicated table and checked server-side; roles are never trusted from the client.</li>
        <li>Server functions that touch customer data run through an auth middleware that verifies the caller before any query executes.</li>
      </UL>

      <H2>5. Widget and public endpoints</H2>
      <UL>
        <li>Embedded widgets are locked to the domains listed in the workspace's allowlist.</li>
        <li>Per-IP and per-widget rate limits protect against abuse and cost-exhaustion attacks.</li>
        <li>Public webhook and widget endpoints validate input with schema checks before processing.</li>
      </UL>

      <H2>6. AI and data handling</H2>
      <UL>
        <li>Customer documents and chats are used only to answer questions inside the customer's workspace.</li>
        <li>We do not use customer content to train foundation models.</li>
        <li>Prompts and retrieval context are constructed server-side; the client cannot inject system prompts.</li>
      </UL>

      <H2>7. Input handling</H2>
      <UL>
        <li>File uploads are checked for type and size before ingestion, and screened against known-malware hashes via VirusTotal.</li>
        <li>URL ingestion enforces an allowlist / SSRF protections against internal network targets.</li>
        <li>Widget chat context is fenced against prompt-injection from retrieved documents, and visitor PII in questions is redacted before it is cached or logged.</li>
      </UL>

      <H2>8. Logging and monitoring</H2>
      <UL>
        <li>Application and edge errors are captured for debugging and reliability via Sentry, with PII and secret fields scrubbed before transmission.</li>
        <li>Security-relevant events (auth changes, role changes, deletions, admin actions) are recorded in an append-only audit log.</li>
        <li>Structured server logs use a field allowlist and PII scrubber; logs are retained for up to 12 months.</li>
      </UL>

      <H2>9. Backups and availability</H2>
      <UL>
        <li>The managed database is backed up by the platform provider on its standard schedule.</li>
        <li>No contractual uptime SLA is claimed by this public repository. Any future SLA would need to be stated explicitly in a separate agreement.</li>
      </UL>

      <H2>10. Vulnerability reporting</H2>
      <P>
        If you believe you have found a security issue, please email{" "}
        <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>
        {" "}with details and steps to reproduce. Please do not publicly disclose the
        issue until we have had a reasonable opportunity to fix it. We will
        acknowledge reports within 5 business days.
      </P>

      <H2>11. Shared responsibility</H2>
      <P>
        We secure the platform, code, and default configuration. Customers are
        responsible for choosing strong passwords, protecting their credentials,
        managing who they invite into workspaces, and reviewing AI output before
        acting on it.
      </P>

      <H2>12. Changes</H2>
      <P>
        Security controls evolve. This page will be updated when material controls
        change. Historical versions are available on request.
      </P>
    </LegalPage>
  );
}
