import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, H2, P, UL, Note } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/nda")({
  head: () => ({
    meta: [
      { title: "Mutual NDA — DocuMind AI" },
      { name: "description", content: "Mutual non-disclosure agreement template for evaluations and commercial discussions with DocuMind AI." },
      { property: "og:title", content: "Mutual NDA — DocuMind AI" },
      { property: "og:description", content: "Mutual non-disclosure agreement template for evaluations and commercial discussions with DocuMind AI." },
    ],
  }),
  component: NDAPage,
});

function NDAPage() {
  return (
    <LegalPage
      title="Mutual Non-Disclosure Agreement"
      subtitle="Template NDA used for evaluations, pilots, and commercial discussions. Countersign by email to bring it into effect."
      effective="11 July 2026"
    >
      <Note>
        This is a mutual NDA template. To execute it, email a signed copy to{" "}
        <a className="underline" href="mailto:daniyal@agenticcore.tech">daniyal@agenticcore.tech</a>
        {" "}with the Customer party details filled in. We will countersign and return
        it. A Word / PDF version can be provided on request.
      </Note>

      <H2>Parties</H2>
      <UL>
        <li><strong>DocuMind AI</strong> — Muhammad Daniyal, an independent operator based in Pakistan, contact daniyal@agenticcore.tech.</li>
        <li><strong>Counterparty</strong> — the individual or company identified in the covering email or order form.</li>
      </UL>
      <P>Each party may act as Discloser or Recipient.</P>

      <H2>1. Purpose</H2>
      <P>
        To evaluate and discuss a potential or existing commercial relationship
        involving DocuMind AI's service ("Purpose").
      </P>

      <H2>2. Confidential Information</H2>
      <P>
        "Confidential Information" means non-public information disclosed by one
        party to the other, in any form, that is marked confidential or that a
        reasonable person would understand to be confidential given the nature of
        the information and the circumstances of disclosure. It includes business
        plans, customer lists, pricing, roadmap, source code, security details,
        and documents shared for evaluation.
      </P>
      <P>Confidential Information does not include information that:</P>
      <UL>
        <li>is or becomes public without breach of this NDA;</li>
        <li>the Recipient already lawfully knew without a duty of confidence;</li>
        <li>the Recipient lawfully receives from a third party without a duty of confidence;</li>
        <li>the Recipient independently develops without use of the Discloser's Confidential Information.</li>
      </UL>

      <H2>3. Obligations</H2>
      <UL>
        <li>Use Confidential Information only for the Purpose.</li>
        <li>Protect it with at least the same care as own confidential information, and no less than reasonable care.</li>
        <li>Disclose it only to employees, contractors, and advisors who need it for the Purpose and are bound by confidentiality obligations at least as protective as this NDA.</li>
        <li>Not reverse-engineer, decompile, or attempt to derive source code from anything shared, except to the extent applicable law prohibits such restriction.</li>
      </UL>

      <H2>4. Compelled disclosure</H2>
      <P>
        If the Recipient is required by law or court order to disclose Confidential
        Information, it will, where legally permitted, give the Discloser prompt
        notice so the Discloser can seek a protective order, and will disclose only
        what is legally required.
      </P>

      <H2>5. Term</H2>
      <P>
        This NDA starts on the date the counterparty first signs or accepts it and
        continues for two (2) years. Confidentiality obligations for information
        disclosed during the term survive for a further three (3) years after
        termination, and for trade secrets for as long as they remain trade secrets.
      </P>

      <H2>6. Return or destruction</H2>
      <P>
        On written request or at the end of the term, the Recipient will return
        or destroy Confidential Information in its possession, except copies held
        in routine backups or required to be retained by law, which remain subject
        to this NDA until deleted.
      </P>

      <H2>7. No licence, no obligation</H2>
      <P>
        Nothing in this NDA grants any licence to intellectual property or
        obligates either party to enter into any further agreement or purchase.
      </P>

      <H2>8. No warranty</H2>
      <P>
        Confidential Information is provided "as is". Neither party makes any
        warranty about accuracy or completeness.
      </P>

      <H2>9. Remedies</H2>
      <P>
        Money damages may not be sufficient for a breach of this NDA and the
        Discloser may seek injunctive relief in addition to any other remedies.
      </P>

      <H2>10. Governing law</H2>
      <P>
        This NDA is governed by the laws of the Islamic Republic of Pakistan and
        the parties submit to the exclusive jurisdiction of the courts of Karachi,
        Pakistan, unless otherwise agreed in writing.
      </P>

      <H2>11. Entire agreement</H2>
      <P>
        This NDA is the entire agreement between the parties on confidentiality
        for the Purpose and supersedes prior discussions on the same subject.
      </P>

      <H2>Signatures</H2>
      <P>
        DocuMind AI: Muhammad Daniyal — signed on countersignature by email.
      </P>
      <P>Counterparty: __________________________ &nbsp; Date: ____________</P>
    </LegalPage>
  );
}
