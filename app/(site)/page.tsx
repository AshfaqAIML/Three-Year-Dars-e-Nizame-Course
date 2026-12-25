import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Columns2,
  FileText,
  GraduationCap,
  Languages,
  Library as LibraryIcon,
  ListChecks,
  Moon,
  PlayCircle,
  RefreshCcw,
  ScrollText,
} from "lucide-react";
import { computeCurriculumSummary, flattenBooks, loadCurriculum } from "@/lib/curriculum";
import {
  buildProgramFacts,
  getFaqTeaser,
  getFeaturedBooks,
  METHODOLOGY_STEPS,
  WORKSPACE_URL,
} from "@/lib/site";

/**
 * Public homepage. Urdu-first scholarly hero, programme introduction,
 * curriculum overview, methodology, featured classical books, library
 * introduction, workspace preview and an FAQ teaser — all rendered from the
 * canonical curriculum JSON at build time.
 */
export default function HomePage() {
  const curriculum = loadCurriculum();
  const facts = buildProgramFacts(curriculum);
  const years = computeCurriculumSummary(curriculum).byYear;
  const featured = getFeaturedBooks(flattenBooks(curriculum));
  const faqTeaser = getFaqTeaser(3);

  return (
    <div>
      {/* ---------------- Hero ---------------- */}
      <section className="relative overflow-hidden border-b border-border bg-surface">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 30%, rgb(var(--color-accent)) 0, transparent 45%), radial-gradient(circle at 85% 75%, rgb(var(--color-primary)) 0, transparent 40%)",
          }}
        />
        <div className="relative mx-auto max-w-content px-4 py-16 sm:px-6 sm:py-20 lg:py-28">
          <p className="font-arabic text-2xl leading-relaxed text-gold sm:text-3xl" dir="rtl" lang="ar">
            وَقُلْ رَبِّ زِدْنِي عِلْمًا
          </p>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            “And say: My Lord, increase me in knowledge.” — Qur&rsquo;an 20:114
          </p>

          <h1 className="mt-8 font-urdu text-4xl leading-[2] text-primary sm:text-5xl" dir="rtl" lang="ur">
            تین سالہ درسِ نظامی
          </h1>
          <p className="mt-2 font-urdu text-xl leading-[2.2] text-muted sm:text-2xl" dir="rtl" lang="ur">
            عربی متون اور اردو شروح کے ساتھ مکمل اسلامی نصاب
          </p>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-foreground sm:text-xl">
            The complete three-year Dars-e-Nizami curriculum — 35 classical
            books across six semesters, studied the classical way: paired
            Arabic Matn and Urdu Sharh, Dars lectures, and Takrar revision.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/curriculum"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
            >
              <ScrollText className="h-4 w-4" aria-hidden />
              Explore the curriculum
            </Link>
            <Link
              href={WORKSPACE_URL}
              className="inline-flex items-center gap-2 rounded-xl border border-gold/60 bg-surface px-5 py-3 text-sm font-semibold text-primary shadow-card transition-colors hover:border-gold hover:bg-surface-muted"
            >
              <GraduationCap className="h-4 w-4" aria-hidden />
              Enter the study workspace
            </Link>
          </div>

          <dl className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4">
            <HeroStat value={String(facts.durationYears)} label="Academic years" />
            <HeroStat value={String(facts.totalSemesters)} label="Semesters" />
            <HeroStat value={String(facts.totalBooks)} label="Classical books" />
            <HeroStat value={`≈ ${facts.weeklyHours} h`} label="Weekly commitment" />
          </dl>
        </div>
      </section>

      {/* ---------------- Urdu introduction ---------------- */}
      <section className="mx-auto max-w-content px-4 py-16 sm:px-6" aria-labelledby="urdu-intro-heading">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              تعارف — Introduction
            </p>
            <h2 id="urdu-intro-heading" className="sr-only">
              Programme introduction
            </h2>
            <p className="mt-4 font-urdu text-xl leading-[2.4] text-foreground" dir="rtl" lang="ur">
              درسِ نظامی برصغیر کے علومِ دینیہ کا وہ معیاری نصاب ہے جو صدیوں سے
              دینی مدارس میں پڑھایا جاتا ہے۔ یہ پلیٹ فارم اُسی نصاب کو تین سال کی
              مدت میں، اہلِ سنت والجماعت (حنفی فقہ و ماتریدی عقیدہ) کی روایت کے
              مطابق ڈیجیٹل شکل میں پیش کرتا ہے — ہر کتاب کا عربی متن، اُس کی
              اردو شرح، درسی لیکچرز اور تکرار کی سہولت ایک ہی جگہ۔
            </p>
          </div>
          <div className="border-l-2 border-gold/40 pl-6 lg:mt-4">
            <p className="text-base leading-relaxed text-muted">
              Dars-e-Nizami is the standard seminary curriculum of the Indian
              subcontinent, taught for centuries and refined generation after
              generation. This platform presents the same curriculum as a
              three-year intensive programme in the Ahl-e-Sunnat wal-Jama&rsquo;at
              tradition (Hanafi Fiqh, Maturidi Aqeedah) — each book&rsquo;s Arabic
              Matn, its Urdu Sharh, Dars lectures and Takrar revision, together
              in one digital study environment.
            </p>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Study follows the classical sequence: the linguistic tools come
              first, then the core sciences — so that by the final year the
              student reads the great commentaries and hadith collections on
              their own terms.
            </p>
          </div>
        </div>
      </section>

      {/* ---------------- Curriculum overview ---------------- */}
      <section
        className="border-y border-border bg-surface-muted/50"
        aria-labelledby="curriculum-overview-heading"
      >
        <div className="mx-auto max-w-content px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                Curriculum
              </p>
              <h2
                id="curriculum-overview-heading"
                className="mt-2 text-2xl font-bold text-foreground sm:text-3xl"
              >
                Three years, six semesters, one canon
              </h2>
            </div>
            <Link
              href="/curriculum"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              Full curriculum
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {years.map((year, index) => (
              <article
                key={year.slug}
                className={`group rounded-2xl border border-border bg-surface p-6 shadow-card transition-transform hover:-translate-y-0.5 ${
                  index === 1 ? "md:mt-6" : index === 2 ? "md:mt-12" : ""
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                  Year {year.year}
                </p>
                <h3 className="mt-2 text-lg font-bold leading-snug text-foreground">
                  {year.title.replace(/^Year \d+:\s*/, "")}
                </h3>
                <p className="mt-1 text-sm text-muted">{year.equivalentStage}</p>
                <ul className="mt-4 space-y-1.5 text-sm text-muted">
                  <li className="flex items-center justify-between">
                    <span>Semesters</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {year.semesters.length}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Books</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {year.totalBooks}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Tools → Core emphasis</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {year.studyRatio.fann_tools_pct}% / {year.studyRatio.maqsad_core_pct}%
                    </span>
                  </li>
                </ul>
                <Link
                  href={`/curriculum#year-${year.year}`}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary group-hover:underline"
                >
                  Year {year.year} subjects
                  <ArrowUpRight className="h-4 w-4" aria-hidden />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Methodology ---------------- */}
      <section className="mx-auto max-w-content px-4 py-16 sm:px-6" aria-labelledby="methodology-heading">
        <p className="text-xs font-semibold uppercase tracking-wider text-gold">
          Methodology
        </p>
        <h2 id="methodology-heading" className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
          The classical study cycle
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          Every book on this platform is studied through the same four-stage
          cycle the seminaries have used for generations — and the workspace
          is built around exactly these stages.
        </p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {METHODOLOGY_STEPS.map((step) => (
            <article
              key={step.title}
              className="rounded-2xl border border-border bg-surface p-6 shadow-card"
            >
              <p className="font-arabic text-2xl text-gold" dir="rtl" lang="ar">
                {step.arabic}
              </p>
              <p className="font-urdu text-xl text-primary" dir="rtl" lang="ur">
                {step.urdu}
              </p>
              <h3 className="mt-3 text-sm font-bold text-foreground">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.summary}</p>
            </article>
          ))}
        </div>

        <Link
          href="/methodology"
          className="mt-8 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          How the methodology works
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </section>

      {/* ---------------- Featured books ---------------- */}
      <section
        className="border-y border-border bg-surface-muted/50"
        aria-labelledby="featured-heading"
      >
        <div className="mx-auto max-w-content px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                The canon
              </p>
              <h2 id="featured-heading" className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
                Featured classical books
              </h2>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-muted">
                From the first steps in Sarf and Nahw to the heights of Tafsir
                and Hadith — landmark texts of the three-year journey.
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((book) => (
              <article
                key={book.id}
                className="group rounded-2xl border border-border bg-surface p-6 shadow-card transition-transform hover:-translate-y-0.5"
              >
                <p className="font-arabic text-xl leading-relaxed text-primary" dir="rtl" lang="ar">
                  {book.arabicTitle}
                </p>
                <h3 className="mt-2 text-base font-bold leading-snug text-foreground">
                  {book.title}
                </h3>
                <p className="mt-1 text-sm text-muted">{book.author}</p>
                <div className="mt-4 flex items-center justify-between">
                  <span className="rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted">
                    {book.subject} · Year {book.year}
                  </span>
                  <Link
                    href={`/study/${book.id}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary group-hover:underline"
                  >
                    Open
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <Link
            href="/curriculum"
            className="mt-8 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            All {facts.totalBooks} books, semester by semester
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      {/* ---------------- Library ---------------- */}
      <section className="mx-auto max-w-content px-4 py-16 sm:px-6" aria-labelledby="library-heading">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              Digital library
            </p>
            <h2 id="library-heading" className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
              A growing library of classical texts
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Every book&rsquo;s library entry carries dedicated slots for its
              Arabic Matn, Urdu Sharh, Dars playlists and past papers — each
              showing its true availability. Editions are gathered from
              verified public repositories, and a slot is never marked
              available until its file actually opens.
            </p>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Browse the catalogue, jump straight into the reader for any
              available text, and follow the recommended published sources for
              every book.
            </p>
            <Link
              href="/library"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
            >
              <LibraryIcon className="h-4 w-4" aria-hidden />
              Open the library
            </Link>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2">
            <LibraryFeature
              icon={FileText}
              title="Arabic Matn"
              text="The original classical text, streamed page by page in the built-in reader."
            />
            <LibraryFeature
              icon={Languages}
              title="Urdu Sharh"
              text="The authorized commentary, paired pane beside the Matn on every screen."
            />
            <LibraryFeature
              icon={PlayCircle}
              title="Dars lectures"
              text="Teacher playlists docked beside the reading panes for guided study."
            />
            <LibraryFeature
              icon={BookOpenCheck}
              title="Honest availability"
              text="Every resource slot shows its verified status — available, pending or external."
            />
          </ul>
        </div>
      </section>

      {/* ---------------- Workspace preview ---------------- */}
      <section
        className="border-y border-border bg-surface"
        aria-labelledby="workspace-heading"
      >
        <div className="mx-auto grid max-w-content items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16">
          {/* CSS-drawn mock of the dual-pane study reader */}
          <div className="order-2 lg:order-1" aria-hidden>
            <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-card">
              <div className="flex items-center gap-1.5 border-b border-border bg-surface-muted px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-gold/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-border" />
                <span className="h-2.5 w-2.5 rounded-full bg-border" />
                <span className="ml-3 rounded-md bg-surface px-2 py-0.5 text-[10px] text-muted">
                  Study workspace
                </span>
              </div>
              <div className="grid grid-cols-2 divide-x divide-border">
                <div className="space-y-2 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gold">
                    Arabic Matn
                  </p>
                  <div className="space-y-1.5 pt-1">
                    <MockLine width="w-full" />
                    <MockLine width="w-11/12" />
                    <MockLine width="w-4/5" />
                    <MockLine width="w-full" />
                    <MockLine width="w-2/3" />
                  </div>
                </div>
                <div className="space-y-2 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gold">
                    Urdu Sharh
                  </p>
                  <div className="space-y-1.5 pt-1">
                    <MockLine width="w-full" />
                    <MockLine width="w-5/6" />
                    <MockLine width="w-full" />
                    <MockLine width="w-3/4" />
                    <MockLine width="w-1/2" />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-border bg-surface-muted px-4 py-2">
                <span className="flex items-center gap-1.5 text-[10px] text-muted">
                  <Moon className="h-3 w-3" /> Reading themes
                </span>
                <span className="flex items-center gap-1.5 text-[10px] text-muted">
                  <RefreshCcw className="h-3 w-3" /> Page 14 — restored
                </span>
              </div>
            </div>
          </div>

          <div className="order-1 lg:order-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              Study workspace
            </p>
            <h2 id="workspace-heading" className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
              Built for long Mutala&rsquo;ah sessions
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              The workspace is the heart of the platform: a distraction-free
              reading environment that pairs the Matn and Sharh, docks the Dars
              player, and keeps your place in every book.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-muted">
              <WorkspaceFeature
                icon={Columns2}
                text="Dual Matn/Sharh panes on desktop, tabbed reading on mobile"
              />
              <WorkspaceFeature
                icon={BookMarked}
                text="Page-position memory — every book reopens where you left it"
              />
              <WorkspaceFeature
                icon={PlayCircle}
                text="Dars lecture player beside the text, with Takrar notes at hand"
              />
              <WorkspaceFeature
                icon={ListChecks}
                text="Progress tracking with light, sepia and dark reading themes"
              />
            </ul>
            <Link
              href={WORKSPACE_URL}
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
            >
              <BookOpen className="h-4 w-4" aria-hidden />
              Continue studying
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------- FAQ teaser ---------------- */}
      <section className="mx-auto max-w-content px-4 py-16 sm:px-6" aria-labelledby="faq-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">FAQ</p>
            <h2 id="faq-heading" className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
              Common questions
            </h2>
          </div>
          <Link
            href="/faq"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            All questions
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <div className="mt-8 divide-y divide-border rounded-2xl border border-border bg-surface shadow-card">
          {faqTeaser.map((item) => (
            <details key={item.question} className="group px-6 py-5">
              <summary className="cursor-pointer list-none text-sm font-semibold text-foreground marker:hidden group-open:text-primary">
                {item.question}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ---------------- small building blocks ---------------- */

function HeroStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-surface px-6 py-5">
      <dt className="order-2 mt-1 text-xs font-medium uppercase tracking-wider text-muted">
        {label}
      </dt>
      <dd className="order-1 text-2xl font-bold tabular-nums text-primary sm:text-3xl">
        {value}
      </dd>
    </div>
  );
}

function LibraryFeature({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof FileText;
  title: string;
  text: string;
}) {
  return (
    <li className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <Icon className="h-5 w-5 text-gold" aria-hidden />
      <h3 className="mt-3 text-sm font-bold text-foreground">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
    </li>
  );
}

function WorkspaceFeature({ icon: Icon, text }: { icon: typeof FileText; text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-muted text-primary">
        <Icon className="h-3.5 w-3.5" aria-hidden />
      </span>
      <span>{text}</span>
    </li>
  );
}

function MockLine({ width }: { width: string }) {
  return (
    <div
      className={`h-2 rounded-full bg-border/80 ${width}`}
      style={{ direction: "ltr" } as React.CSSProperties}
    />
  );
}
