import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, H2, P, UL, Note } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — DocuMind AI" },
      { name: "description", content: "Terms governing use of the DocuMind AI service." },
      { property: "og:title", content: "Terms of Service — DocuMind AI" },
      { property: "og:description", content: "Terms governing use of the DocuMind AI service." },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      subtitle="The rules for using DocuMind AI."
      effective="11 July 2026"
    >
      <Note>
        These Terms are between you ("Customer") and Muhammad Daniyal, operator
        of DocuMind AI, based in Pakistan ("we", "us"). By creating an account or
        using the Service you agree to these Terms.
      </Note>

      <H2>1. The Service</H2>
      <P>
        DocuMind AI lets you upload documents, generate embeddings, configure an AI
        assistant, and embed a chat widget on your website. Features and quotas
        depend on the plan you select.
      </P>

      <H2>2. Accounts</H2>
      <UL>
        <li>You must provide accurate information and keep your credentials confidential.</li>
        <li>You are responsible for activity on your account and for any users you invite.</li>
        <li>You must be at least 18 or the age of majority in your jurisdiction.</li>
      </UL>

      <H2>3. Your content</H2>
      <P>
        You retain all rights to documents, prompts, chats, and other content you
        upload ("Customer Content"). You grant us a limited licence to host,
        process, and display Customer Content solely to operate the Service for you.
        You represent that you have the rights necessary to upload the content and
        that it does not infringe third-party rights or applicable law.
      </P>

      <H2>4. Acceptable use</H2>
      <P>You will not, and will not allow others to:</P>
      <UL>
        <li>Upload malware, illegal content, or content you do not have rights to.</li>
        <li>Attempt to extract secrets, bypass rate limits, or attack the Service.</li>
        <li>Use the Service to generate content that violates law, harasses people, or facilitates fraud.</li>
        <li>Resell the Service or expose the widget on domains you do not control.</li>
      </UL>

      <H2>5. AI output</H2>
      <P>
        The AI generates answers based on your documents and general model
        knowledge. Output may be incomplete or incorrect. You are responsible for
        reviewing AI output before relying on it, especially for legal, medical,
        financial, or safety-critical decisions.
      </P>

      <H2>6. Fees and billing</H2>
      <UL>
        <li>Paid plans are billed in advance for the stated period.</li>
        <li>Fees are non-refundable except where required by law or stated in writing.</li>
        <li>We may change pricing with at least 30 days' notice for existing subscribers; changes take effect at the next renewal.</li>
        <li>Free plans may be rate-limited or suspended for abuse.</li>
      </UL>

      <H2>7. Refunds</H2>
      <P>
        If you cancel a paid plan you retain access until the end of the paid
        period. We may issue pro-rata refunds at our discretion where the Service
        was materially unavailable for reasons within our control.
      </P>

      <H2>8. Suspension and termination</H2>
      <P>
        We may suspend or terminate accounts that violate these Terms, threaten
        the Service, or fail to pay. You may terminate at any time from the
        dashboard; termination stops future billing but does not entitle you to a
        refund of amounts already paid unless stated otherwise.
      </P>
      <P>
        On termination we will delete Customer Content within 90 days, except where
        law requires longer retention.
      </P>

      <H2>9. Third-party services</H2>
      <P>
        The Service depends on third-party infrastructure and AI providers. Their
        availability and behaviour are outside our direct control. We select
        reputable providers but do not guarantee their services.
      </P>

      <H2>10. Warranty disclaimer</H2>
      <P>
        The Service is provided "as is" and "as available". To the maximum extent
        permitted by law we disclaim all warranties, express or implied, including
        merchantability, fitness for a particular purpose, and non-infringement.
        Statutory rights that cannot be excluded remain unaffected.
      </P>

      <H2>11. Limitation of liability</H2>
      <P>
        To the maximum extent permitted by law our total liability arising out of
        or relating to the Service in any 12-month period is limited to the amount
        you paid us for the Service in that period, or USD 100 if you are on a free
        plan. We are not liable for indirect, incidental, or consequential damages,
        loss of profits, or loss of data.
      </P>

      <H2>12. Indemnity</H2>
      <P>
        You will defend and indemnify us against claims arising from your Customer
        Content, your use of the Service in violation of these Terms, or your
        infringement of third-party rights.
      </P>

      <H2>13. Governing law</H2>
      <P>
        These Terms are governed by the laws of the Islamic Republic of Pakistan.
        Disputes will be resolved in the courts of Karachi, Pakistan, subject to
        any mandatory consumer-protection rights that apply where you live.
      </P>

      <H2>14. Changes</H2>
      <P>
        We may update these Terms. Material changes will be announced in-app or by
        email at least 14 days before they take effect. Continued use after the
        effective date means you accept the update.
      </P>

      <H2>15. Contact</H2>
      <P>
        <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>
      </P>
    </LegalPage>
  );
}
