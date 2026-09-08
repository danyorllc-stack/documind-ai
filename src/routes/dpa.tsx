import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, H2, P, UL, Note } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/dpa")({
  head: () => ({
    meta: [
      { title: "Data Processing Agreement — DocuMind AI" },
      { name: "description", content: "GDPR / UK GDPR Data Processing Agreement for DocuMind AI customers." },
      { property: "og:title", content: "Data Processing Agreement — DocuMind AI" },
      { property: "og:description", content: "GDPR / UK GDPR Data Processing Agreement for DocuMind AI customers." },
    ],
  }),
  component: DPAPage,
});

function DPAPage() {
  return (
    <LegalPage
      title="Data Processing Agreement"
      subtitle="For customers whose use of DocuMind AI involves processing personal data of individuals in the EEA, UK, or Switzerland."
      effective="11 July 2026"
    >
      <Note>
        This DPA forms part of the Terms of Service between the Customer
        ("Controller") and Muhammad Daniyal, operator of DocuMind AI
        ("Processor"). It applies automatically to Customers subject to GDPR or
        UK GDPR. A counter-signed copy is available on request at{" "}
        <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>.
      </Note>

      <H2>1. Roles</H2>
      <P>
        The Customer is the Controller of personal data submitted to the Service.
        DocuMind AI acts as Processor and processes personal data only on the
        Customer's documented instructions, which are the Terms of Service, this
        DPA, and the Customer's configuration of the Service.
      </P>

      <H2>2. Subject matter and duration</H2>
      <UL>
        <li>Subject matter: providing the DocuMind AI service.</li>
        <li>Duration: for as long as the Customer's account is active, plus the retention periods in section 7 of the Privacy Policy.</li>
        <li>Nature and purpose: hosting documents, generating embeddings, retrieving relevant chunks, generating AI answers, storing chats and leads.</li>
      </UL>

      <H2>3. Categories of data and data subjects</H2>
      <UL>
        <li>Data subjects: Customer's end users, website visitors, and staff who interact with the Service.</li>
        <li>Categories: identifiers (name, email, company, phone if provided), message content, uploaded documents, IP-based rate-limit signals, technical metadata.</li>
        <li>Special categories: none required by the Service; the Customer is responsible for not uploading special-category data unless it has a lawful basis.</li>
      </UL>

      <H2>4. Processor obligations</H2>
      <UL>
        <li>Process personal data only on documented instructions from the Controller.</li>
        <li>Ensure personnel with access are bound by confidentiality.</li>
        <li>Implement the technical and organisational measures described in our Security page.</li>
        <li>Assist the Controller in responding to data-subject requests where technically feasible.</li>
        <li>Notify the Controller without undue delay after becoming aware of a personal-data breach affecting Customer data.</li>
        <li>Delete or return Customer personal data at the end of the service, subject to the retention periods above and legal requirements.</li>
      </UL>

      <H2>5. Sub-processors</H2>
      <P>
        The Controller authorises the Processor to engage the sub-processors
        listed in the Privacy Policy (Lovable Cloud, Cloudflare including
        Turnstile bot-protection, AI model providers accessed via the Lovable
        AI Gateway, Lovable Emails for transactional email, VirusTotal for
        file-hash malware screening, Sentry for error and performance
        monitoring, and Have I Been Pwned for k-anonymous password-breach
        checks). The Processor will impose equivalent data-protection
        obligations on sub-processors and remains responsible for their
        performance. We will give at least 30 days' notice of any new
        sub-processor by email or in-app; the Controller may object on
        reasonable data-protection grounds.
      </P>

      <H2>6. International transfers</H2>
      <P>
        Where personal data is transferred from the EEA, UK, or Switzerland to a
        country without an adequacy decision, the parties rely on the European
        Commission's Standard Contractual Clauses (Module 2, Controller-to-Processor)
        and the UK IDTA / Addendum, incorporated by reference. Docking clause and
        governing-law selections default to Ireland for EU SCCs and England &amp;
        Wales for the UK Addendum.
      </P>

      <H2>7. Security</H2>
      <P>
        The Processor maintains the technical and organisational measures
        described on the <a href="/security" className="underline">Security page</a>,
        including encryption in transit, access controls, tenant isolation via
        row-level security, audit logging, and least-privilege secret management.
        Measures may evolve; the overall level of protection will not decrease.
      </P>

      <H2>8. Audits</H2>
      <P>
        On written request no more than once per year the Processor will provide
        reasonable information to demonstrate compliance with this DPA. Given the
        Processor's size, on-site audits are only performed where required by a
        supervisory authority and at the Controller's expense.
      </P>

      <H2>9. Liability</H2>
      <P>
        Liability under this DPA is subject to the limitations of liability in
        the Terms of Service, except where mandatory law provides otherwise.
      </P>

      <H2>10. Order of precedence</H2>
      <P>
        If there is a conflict between this DPA and the Terms of Service in
        relation to processing of personal data, this DPA prevails.
      </P>

      <H2>Contact</H2>
      <P>
        Data-protection contact: <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>.
      </P>
    </LegalPage>
  );
}
