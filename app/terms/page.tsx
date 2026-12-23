import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { HELPLINE_URL, OPERATOR_NAME, SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="23 December 2026">
      <p>
        By using Bridge at bridgetalk.online you agree to these terms with {OPERATOR_NAME}, who runs Bridge. Questions:{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>

      <h2>What Bridge is, and isn&apos;t</h2>
      <ul>
        <li>Bridge is an AI tool that helps people talk to each other. No human mediator reads or guides your conversation.</li>
        <li>It is not therapy, counselling, legal advice or medical advice, and it does not replace a professional.</li>
        <li>
          The AI can misunderstand, get things wrong or suggest something that doesn&apos;t fit. You decide what to send and
          what to do.
        </li>
        <li>Agreements or summaries written in Bridge are not legal documents.</li>
      </ul>

      <h2>Not for emergencies or abuse</h2>
      <p>
        Bridge is not a crisis service and nobody monitors it. If you are in danger, call your local emergency number. If you
        are afraid of the other person, please don&apos;t use Bridge to resolve things with them. You can find a free,
        confidential helpline at <a href={HELPLINE_URL} target="_blank" rel="noreferrer">findahelpline.com</a>.
      </p>

      <h2>Using it fairly</h2>
      <ul>
        <li>You must be 18 or older.</li>
        <li>Nobody may be forced or pressured to take part, and anyone may stop at any time.</li>
        <li>Don&apos;t threaten, harass, monitor or impersonate anyone, and don&apos;t enter a room that isn&apos;t yours.</li>
        <li>Don&apos;t share other people&apos;s private messages from Bridge to harm them.</li>
        <li>Don&apos;t attack, overload or copy the service.</li>
      </ul>
      <p>We may limit or remove rooms and accounts that break these rules.</p>

      <h2>Your content</h2>
      <p>
        What you write stays yours. You allow us to store and process it as needed to run and improve Bridge, as described
        in the <Link href="/privacy">privacy page</Link>.
      </p>

      <h2>Price</h2>
      <p>Bridge is free at the moment. If we add paid features, you will see the price before you decide to pay.</p>

      <h2>Availability and responsibility</h2>
      <p>
        Bridge is new and is provided as it is. It may change, make mistakes or be unavailable, so keep your own copy of
        anything important. As far as the law allows, we are not responsible for decisions people make based on a
        conversation in Bridge, or for indirect losses. Nothing here limits rights or responsibilities that the law
        doesn&apos;t allow to be limited, including your rights as a consumer.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. If a change matters, we will say so on the site and update the date above.</p>
    </LegalPage>
  );
}
