import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, H2, P, UL, Note } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — DocuMind AI" },
      { name: "description", content: "How DocuMind AI collects, uses, stores, and shares personal data." },
      { property: "og:title", content: "Privacy Policy — DocuMind AI" },
      { property: "og:description", content: "How DocuMind AI collects, uses, stores, and shares personal data." },
      { name: "robots", content: "index,follow" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      subtitle="This page is maintained by the operator of DocuMind AI to explain what personal data the service handles."
      effective="11 July 2026"
    >
      <Note>
        DocuMind AI is operated as an independent project by Muhammad Daniyal,
        based in Pakistan. Contact: <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>.
        In this document "we", "us", "DocuMind AI" refer to that operator.
      </Note>

      <H2>1. What this policy covers</H2>
      <P>
        This policy covers the DocuMind AI web application, dashboard, chat widget,
        and public marketing pages ("the Service"). It does not cover third-party
        websites that embed the widget — those sites have their own privacy notices.
      </P>

      <H2>2. Data we collect</H2>
      <P>When you create an account or use the dashboard we collect:</P>
      <UL>
        <li>Account data: email address and authentication identifiers.</li>
        <li>Workspace content you upload: PDFs, URLs, extracted text, and vector embeddings derived from them.</li>
        <li>Configuration: assistant name, system prompt, appearance settings, widget domain allowlist.</li>
        <li>Usage data: chat logs, message counts, cache hits, leads captured through the widget, and basic technical metadata (timestamps, coarse IP-derived rate-limit signals).</li>
      </UL>
      <P>When a visitor uses a widget embedded on a customer's site we may receive:</P>
      <UL>
        <li>Chat messages the visitor sends and the AI replies.</li>
        <li>Any name, email, company, or phone the visitor voluntarily enters or that the AI extracts from the conversation as a lead.</li>
        <li>IP-based rate-limiting signals (used transiently, not stored as a profile).</li>
      </UL>

      <H2>3. Why we process it</H2>
      <UL>
        <li>To provide the Service (indexing documents, answering questions, storing chat history for the workspace owner).</li>
        <li>To secure the Service (rate limiting, abuse prevention, audit logs).</li>
        <li>To operate the account (billing, support, service notices).</li>
        <li>To improve reliability (aggregate error and performance monitoring).</li>
      </UL>
      <P>
        We do not sell personal data. We do not use your uploaded documents or chat
        logs to train foundation models.
      </P>

      <H2>4. Legal bases (GDPR / UK GDPR)</H2>
      <UL>
        <li>Performance of a contract — to deliver the Service you signed up for.</li>
        <li>Legitimate interests — security, abuse prevention, product analytics.</li>
        <li>Consent — where required for optional features (e.g. voice input).</li>
        <li>Legal obligation — where laws require us to retain or disclose data.</li>
      </UL>

      <H2>5. Sub-processors</H2>
      <P>We use the following processors to run the Service:</P>
      <UL>
        <li>Lovable Cloud (managed hosting, database, authentication, storage).</li>
        <li>Cloudflare (edge network, DNS, and Cloudflare Turnstile bot-protection challenges on sign-up, sign-in, forgot-password, and widget escalations).</li>
        <li>AI model providers accessed through the Lovable AI Gateway for chat completions, embeddings, and optional speech features.</li>
        <li>Lovable Emails (transactional email delivery — used for human-handoff alerts from the widget, account emails, and early-access / contact form notifications sent to the operator).</li>
        <li>VirusTotal (file-hash lookup used to screen uploaded documents for known malware; only a SHA-256 hash of the file is sent, not the file itself).</li>
        <li>Sentry (application error and performance monitoring; scrubbed of PII and secrets before transmission).</li>
        <li>Have I Been Pwned (k-anonymity password-breach check at sign-up and password change; only a 5-character SHA-1 prefix is sent, never the password itself).</li>
      </UL>
      <P>
        We use these providers under their standard data-processing terms. A current
        list is available on request at{" "}
        <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>.
      </P>

      <H2>6. International transfers</H2>
      <P>
        DocuMind AI is operated from Pakistan and hosted on infrastructure that may
        process data outside the EEA / UK. Where we transfer personal data from the
        EEA or UK we rely on the European Commission's Standard Contractual Clauses
        or an equivalent lawful transfer mechanism through our sub-processors.
      </P>

      <H2>7. Retention</H2>
      <UL>
        <li>Account data — kept while your account is active and up to 90 days after deletion for backups and dispute resolution.</li>
        <li>Uploaded documents and embeddings — kept until you delete them from your workspace.</li>
        <li>Chat logs and leads — kept until you delete them or delete the workspace.</li>
        <li>Security logs — up to 12 months.</li>
      </UL>

      <H2>8. Your rights</H2>
      <P>
        If you are in the EEA, UK, or a similar jurisdiction you have rights of
        access, rectification, erasure, restriction, portability, and objection.
        Most of these can be exercised directly from your dashboard (delete
        documents, delete chats, delete account). For anything else, email{" "}
        <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>
        {" "}and we will respond within 30 days.
      </P>

      <H2>9. Cookies</H2>
      <P>
        The dashboard uses a small number of first-party cookies and local-storage
        entries strictly required to keep you signed in and remember your theme
        preference. We do not use third-party advertising cookies.
      </P>

      <H2>10. Children</H2>
      <P>The Service is not directed to children under 16 and we do not knowingly collect their data.</P>

      <H2>11. Changes</H2>
      <P>
        We may update this policy from time to time. Material changes will be
        announced in-app or by email at least 14 days before they take effect.
      </P>

      <H2>12. Contact</H2>
      <P>
        Questions or requests: <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>.
      </P>
    </LegalPage>
  );
}
