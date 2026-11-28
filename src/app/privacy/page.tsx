import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, LegalList, LegalPage, LegalSection } from "@/components/legal-page";
import { APP_NAME, LEGAL_ENTITY } from "@/lib/constants";

export const metadata: Metadata = {
  title: `Privacy Policy | ${APP_NAME}`,
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPage title="Privacy Policy" lastUpdated="November 28, 2026">
      <p>
        This policy explains what information {APP_NAME} (&quot;the app&quot;) handles,
        where it is kept, and how long. The app is operated by {LEGAL_ENTITY}, a
        Pennsylvania limited liability company (&quot;we&quot;, &quot;us&quot;). The app is
        a read-only tool for researching MLB players and preparing for fantasy
        baseball drafts using data from Yahoo Fantasy Sports.
      </p>

      <LegalSection title="Signing in with Yahoo">
        <p>
          You sign in with your Yahoo account through Yahoo&apos;s OAuth service. You
          enter your password on Yahoo&apos;s site, never on ours, and we never see it.
          The app requests two permissions: basic sign-in identity (OpenID) and
          read-only access to your Yahoo Fantasy Sports data. The app cannot change
          anything in your Yahoo account or fantasy leagues.
        </p>
      </LegalSection>

      <LegalSection title="Information we handle">
        <LegalList>
          <li>
            <strong>Yahoo profile:</strong> your display name and profile image, used
            to greet you and show your avatar.
          </li>
          <li>
            <strong>Yahoo Fantasy data:</strong> MLB player information and statistics
            requested from Yahoo while you use the app.
          </li>
          <li>
            <strong>Sign-in tokens:</strong> the access and refresh tokens Yahoo issues
            so the app can request data on your behalf.
          </li>
          <li>
            <strong>Your preferences:</strong> your draft list, selected player filter,
            season, and time period.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Where it is stored and for how long">
        <p>We do not operate a database. Nothing from Yahoo is stored on our servers.</p>
        <LegalList>
          <li>
            <strong>Session cookie:</strong> your Yahoo tokens are kept in an encrypted
            session cookie in your browser. It expires after 30 days. Signing out
            deletes it and asks Yahoo to revoke the access token.
          </li>
          <li>
            <strong>Browser memory:</strong> player data fetched from Yahoo is cached
            in your browser&apos;s memory for up to one day to keep the app fast. It is
            cleared when you reload or close the page.
          </li>
          <li>
            <strong>Browser local storage:</strong> your draft list and filter
            preferences are saved in your browser&apos;s local storage so they survive a
            reload. They contain player names and IDs, not your Yahoo account data.
            They stay on your device until you clear your browser data.
          </li>
          <li>
            <strong>Server requests:</strong> requests to Yahoo pass through our server
            so your tokens are not exposed to other sites. The responses are passed to
            your browser and are not saved.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Sharing">
        <p>
          We do not sell, rent, or share your information. We do not use analytics,
          advertising, or tracking scripts. The only parties involved in running the
          app are:
        </p>
        <LegalList>
          <li>
            <strong>Yahoo</strong>, which provides sign-in and fantasy data under its
            own{" "}
            <a
              href="https://legal.yahoo.com/us/en/yahoo/privacy/index.html"
              className="underline underline-offset-4"
            >
              privacy policy
            </a>
            .
          </li>
          <li>
            <strong>Vercel</strong>, which hosts the app and keeps standard request
            logs such as IP address, browser type, and pages requested.
          </li>
        </LegalList>
        <p>We may disclose information if required by law.</p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          The app uses only the cookies needed to keep you signed in. It does not use
          advertising or analytics cookies.
        </p>
      </LegalSection>

      <LegalSection title="Your choices">
        <LegalList>
          <li>Sign out at any time to delete your session cookie and revoke access.</li>
          <li>
            Remove the app&apos;s access from your Yahoo account settings under connected
            apps.
          </li>
          <li>Clear your browser&apos;s site data to remove your draft list and preferences.</li>
          <li>Email us with any question or request about your information.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          The app is not directed to children under 13, and we do not knowingly
          collect information from them.
        </p>
      </LegalSection>

      <LegalSection title="Changes to this policy">
        <p>
          If we change this policy we will update the date at the top of this page.
          Significant changes will be noted in the app.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          {LEGAL_ENTITY}: <ContactEmail />
        </p>
        <p>
          See also our{" "}
          <Link href="/terms" className="underline underline-offset-4">
            Terms of Service
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
