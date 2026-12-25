import type { Metadata } from "next";
import { Bug, ExternalLink, Github, Lightbulb, ShieldQuestion } from "lucide-react";
import { CONTACT_REPO_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "How to reach the Dars-e-Nizami platform: report a content issue, suggest a correction, or ask a question about the curriculum.",
};

/**
 * Contact page. The platform publishes no email address — the project's
 * public repository is the verifiable channel, stated plainly.
 */
export default function ContactPage() {
  return (
    <div>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Contact
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            Get in touch
          </h1>
          <p className="mt-3 font-urdu text-lg leading-[2.2] text-muted" dir="rtl" lang="ur">
            رابطے کا طریقہ
          </p>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            This platform is maintained as a personal scholarly project, and the
            fastest, most verifiable way to reach it is through the public
            project repository — every message lands in a tracked, open place.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 py-14 sm:px-6">
        <div className="grid gap-5 md:grid-cols-3">
          <ContactCard
            icon={Bug}
            title="Report an issue"
            text="A link that does not open, a mislabelled resource, a page that renders wrongly — open an issue describing what you saw and where."
          />
          <ContactCard
            icon={ShieldQuestion}
            title="Ask about the curriculum"
            text="Questions about the syllabus, the study arrangement or the tradition it follows — the FAQ covers the essentials first."
          />
          <ContactCard
            icon={Lightbulb}
            title="Suggest an improvement"
            text="Ideas for the reader, the library or new features for the study workspace are welcome and read with care."
          />
        </div>

        <div className="mt-10 rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <div className="flex items-center gap-3">
                <Github className="h-5 w-5 text-primary" aria-hidden />
                <h2 className="text-lg font-bold text-foreground">
                  Project repository
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                The complete platform — including its documentation and issue
                tracker — is hosted publicly. This is the platform&rsquo;s
                contact channel today: a published email address will be added
                here once one is established for the project.
              </p>
            </div>
            <a
              href={CONTACT_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
            >
              Open the repository
              <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
          </div>

          <dl className="mt-8 grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-gold">
                Response expectations
              </dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">
                This is a personal project maintained alongside study and
                work — please allow several days for a reply. Content
                corrections (wrong attribution, broken source) are prioritised
                first.
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-gold">
                What to include
              </dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">
                The page or book you were reading (the web address is ideal),
                what you expected, and what happened instead. Screenshots help
                for rendering problems.
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}

function ContactCard({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Bug;
  title: string;
  text: string;
}) {
  return (
    <article className="rounded-2xl border border-border bg-surface p-6 shadow-card">
      <Icon className="h-6 w-6 text-gold" aria-hidden />
      <h2 className="mt-3 text-base font-bold text-foreground">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
    </article>
  );
}
