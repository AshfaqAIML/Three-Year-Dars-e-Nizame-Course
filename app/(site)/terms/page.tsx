import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "The terms for using this Dars-e-Nizami study platform: educational purpose, content ownership, accuracy disclaimers and acceptable use.",
};

/**
 * Terms of use. Grounded in the platform's real nature: a personal study
 * aid, classical texts owned by their authors/publishers, no certificate,
 * and no authority over religious questions.
 */
export default function TermsPage() {
  return (
    <div>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Legal
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            Terms of use
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            By using this website you accept the terms below. They are written
            to be read — plainly, without legal padding.
          </p>
          <p className="mt-3 text-sm text-muted">Last updated: December 2026</p>
        </div>
      </section>

      <section className="mx-auto max-w-content space-y-10 px-4 py-14 sm:px-6">
        <TermsBlock title="1. What this platform is">
          <p>
            A personal digital study environment for the classical Dars-e-Nizami
            curriculum in the Hanafi-Barelvi tradition. It presents the
            syllabus, reading tools, lecture links and revision aids. It is
            not a school, it enrolls no one, and it awards no certificate,
            degree or ijazah of any kind.
          </p>
        </TermsBlock>

        <TermsBlock title="2. A study aid, not scholarly authority">
          <p>
            The classical texts presented here belong to their authors and
            their publishers. Translations, summaries and study notes on this
            platform are aids for personal learning. For religious rulings
            (fiqh, aqeedah and beyond), the platform explicitly defers: consult
            qualified scholars — nothing on this site is a fatwa, and
            automated study tools never replace a teacher&rsquo;s judgment.
          </p>
        </TermsBlock>

        <TermsBlock title="3. Content and its sources">
          <p>
            Every PDF offered through the library is gathered from the
            verified public repositories named on the library page, and each
            book&rsquo;s entry names its recommended editions. The rights in
            those texts remain with their authors, publishers and the
            libraries that host them. If you are a rights holder and believe
            material is presented improperly, contact the project through the
            public repository and it will be addressed promptly.
          </p>
        </TermsBlock>

        <TermsBlock title="4. Acceptable use">
          <p>
            Use the platform for study, revision and personal scholarship. Do
            not attempt to break its security, overload its services, or
            misrepresent its content elsewhere. The administration tools are
            private to the platform&rsquo;s maintainer.
          </p>
        </TermsBlock>

        <TermsBlock title="5. Availability and changes">
          <p>
            The platform is offered as-is and as-available. Content is added
            progressively — a slot that is not yet available is shown as
            unavailable, and the platform does not promise timelines for
            adding material. Features may change, improve or be withdrawn as
            the project develops; the syllabus itself is versioned so your
            study record is never silently invalidated.
          </p>
        </TermsBlock>

        <TermsBlock title="6. Your data and other policies">
          <p>
            Your study state is yours: it lives in your browser unless you
            choose to sync it as the administrator. The details of storage,
            cookies and embedded services are set out in the privacy policy.
            Export tools on the library page let you take your data with you.
          </p>
        </TermsBlock>

        <TermsBlock title="7. Liability">
          <p>
            To the fullest extent permitted by law, the platform carries no
            warranty of fitness for any particular purpose and its maintainer
            accepts no liability for decisions made in reliance on its
            content. It is one study aid among the centuries-old tradition it
            serves — use it with teachers, libraries and scholarship.
          </p>
        </TermsBlock>
      </section>
    </div>
  );
}

function TermsBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={title.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}>
      <h2
        id={title.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}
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
