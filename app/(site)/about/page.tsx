import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, Landmark, ScrollText, ShieldCheck } from "lucide-react";
import { loadCurriculum } from "@/lib/curriculum";
import { buildProgramFacts, WORKSPACE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description:
    "The educational mission, teaching philosophy and scholarly approach behind this three-year Dars-e-Nizami platform in the Hanafi-Barelvi tradition.",
};

/**
 * About page: educational mission, teaching philosophy, learning
 * methodology, scholarly approach and the verified institutional
 * alignments recorded in the curriculum data.
 */
export default function AboutPage() {
  const curriculum = loadCurriculum();
  const facts = buildProgramFacts(curriculum);

  return (
    <div>
      <PageHero
        eyebrow="About"
        title="A classical curriculum, faithfully digitised"
        urdu="نیّت: علومِ دینیہ کی حفاظت اور ترویج"
      >
        This platform exists for one purpose: to make the complete Dars-e-Nizami
        curriculum genuinely studiable on a modern device — with the same
        discipline, sequence and reverence the seminaries have kept for
        centuries.
      </PageHero>

      <section className="mx-auto max-w-content px-4 py-14 sm:px-6" aria-labelledby="mission-heading">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
          <div>
            <h2 id="mission-heading" className="text-2xl font-bold text-foreground">
              Educational mission
            </h2>
            <div className="mt-4 space-y-4 text-base leading-relaxed text-muted">
              <p>
                Dars-e-Nizami has produced scholars of the subcontinent for
                three centuries, yet its texts are scattered across libraries,
                editions and photocopied sets. A serious student who cannot sit
                in a madrasa is left to assemble the syllabus alone — without
                the pairing of Matn and Sharh, without a teacher&rsquo;s Dars,
                and without any record of what has been revised.
              </p>
              <p>
                This platform brings that entire structure into one place: the
                three-year, six-semester arrangement of {facts.totalBooks}{" "}
                classical books in the {facts.tradition}, each with its Arabic
                Matn, Urdu Sharh, Dars lectures and Takrar revision — organised,
                tracked and preserved as a versioned digital syllabus.
              </p>
              <p>
                The mission is preservation with honesty. Nothing on this site
                is invented: no book, no attribution, no edition and no
                reference is published unless it can be verified. Where a
                resource is not yet available, the platform says so plainly.
              </p>
            </div>
          </div>

          <aside className="h-fit rounded-2xl border border-border bg-surface p-6 shadow-card">
            <Landmark className="h-6 w-6 text-gold" aria-hidden />
            <h3 className="mt-3 text-sm font-bold text-foreground">
              Institutional alignment
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              The curriculum follows the boards taught across the
              Hanafi-Barelvi seminaries of South Asia:
            </p>
            <ul className="mt-3 space-y-2 text-sm text-foreground">
              {facts.referenceBoards.map((board) => (
                <li key={board} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  {board}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-muted">
              An alignment of the study arrangement — the platform is an
              independent study project, not a formal affiliate of any board.
            </p>
          </aside>
        </div>
      </section>

      <section
        className="border-y border-border bg-surface-muted/50"
        aria-labelledby="philosophy-heading"
      >
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6">
          <h2 id="philosophy-heading" className="text-2xl font-bold text-foreground">
            Teaching philosophy
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            <PhilosophyCard
              icon={ScrollText}
              title="Text before everything"
              text="The syllabus is anchored in the classical texts themselves — the Matn is read first, then illuminated by its Sharh. Summaries and secondary material never replace the original; they only lead back to it."
            />
            <PhilosophyCard
              icon={BookOpenCheck}
              title="Sequence is sacred"
              text="The tool sciences — Sarf, Nahw, Mantiq, Balaghah — come before the core sciences, exactly as the tradition arranges them. The platform's three-year staging keeps that order: 60% tools in Year 1, shifting to 70% core by Year 3."
            />
            <PhilosophyCard
              icon={ShieldCheck}
              title="Honesty in scholarship"
              text="No fabricated quotations, no unverified editions, no invented references. Every library entry shows the true availability of its sources, and the platform is a study aid — never a substitute for qualified scholars."
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 py-14 sm:px-6" aria-labelledby="approach-heading">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 id="approach-heading" className="text-2xl font-bold text-foreground">
              Learning methodology
            </h2>
            <div className="mt-4 space-y-4 text-base leading-relaxed text-muted">
              <p>
                Study moves through a four-stage cycle for every book: read the
                Matn, study its Sharh, attend the Dars, and seal the lesson
                with Takrar. The workspace is built around this cycle — paired
                reading panes, a docked lecture player, and revision notes
                attached to each book.
              </p>
              <p>
                Progress is tracked at the book level with reading position,
                completion state and revision status, so the curriculum can be
                resumed at any point without losing the thread of study.
              </p>
            </div>
            <Link
              href="/methodology"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              The methodology in detail
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-foreground">Scholarly approach</h2>
            <div className="mt-4 space-y-4 text-base leading-relaxed text-muted">
              <p>
                The syllabus and its staging follow the Hanafi-Barelvi
                arrangement of the Ahl-e-Sunnat wal-Jama&rsquo;at, with Maturidi
                Aqeedah texts in the final year. Books are attributed to their
                authors exactly as the canon records them, from Sadr-ush-Shariah
                and Imam Ahmad Raza Khan to Imam al-Quduri, Ibn Hajar
                al-Asqalani and the Imams of the Sahih collections.
              </p>
              <p>
                Where the platform presents a translation or explanation, it is
                presented as a study aid for personal learning; the Arabic
                originals and the rulings of qualified scholars remain the
                authority. This honesty rule is enforced structurally — the
                content system records each source&rsquo;s edition and marks
                references incomplete when a page number cannot be verified.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-content flex-col items-start gap-4 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p className="max-w-xl text-base leading-relaxed text-muted">
            See how the mission becomes a weekly study routine — the
            curriculum, the workspace and the library are all open to browse.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/curriculum"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
            >
              <ScrollText className="h-4 w-4" aria-hidden />
              Browse the curriculum
            </Link>
            <Link
              href={WORKSPACE_URL}
              className="inline-flex items-center gap-2 rounded-xl border border-gold/60 bg-surface px-5 py-3 text-sm font-semibold text-primary shadow-card transition-colors hover:border-gold hover:bg-surface-muted"
            >
              Open the workspace
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function PageHero({
  eyebrow,
  title,
  urdu,
  children,
}: {
  eyebrow: string;
  title: string;
  urdu: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-border bg-surface">
      <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wider text-gold">{eyebrow}</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight text-foreground sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 font-urdu text-lg leading-[2.2] text-muted" dir="rtl" lang="ur">
          {urdu}
        </p>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">{children}</p>
      </div>
    </section>
  );
}

function PhilosophyCard({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof ScrollText;
  title: string;
  text: string;
}) {
  return (
    <article className="rounded-2xl border border-border bg-surface p-6 shadow-card">
      <Icon className="h-6 w-6 text-gold" aria-hidden />
      <h3 className="mt-3 text-base font-bold text-foreground">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
    </article>
  );
}
