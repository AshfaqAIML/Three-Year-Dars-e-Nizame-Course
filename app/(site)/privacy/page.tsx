import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How this Dars-e-Nizami study platform handles data: browser-local study progress, the administrator session cookie, content delivery and what is never collected.",
};

/**
 * Privacy policy written against the platform's actual technical behaviour:
 * localStorage for progress, an HMAC-signed admin cookie, Cloudflare R2 for
 * PDF delivery, privacy-enhanced YouTube embeds, no analytics or tracking.
 */
export default function PrivacyPage() {
  return (
    <div>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Legal
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            Privacy policy
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            This policy describes, plainly and completely, what this platform
            stores and where — because the honest answer is: very little, and
            almost all of it stays on your own device.
          </p>
          <p className="mt-3 text-sm text-muted">Last updated: December 2026</p>
        </div>
      </section>

      <section className="mx-auto max-w-content space-y-10 px-4 py-14 sm:px-6">
        <PolicySection title="What this platform does not do">
          <p>
            There are no analytics, no advertising, no third-party trackers
            and no social plugins anywhere on this website. The platform does
            not collect names, email addresses, phone numbers or payment
            details — there is no account signup and nothing is sold. Server
            logs kept by the hosting provider exist only to serve the site.
          </p>
        </PolicySection>

        <PolicySection title="Study progress and Takrar notes — stored on your device">
          <p>
            Your reading position, completion status, revision status and
            Takrar notes are written first to your own browser&rsquo;s local
            storage, under keys this platform controls
            (<code className="rounded bg-surface-muted px-1.5 py-0.5 text-xs">dars-study-progress-v1</code>,
            <code className="rounded bg-surface-muted px-1.5 py-0.5 text-xs">dars-study-meta-v1</code> and
            <code className="rounded bg-surface-muted px-1.5 py-0.5 text-xs">dars-theme</code>).
            Clearing your browser storage removes this data from your device.
          </p>
          <p>
            When the administrator is signed in, study progress is also
            synchronised to the platform&rsquo;s versioned data store so it
            follows the administrator across devices. Study notes are never
            returned to a browser that is not signed in as the administrator.
          </p>
        </PolicySection>

        <PolicySection title="The administrator session cookie">
          <p>
            Signing in to the administration area sets a single,
            HMAC-signed, HTTP-only session cookie
            (<code className="rounded bg-surface-muted px-1.5 py-0.5 text-xs">dars_admin_session</code>)
            that expires after 24 hours. It contains only a role, an issue
            time, an expiry and a random value — no personal identifier. Sign
            out removes it immediately.
          </p>
        </PolicySection>

        <PolicySection title="Content delivery and embedded services">
          <p>
            PDFs are delivered from the platform&rsquo;s object storage on
            Cloudflare R2 — requesting a PDF reveals your IP address to
            Cloudflare as with any web request. Dars lecture playlists are
            embedded from YouTube&rsquo;s privacy-enhanced domain
            (youtube-nocookie.com), which does not set tracking cookies until
            you press play; from that point Google&rsquo;s own privacy terms
            apply to the video session.
          </p>
          <p>
            The website loads its three typefaces (Plus Jakarta Sans, Amiri,
            Noto Nastaliq Urdu) from Google Fonts, which receives the
            standard font request metadata. No other external service is
            contacted.
          </p>
        </PolicySection>

        <PolicySection title="Public curriculum data">
          <p>
            The curriculum itself — years, semesters, subjects, books,
            authors and resource availability — is published openly. The
            platform&rsquo;s public pages and public API expose this catalogue
            without any personal data. Anonymous visitors&rsquo; study state
            never leaves their browser.
          </p>
        </PolicySection>

        <PolicySection title="Your choices">
          <p>
            You can export your syllabus and progress data at any time from
            the library&rsquo;s backup section, and you can erase everything by
            clearing this site&rsquo;s storage in your browser settings. Because
            there is no account system, there is no profile to delete — the
            administrator may request removal of synchronised study data by
            opening an issue in the public project repository.
          </p>
        </PolicySection>

        <PolicySection title="Changes to this policy">
          <p>
            If the platform&rsquo;s behaviour changes, this page will be
            updated and the revision date above will change. The policy always
            describes the software as it actually works, not more and not
            less.
          </p>
        </PolicySection>
      </section>
    </div>
  );
}

function PolicySection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={title.replace(/[^a-zA-Z]+/g, "-").toLowerCase()}>
      <h2
        id={title.replace(/[^a-zA-Z]+/g, "-").toLowerCase()}
        className="text-xl font-bold text-foreground"
      >
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-base leading-relaxed text-muted">
        {children}
      </div>
    </section>
  );
}
