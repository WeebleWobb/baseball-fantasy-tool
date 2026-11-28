import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, LegalList, LegalPage, LegalSection } from "@/components/legal-page";
import { APP_NAME, LEGAL_ENTITY } from "@/lib/constants";

export const metadata: Metadata = {
  title: `Terms of Service | ${APP_NAME}`,
};

export default function TermsOfServicePage() {
  return (
    <LegalPage title="Terms of Service" lastUpdated="November 28, 2026">
      <p>
        These terms govern your use of {APP_NAME} (&quot;the app&quot;), operated by{" "}
        {LEGAL_ENTITY}, a Pennsylvania limited liability company (&quot;we&quot;,
        &quot;us&quot;). By using the app you agree to these terms. If you do not agree,
        do not use the app.
      </p>

      <LegalSection title="What the app is">
        <p>
          The app is a free, read-only tool for researching MLB players and preparing
          for fantasy baseball drafts. It displays data from Yahoo Fantasy Sports
          using your Yahoo account. It is offered for personal, non-commercial use.
        </p>
      </LegalSection>

      <LegalSection title="Not affiliated with Yahoo">
        <p>
          The app is an independent product. It is not affiliated with, endorsed by,
          or sponsored by Yahoo, Major League Baseball, or any team. Fantasy data is
          provided by Yahoo Fantasy. Yahoo names and logos are trademarks of their
          owners. Your use of your Yahoo account remains subject to Yahoo&apos;s own
          terms.
        </p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>
          You sign in with your own Yahoo account and are responsible for activity
          under it. You must be at least 13 years old, and old enough to use Yahoo
          Fantasy Sports where you live.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>You agree not to:</p>
        <LegalList>
          <li>Scrape, bulk download, or automate requests to the app.</li>
          <li>Try to get around rate limits, security, or access controls.</li>
          <li>Resell, redistribute, or republish data obtained through the app.</li>
          <li>Use the app to break the law or Yahoo&apos;s terms.</li>
          <li>Interfere with the app or other people&apos;s use of it.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Availability">
        <p>
          The app depends on Yahoo&apos;s APIs, which Yahoo can change, limit, or shut
          off at any time. Data may be delayed, incomplete, or wrong. We may change,
          suspend, or discontinue the app, or any part of it, at any time without
          notice.
        </p>
      </LegalSection>

      <LegalSection title="No warranties">
        <p className="uppercase">
          The app is provided &quot;as is&quot; and &quot;as available&quot;, without
          warranties of any kind, express or implied, including warranties of
          merchantability, fitness for a particular purpose, accuracy, and
          non-infringement.
        </p>
        <p>
          Statistics and rankings are for informational and entertainment purposes
          only. Decisions you make in your fantasy leagues, including any involving
          entry fees or prizes, are your own.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p className="uppercase">
          To the fullest extent permitted by law, {LEGAL_ENTITY} and its members will
          not be liable for any indirect, incidental, special, consequential, or
          punitive damages, or for any loss of data, profits, or fantasy winnings,
          arising from your use of or inability to use the app. Our total liability
          for any claim relating to the app will not exceed fifty U.S. dollars
          (US$50).
        </p>
      </LegalSection>

      <LegalSection title="Indemnity">
        <p>
          You agree to defend and hold harmless {LEGAL_ENTITY} and its members from
          any claims, losses, and expenses, including reasonable attorneys&apos; fees,
          arising from your misuse of the app or your breach of these terms.
        </p>
      </LegalSection>

      <LegalSection title="Ending your use">
        <p>
          You can stop using the app at any time by signing out and removing its
          access in your Yahoo account settings. We may suspend or end your access
          if you break these terms.
        </p>
      </LegalSection>

      <LegalSection title="Governing law">
        <p>
          These terms are governed by the laws of the Commonwealth of Pennsylvania,
          without regard to its conflict of law rules. Any dispute will be resolved
          in the state or federal courts located in Pennsylvania, and you consent to
          their jurisdiction.
        </p>
      </LegalSection>

      <LegalSection title="Changes to these terms">
        <p>
          We may update these terms. When we do, we will update the date at the top
          of this page. Continuing to use the app after a change means you accept
          the updated terms.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          {LEGAL_ENTITY}: <ContactEmail />
        </p>
        <p>
          See also our{" "}
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy Policy
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
