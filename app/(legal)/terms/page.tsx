import type { Metadata } from 'next'
import Link from 'next/link'
import { LEGAL_CONTACT_EMAIL, LEGAL_LAST_UPDATED, LEGAL_LAST_UPDATED_ISO } from '@/lib/legal'
import { LegalView } from '@/components/legal/legal-view'

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description: 'The terms for playing VoidLab, using an account, syncing progress, and appearing on the leaderboard.',
}

export default function TermsPage() {
  return (
    <LegalView active="terms">
      <header className="lg-head">
        <h1 id="legal-title" tabIndex={-1}>
          Terms &amp; Conditions
        </h1>
        <p className="lg-lead">
          The rules for playing VoidLab, using an account, and appearing on the leaderboard.
        </p>
        <p className="lg-date">
          Last updated: <time dateTime={LEGAL_LAST_UPDATED_ISO}>{LEGAL_LAST_UPDATED}</time>
        </p>
      </header>

      <section className="cut lg-summary" aria-labelledby="terms-short-title">
        <div className="in lg-summary-in">
          <h2 id="terms-short-title">In short</h2>
          <ul>
            <li>Play as a guest, or create an account to sync progress across devices.</li>
            <li>Use VoidLab fairly, keep your login secure, and don’t manipulate leaderboards or disrupt the service.</li>
            <li>The service is provided as it is. You can stop using VoidLab or delete your account at any time.</li>
          </ul>
        </div>
      </section>

      <section className="lg-sec" aria-labelledby="terms-agreement">
        <h2 id="terms-agreement">Agreement to these terms</h2>
        <p>
          These Terms &amp; Conditions (“Terms”) govern your use of VoidLab, including playing as a guest, creating an
          account, syncing progress, and using the leaderboard. By using VoidLab, you agree to these Terms and our{' '}
          <Link className="lg-link" href="/privacy">
            Privacy Policy
          </Link>
          . If you do not agree, do not use VoidLab.
        </p>
        <p>
          You may use VoidLab only if you can legally agree to these Terms in the country where you live. If you are a
          minor, you must have permission from a parent or guardian.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-service">
        <h2 id="terms-service">What VoidLab is</h2>
        <p>
          VoidLab is a browser-based platform with single-player games, daily challenges, statistics, and optional
          accounts. You can play without an account; guest progress is stored in your browser. If you create an account,
          you can sync finished rounds, stats, achievements, and your cloud sync setting across devices, and your username
          and best result for each game may appear on public leaderboards. Games are provided for entertainment.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-accounts">
        <h2 id="terms-accounts">Accounts and security</h2>
        <p>
          You must give accurate sign-in details when you create an account. You are responsible for keeping your password
          and sign-in methods secure and for activity under your account. Tell us promptly at{' '}
          <a className="lg-link" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
            {LEGAL_CONTACT_EMAIL}
          </a>{' '}
          if you believe someone else has accessed your account. You may delete your account at any time from Account
          settings.
        </p>
        <p>
          If Google sign-in is available, Google handles that sign-in step, and your use of Google is also governed by
          Google’s terms.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-use">
        <h2 id="terms-use">Acceptable use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>use VoidLab for unlawful, harmful, abusive, or infringing purposes;</li>
          <li>interfere with or disrupt VoidLab, its servers, or other players’ use;</li>
          <li>access another person’s account or try to bypass security or access controls;</li>
          <li>
            use bots, scripts, modified clients, cheats, or exploits to manipulate scores, stats, achievements, or
            leaderboards;
          </li>
          <li>probe, scan, scrape, or overload the service, or attempt to break encryption or authentication;</li>
          <li>
            choose a username that impersonates someone else, is offensive or unlawful, or contains another person’s
            private information.
          </li>
        </ul>
        <p>
          We may investigate suspected violations and remove offending content or suspend or terminate access when we
          reasonably believe these Terms have been broken. Nothing in these Terms prevents you from reporting a security
          issue in good faith or exercising rights protected by mandatory law.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-public">
        <h2 id="terms-public">Usernames, leaderboards, and submissions</h2>
        <p>
          Your username and leaderboard results are public. Choose a username that does not violate these Terms. We may
          hide or remove usernames or results that violate these Terms or that we reasonably believe were obtained
          unfairly. You keep ownership of anything you submit, but you give us permission to use, display, and store it as
          needed to operate VoidLab, such as showing your username and best result on a leaderboard.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-progress">
        <h2 id="terms-progress">Progress, sync, and data loss</h2>
        <p>
          VoidLab is local-first. Guest progress, saves, and preferences live in your browser, and clearing your browser
          data will remove them. Cloud sync is optional and depends on your connection and the availability of our
          providers. Runs in progress stay on the device where you started them. You can turn sync off in Account settings,
          export a local backup from Settings, and export a stats snapshot from Account. VoidLab is not a guaranteed
          backup service, so keep your own copy of anything important.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-deletion">
        <h2 id="terms-deletion">Account deletion</h2>
        <p>
          You can permanently delete your account from Account settings while signed in. Deleting your account removes
          your login, profile, synced rounds, stats, achievements, settings, and leaderboard entries, and cannot be undone.
          The browser also clears its account-specific cached copy and local rounds claimed by that account. Guest progress
          that was not linked to the account, plus other browser data on the device, stays until you clear it. If you
          cannot sign in but want your account deleted, email us at{' '}
          <a className="lg-link" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-availability">
        <h2 id="terms-availability">Availability and changes</h2>
        <p>
          We may change, suspend, or discontinue all or part of VoidLab at any time, including games, features, sync, or
          leaderboards. We do not guarantee that VoidLab will be uninterrupted, error-free, or available on any particular
          device.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-warranty">
        <h2 id="terms-warranty">Disclaimer of warranties</h2>
        <p>
          To the fullest extent permitted by law, VoidLab is provided “as is” and “as available”, without warranties of
          any kind, whether express or implied, including implied warranties of merchantability, fitness for a particular
          purpose, and non-infringement. We do not warrant that scores, stats, or leaderboard results will be accurate or
          preserved, or that defects will be fixed. Some places do not allow certain warranty exclusions, so some of these
          exclusions may not apply to you.
        </p>
        <p>Nothing in these Terms limits rights you have that cannot be excluded or limited by law.</p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-liability">
        <h2 id="terms-liability">Limitation of liability</h2>
        <p>
          To the fullest extent permitted by law, VoidLab and its operator will not be liable for indirect, incidental,
          special, consequential, or punitive damages, or for any loss of data, progress, scores, or profits, arising out
          of or related to your use of or inability to use VoidLab. Nothing in these Terms excludes or limits liability
          that cannot be excluded or limited by law.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-third-party">
        <h2 id="terms-third-party">Third-party services</h2>
        <p>
          VoidLab relies on third-party providers, including Supabase for authentication and database hosting, Vercel for
          website hosting, and Google for optional sign-in. Their services are governed by their own terms and privacy
          policies. To the extent permitted by law, we are not responsible for third-party services we do not control.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-termination">
        <h2 id="terms-termination">Termination</h2>
        <p>
          You may stop using VoidLab at any time and delete your account in Account settings. We may suspend or terminate
          your access if you materially or repeatedly violate these Terms, if required by law, or if needed to protect
          VoidLab or other players. Where reasonable, we will try to tell you why. Sections that by their nature should
          survive termination, such as disclaimers, limitations of liability, and general provisions, will survive.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-changes">
        <h2 id="terms-changes">Changes to these terms</h2>
        <p>
          We may update these Terms from time to time. When we do, we will update the date at the top. If the changes are
          significant, we will take reasonable steps to let account holders know. If you keep using VoidLab after updated
          Terms take effect, you accept the updated Terms.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-general">
        <h2 id="terms-general">General</h2>
        <p>
          If any part of these Terms is found unenforceable, the rest will remain in effect. A failure to enforce a
          provision is not a waiver. These Terms, together with the Privacy Policy, are the entire agreement between you
          and VoidLab about the service. These Terms do not limit any mandatory rights you have under the law of the
          country where you live.
        </p>
      </section>

      <section className="lg-sec" aria-labelledby="terms-contact">
        <h2 id="terms-contact">Contact</h2>
        <p>
          Questions about these Terms? Email{' '}
          <a className="lg-link" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>
    </LegalView>
  )
}
