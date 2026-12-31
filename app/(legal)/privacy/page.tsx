import type { Metadata } from 'next'
import Link from 'next/link'
import { LEGAL_CONTACT_EMAIL, LEGAL_LAST_UPDATED, LEGAL_LAST_UPDATED_ISO } from '@/lib/legal'
import { LegalView } from '@/components/legal/legal-view'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How VoidLab handles your information when you play as a guest or use an account.',
}

export default function PrivacyPage() {
  return (
    <LegalView active="privacy">
      <header className="lg-head">
        <h1 id="legal-title" tabIndex={-1}>
          Privacy Policy
        </h1>
        <p className="lg-lead">
          How VoidLab handles your information when you play as a guest or use an account.
        </p>
        <p className="lg-date">
          Last updated: <time dateTime={LEGAL_LAST_UPDATED_ISO}>{LEGAL_LAST_UPDATED}</time>
        </p>
      </header>

      <section className="cut lg-summary" aria-labelledby="privacy-short-title">
        <div className="in lg-summary-in">
          <h2 id="privacy-short-title">In short</h2>
          <ul>
            <li>You can play without an account. Guest saves, stats, and preferences stay in your browser.</li>
            <li>
              If you create an account, we store your email, username, synced game stats, achievements, and sync setting with
              Supabase so they can follow you across devices.
            </li>
            <li>
              Your username and best result for each game appear on public leaderboards. You can delete your account and its synced data
              from Account settings.
            </li>
          </ul>
        </div>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-who">
        <h2 id="privacy-who">Who we are</h2>
        <p>
          VoidLab is a browser-based games platform. This policy explains what information VoidLab collects, why we use it,
          and the choices you have. In this policy, “VoidLab”, “we”, and “us” refer to the VoidLab project. For privacy
          questions or requests, email us at{' '}
          <a className="lg-link" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
        <p>
          By using VoidLab, you acknowledge this policy. Our{' '}
          <Link className="lg-link" href="/terms">
            Terms &amp; Conditions
          </Link>{' '}
          also apply.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-collect">
        <h2 id="privacy-collect">Information we collect</h2>

        <h3>Account information</h3>
        <p>
          If you create an account, we collect your email address, username, and account identifiers. Passwords are handled
          by Supabase Auth and stored in hashed form; we do not receive your plain-text password. If you choose to sign in
          with Google when that option is available, Google handles the sign-in and shares basic account details such as
          your email address and profile information with Supabase Auth. Supabase Auth also stores account timestamps and whether
          your email is verified.
        </p>

        <h3>Gameplay and statistics</h3>
        <p>
          When you are signed in and cloud sync is on, finished rounds are uploaded to your account. A round includes the
          game, outcome, mode, score, duration, when it ended, a randomly generated session ID, and game-specific details
          needed for stats and achievements. We also store aggregated legacy stats if guest progress from a device is
          linked to your account, unlocked achievements, and your sync setting. Runs in progress stay in your browser.
        </p>

        <h3>Leaderboard information</h3>
        <p>
          Leaderboards are calculated from synced rounds. Your username and best result for each game, along with related
          figures such as your place and percentile, are shown publicly to anyone who opens the Leaderboard. Your email
          address and account ID are not shown there. If you have not synced any rounds, you will not appear on a
          leaderboard.
        </p>

        <h3>Local browser storage</h3>
        <p>
          VoidLab saves data in your browser’s localStorage under keys that start with “voidlab:”. This includes game saves
          and runs in progress, display and gameplay preferences, recorded play history and local stats, a random device
          ID, the account that first linked guest progress on this device, a frozen snapshot of pre-account stats, and a
          cached copy of synced account data and import status. This storage is what lets guest mode and offline stats
          work.
        </p>

        <h3>Authentication cookies</h3>
        <p>
          When you sign in, Supabase Auth stores session cookies in your browser so you stay signed in and your session can
          be refreshed securely. These cookies are required for authentication. VoidLab does not use advertising cookies.
        </p>

        <h3>Technical data</h3>
        <p>
          Like most websites, our hosting and infrastructure providers may process standard technical information such as
          your IP address, browser type and user agent, timestamps, and requested URLs to deliver and secure the service.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-use">
        <h2 id="privacy-use">How we use information</h2>
        <ul>
          <li>To create and secure your account, sign you in, verify your email, and support password resets.</li>
          <li>To save game progress on your device and, when sync is on, across your devices.</li>
          <li>To calculate statistics, achievements, and public leaderboard standings.</li>
          <li>
            To link guest progress on a device to your account when you sign in. If that device’s guest progress is already
            linked to another account, we ask before linking it to yours.
          </li>
          <li>To keep VoidLab reliable and help prevent abuse, fraud, or cheating.</li>
          <li>To respond to support and privacy requests.</li>
        </ul>
        <p>
          We do not sell your personal information. VoidLab has no advertising, analytics, or third-party tracking scripts.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-basis">
        <h2 id="privacy-basis">Legal bases</h2>
        <p>
          Where data protection law requires a legal basis, we process account and synced gameplay data to provide the
          service you asked for, and technical and security data for our legitimate interests in running and protecting
          VoidLab. If we rely on your consent for a processing activity, you can withdraw it at any time by changing your
          settings or deleting your account.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-sharing">
        <h2 id="privacy-sharing">Sharing and service providers</h2>
        <p>We share data only as needed to run VoidLab:</p>
        <ul>
          <li>
            <strong>Supabase</strong> provides authentication and database hosting. Account data, synced gameplay data, and
            leaderboard data are stored in our Supabase project.
          </li>
          <li>
            <strong>Vercel</strong> hosts and delivers the VoidLab website.
          </li>
          <li>
            <strong>Google</strong> handles the sign-in step if Google sign-in is available and you choose to use it.
          </li>
        </ul>
        <p>
          We may also disclose information if required by law or if necessary to protect the safety, rights, or security of
          VoidLab, our players, or the public.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-retention">
        <h2 id="privacy-retention">Retention and deletion</h2>
        <p>
          We keep account and synced gameplay data while your account exists. When you delete your account from Account
          settings while signed in, VoidLab permanently deletes the account and the data tied to it: your login, profile
          and username, synced rounds, leaderboard entries, imported legacy stats and import receipts, achievements, and
          account settings. This cannot be undone.
        </p>
        <p>
          Deletion also clears account-specific data in the browser where you delete the account: the cached synced copy,
          import records, local rounds claimed by that account, and the device-owner marker if it points to that account.
          Guest progress that was not linked to the account, game saves, preferences, and other browser data stay on the
          device until you clear them in Settings or your browser. Server and provider logs created by hosting may be kept
          for a limited period under the providers’ policies.
        </p>
        <p>
          If you cannot sign in but want your account deleted, email us at{' '}
          <a className="lg-link" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-choices">
        <h2 id="privacy-choices">Your choices and rights</h2>
        <ul>
          <li>Change your username or password in Account settings.</li>
          <li>
            Turn cloud sync on or off in Account settings. Turning it off keeps new rounds in this browser; existing
            synced data stays in your account.
          </li>
          <li>Export a local backup of saved data from Settings, or a JSON snapshot of your stats from Account.</li>
          <li>Delete your account and its synced data in Account settings.</li>
          <li>Clear local browser data in Settings or through your browser. Clearing it removes guest progress on that device.</li>
          <li>
            Depending on where you live, you may have rights to access, correct, delete, restrict, or object to processing
            of your information, or to data portability. Contact us to make a request. You may also contact your local
            data protection authority.
          </li>
        </ul>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-security">
        <h2 id="privacy-security">Security</h2>
        <p>
          We use Supabase Auth for authentication, row-level security on account tables, and restricted database functions
          for features like public leaderboard reads and account deletion. No method of storage or transmission is
          completely secure, so we cannot guarantee absolute security.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-children">
        <h2 id="privacy-children">Children’s privacy</h2>
        <p>
          VoidLab is a general-audience service and is not directed to children. If you are a minor, use VoidLab only with
          permission from a parent or guardian. If you believe a child has created an account without the required
          permission, contact us and we will delete it.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-international">
        <h2 id="privacy-international">International processing</h2>
        <p>
          Our providers, including Supabase and Vercel, may store or process data in countries other than the one where you
          live. We rely on the safeguards those providers make available where required by law.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-changes">
        <h2 id="privacy-changes">Changes to this policy</h2>
        <p>
          We may update this policy as VoidLab changes. When we do, we will update the date at the top. If changes are
          significant, we will take reasonable steps to let account holders know.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="privacy-contact">
        <h2 id="privacy-contact">Contact</h2>
        <p>
          Questions or requests about privacy? Email{' '}
          <a className="lg-link" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>
    </LegalView>
  )
}
