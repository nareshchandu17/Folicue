import React from 'react';
import { ArrowLeft, ShieldCheck, FileText, RefreshCw, Cookie, Building2, Trash2, Mail, Scale, Users } from 'lucide-react';

export type LegalPageId = 'privacy' | 'terms' | 'refund-policy' | 'cookie-policy' | 'about' | 'community-guidelines';

interface LegalPagesProps {
  page: LegalPageId;
  onSelectPage: (page: LegalPageId) => void;
  onBack: () => void;
  onOpenCookieSettings?: () => void;
  onOpenDataDeletion?: () => void;
}

const LEGAL_TABS: { id: LegalPageId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'privacy', label: 'Privacy Policy', icon: ShieldCheck },
  { id: 'terms', label: 'Terms & Conditions', icon: FileText },
  { id: 'refund-policy', label: 'Refund & Cancellation Policy', icon: RefreshCw },
  { id: 'cookie-policy', label: 'Cookie Policy', icon: Cookie },
  { id: 'community-guidelines', label: 'Community Guidelines', icon: Users },
  { id: 'about', label: 'Contact Us & Licenses', icon: Building2 },
];

export const LegalPages: React.FC<LegalPagesProps> = ({
  page,
  onSelectPage,
  onBack,
  onOpenCookieSettings,
  onOpenDataDeletion,
}) => {
  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text-primary)] font-ui">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/50 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Folicue</span>
          </button>

          <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
            Last updated: December 18, 2026
          </span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
        {/* Tab Navigation */}
        <nav aria-label="Legal and compliance pages" className="flex flex-wrap gap-2">
          {LEGAL_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = page === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectPage(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--surface)] border-[var(--primary)]'
                    : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Document Surface */}
        <article className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 sm:p-10 space-y-8">
          {page === 'privacy' && (
            <>
              <header className="space-y-2 border-b border-[var(--border)] pb-6">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--primary)] font-semibold">
                  Privacy &amp; Data Protection
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
                  Privacy Policy
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
                  This Privacy Policy explains how Folicue (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;) collects,
                  uses, stores, and deletes your personal information when you use our plant care web application.
                </p>
              </header>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  1. Information We Collect
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                  <li>
                    <strong className="text-[var(--text-primary)]">Account &amp; Profile Details:</strong> Your email
                    address, display name, profile photo URL, and optional care preferences (city, experience level)
                    when you sign up or edit your profile.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Plant Photos &amp; Care History:</strong> Images you
                    upload for plant identification or disease checks, saved plant names/nicknames, watering schedules,
                    care planner events, and Ask Sage chat messages.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Community Content:</strong> Posts, replies, and
                    feedback you voluntarily publish in the Folicue Community.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Notification Tokens:</strong> Firebase Cloud
                    Messaging (FCM) device tokens, collected <em>only</em> if you explicitly enable push reminders.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Payment &amp; Billing Metadata:</strong> Subscription
                    plan status, Razorpay order/payment IDs, and optional business name/GSTIN for Nursery invoices.
                    Folicue never stores raw card numbers, CVVs, or UPI PINs.
                  </li>
                </ul>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  2. Third-Party Services &amp; Data Processors
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  We only share the minimum data required for each feature to function:
                </p>
                <div className="overflow-x-auto rounded-[var(--radius-component)] border border-[var(--border)]">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                      <tr>
                        <th className="p-3.5 font-semibold text-[var(--text-primary)]">Service</th>
                        <th className="p-3.5 font-semibold text-[var(--text-primary)]">Purpose</th>
                        <th className="p-3.5 font-semibold text-[var(--text-primary)]">Data Received</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)] text-[var(--text-secondary)]">
                      <tr>
                        <td className="p-3.5 font-medium text-[var(--text-primary)]">Firebase Authentication</td>
                        <td className="p-3.5">Account sign-in &amp; session security</td>
                        <td className="p-3.5">Email address, display name, auth tokens</td>
                      </tr>
                      <tr>
                        <td className="p-3.5 font-medium text-[var(--text-primary)]">Cloud Firestore &amp; Firebase Admin</td>
                        <td className="p-3.5">Database storage &amp; server verification</td>
                        <td className="p-3.5">Profile, plants, care logs, chats, community posts, plan status</td>
                      </tr>
                      <tr>
                        <td className="p-3.5 font-medium text-[var(--text-primary)]">Firebase Cloud Messaging (FCM)</td>
                        <td className="p-3.5">Care &amp; watering push reminders</td>
                        <td className="p-3.5">Device push token (only if enabled)</td>
                      </tr>
                      <tr>
                        <td className="p-3.5 font-medium text-[var(--text-primary)]">Google Generative AI (Gemini API)</td>
                        <td className="p-3.5">AI plant ID, disease checks &amp; Sage chat</td>
                        <td className="p-3.5">Uploaded leaf photos &amp; plant care prompts (server-side)</td>
                      </tr>
                      <tr>
                        <td className="p-3.5 font-medium text-[var(--text-primary)]">OpenWeatherMap</td>
                        <td className="p-3.5">Local weather &amp; humidity care tips</td>
                        <td className="p-3.5">Selected city name or coordinates (only when requested)</td>
                      </tr>
                      <tr>
                        <td className="p-3.5 font-medium text-[var(--text-primary)]">Razorpay</td>
                        <td className="p-3.5">Subscription checkout &amp; invoices</td>
                        <td className="p-3.5">Order amount, billing email/phone, payment ID, optional GSTIN</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  3. On-Demand Permissions
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Folicue never requests your camera, photo gallery, precise location, microphone, or push
                  notifications until you actively trigger a feature that requires them (such as clicking &ldquo;Take
                  Photo&rdquo;, &ldquo;Use my location&rdquo;, or &ldquo;Enable Push Reminders&rdquo;).
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  4. Data Deletion &amp; Retention
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  You can delete your account and erase your personal data (Firebase Auth account, Firestore profile,
                  saved plants, uploaded images stored in your garden, chat history, reminders, and FCM tokens) at any
                  time from <strong>Profile &rarr; Data &amp; Privacy</strong>, or by emailing{' '}
                  <a href="mailto:support@folicue.com" className="text-[var(--primary)] underline">
                    support@folicue.com
                  </a>
                  . Payment transaction IDs and GST invoices are retained only as required by applicable Indian tax and
                  accounting laws.
                </p>
                {onOpenDataDeletion && (
                  <button
                    type="button"
                    onClick={onOpenDataDeletion}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] hover:border-rose-300 hover:bg-rose-50 text-xs font-semibold text-[var(--text-primary)] hover:text-rose-700 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Go to Account &amp; Data Deletion</span>
                  </button>
                )}
              </section>
            </>
          )}

          {page === 'terms' && (
            <>
              <header className="space-y-2 border-b border-[var(--border)] pb-6">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--primary)] font-semibold">
                  Service Agreement
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
                  Terms &amp; Conditions
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
                  By accessing or using Folicue, you agree to these Terms &amp; Conditions. Please read them carefully.
                </p>
              </header>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  1. Acceptable Use &amp; Account Responsibilities
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  You are responsible for keeping your account credentials secure and for all activity under your
                  account. You agree not to abuse scan quotas, automate scraping, probe or bypass security controls, or
                  upload illegal, harmful, or non-plant spam content.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  2. AI Guidance Disclaimer &amp; Limitations
                </h2>
                <div className="p-4 rounded-[var(--radius-component)] bg-[var(--warning-bg)] border border-amber-200 text-sm text-[var(--text-primary)] leading-relaxed">
                  <strong>Important:</strong> Folicue&rsquo;s plant identification, disease checks, and Ask Sage
                  suggestions are AI-generated informational guidance only. They are not guaranteed to be 100% accurate
                  and do not replace professional horticultural, agricultural, or veterinary advice—especially regarding
                  plant toxicity to pets or humans, or edible foraging.
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  3. Content Ownership &amp; Community Rules
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  You retain ownership of all plant photos and community posts you upload. By posting in the public
                  Community, you grant Folicue a non-exclusive license to display your post within the service. Harassment,
                  spam, impersonation, or commercial solicitation in community threads may result in content removal or
                  account suspension.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  4. Service Availability &amp; Governing Law
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  We strive for high uptime but do not guarantee uninterrupted access. These terms are governed by the
                  laws of India, with disputes subject to the jurisdiction of courts in Andhra Pradesh, India.
                </p>
              </section>
            </>
          )}

          {page === 'refund-policy' && (
            <>
              <header className="space-y-2 border-b border-[var(--border)] pb-6">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--primary)] font-semibold">
                  Billing &amp; Subscriptions
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
                  Refund &amp; Cancellation Policy
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
                  Transparent pricing, 1-click cancellation, and straightforward refund rules for Grower and Nursery plans.
                </p>
              </header>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  1. Plan Pricing &amp; Taxes
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  The Seed plan is free forever. Paid plans (Grower at ₹199/month or ₹2,249/year, and Nursery at
                  ₹1,299/month or ₹11,688/year) display the full payable amount inclusive of applicable taxes before you
                  confirm payment in Razorpay.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  2. Cancellation
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  You may cancel your subscription at any time from your Billing Settings without contacting support.
                  Your paid features remain active until the end of your current billing cycle, and no further renewal
                  charges will be made.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  3. Refund Eligibility &amp; Timeline
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                  <li>
                    <strong className="text-[var(--text-primary)]">Duplicate or Failed Activation:</strong> If you were
                    charged twice or your plan did not activate due to a technical error, we issue a 100% refund.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">7-Day First-Purchase Guarantee:</strong> New
                    subscribers may request a full refund within 7 days of their first paid charge by emailing{' '}
                    <a href="mailto:support@folicue.com" className="text-[var(--primary)] underline">
                      support@folicue.com
                    </a>{' '}
                    with their Razorpay Order ID.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Processing Time:</strong> Approved refunds are
                    initiated via Razorpay to your original payment method within 2 business days and typically settle in
                    5&ndash;7 business days depending on your bank or UPI provider.
                  </li>
                </ul>
              </section>
            </>
          )}

          {page === 'cookie-policy' && (
            <>
              <header className="space-y-2 border-b border-[var(--border)] pb-6">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--primary)] font-semibold">
                  Browser Storage &amp; Telemetry
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
                  Cookie &amp; Storage Policy
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
                  Folicue minimizes browser tracking. Here is an exact list of what we store in your browser and why.
                </p>
              </header>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  1. Strictly Necessary Storage
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Firebase Authentication uses browser IndexedDB and local storage to keep you signed in securely across
                  page refreshes. We also store your consent choice (<code>folicue_cookie_consent</code>) and
                  lightweight UI preferences (such as sidebar state).
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  2. Optional Analytics
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Folicue does <strong>not</strong> use third-party advertising cookies or cross-site ad trackers.
                  Privacy-friendly aggregated page performance metrics (Vercel Analytics) are loaded only if you choose
                  &ldquo;Accept All&rdquo; in our consent banner.
                </p>
                {onOpenCookieSettings && (
                  <button
                    type="button"
                    onClick={onOpenCookieSettings}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--primary)] text-[var(--surface)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Cookie className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Update Cookie Preferences</span>
                  </button>
                )}
              </section>
            </>
          )}

          {page === 'community-guidelines' && (
            <>
              <header className="space-y-2 border-b border-[var(--border)] pb-6">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--primary)] font-semibold">
                  Community Sanctuary
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
                  Community Guidelines
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
                  Folicue&rsquo;s Community Sanctuary is a welcoming space for real plant owners to share honest
                  experiences, recovery logs, and care tips.
                </p>
              </header>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  1. Respectful &amp; Genuine Contributions
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                  <li>Share only genuine plant photos, real care experiences, and honest feedback.</li>
                  <li>Do not post spam, affiliate/promotional links, abusive language, or fabricated reviews.</li>
                  <li>Do not give medical, veterinary, or wild-plant edibility guarantees.</li>
                </ul>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  2. Reporting, Moderation &amp; Content Removal Requests
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  You can report any post or comment directly inside Community Sanctuary using the flag/report control.
                  Moderators review flagged items promptly. To request removal of content infringing your rights or
                  privacy, email{' '}
                  <a href="mailto:grievance@folicue.com" className="text-[var(--primary)] underline">
                    grievance@folicue.com
                  </a>{' '}
                  with the post link or title; requests are acknowledged within 48 hours.
                </p>
              </section>
            </>
          )}

          {page === 'about' && (
            <>
              <header className="space-y-2 border-b border-[var(--border)] pb-6">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--primary)] font-semibold">
                  Operator &amp; Compliance
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
                  Business Details &amp; Asset Licenses
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
                  Official operator contact information, grievance redressal, and third-party font and media licenses.
                </p>
              </header>

              <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-5 rounded-[var(--radius-component)] bg-[var(--surface-muted)] border border-[var(--border)] space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--primary)] font-semibold">
                    <Building2 className="w-4 h-4" aria-hidden="true" />
                    <span>Operator Information</span>
                  </div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Folicue Botanical Technologies
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Operated by Chandu Naresh<br />
                    Bhimavaram, West Godavari District<br />
                    Andhra Pradesh 534201, India
                  </p>
                </div>

                <div className="p-5 rounded-[var(--radius-component)] bg-[var(--surface-muted)] border border-[var(--border)] space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--primary)] font-semibold">
                    <Mail className="w-4 h-4" aria-hidden="true" />
                    <span>Support &amp; Grievance Contact</span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    <strong className="text-[var(--text-primary)]">Customer Support:</strong>{' '}
                    <a href="mailto:support@folicue.com" className="text-[var(--primary)] underline">
                      support@folicue.com
                    </a>
                    <br />
                    <strong className="text-[var(--text-primary)]">Grievance Officer:</strong> Chandu Naresh (
                    <a href="mailto:grievance@folicue.com" className="text-[var(--primary)] underline">
                      grievance@folicue.com
                    </a>
                    )<br />
                    Response SLA: Acknowledged within 48 hours, resolved within 30 days.
                  </p>
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    Font, Icon &amp; Image Licenses
                  </h2>
                </div>
                <ul className="list-disc pl-5 space-y-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                  <li>
                    <strong className="text-[var(--text-primary)]">Typography:</strong> Instrument Serif, Plus Jakarta
                    Sans, and Geist Mono are licensed under the SIL Open Font License 1.1.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Icons:</strong> UI icons are provided by{' '}
                    <code>lucide-react</code> under the ISC License.
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Photography &amp; Illustrations:</strong> Editorial
                    specimen illustrations are original Folicue SVGs. Plant reference photography is sourced under the
                    Unsplash License or uploaded directly by users.
                  </li>
                </ul>
              </section>
            </>
          )}
        </article>
      </main>
    </div>
  );
};
