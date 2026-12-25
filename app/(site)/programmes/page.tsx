import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, CalendarRange, Clock, GraduationCap, Layers } from "lucide-react";
import { loadCurriculum } from "@/lib/curriculum";
import { buildProgramFacts, WORKSPACE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Programmes",
  description:
    "The three-year intensive Dars-e-Nizami programme: duration, academic stages, subjects studied each year, learning objectives and study commitment.",
};

/**
 * Programmes page: duration, academic stages, subjects and objectives of
 * the single programme this platform offers. Everything is derived from the
 * curriculum JSON; entry requirements are stated honestly (the platform
 * enforces none itself).
 */
export default function ProgrammesPage() {
  const curriculum = loadCurriculum();
  const facts = buildProgramFacts(curriculum);
  const years = curriculum.years;

  return (
    <div>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Programmes
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            {facts.title}
          </h1>
          <p className="mt-3 font-urdu text-lg leading-[2.2] text-muted" dir="rtl" lang="ur">
            تین سالہ تیز رفتار درسِ نظامی پروگرام
          </p>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            One programme, three academic stages, six semesters and{" "}
            {facts.totalBooks} classical books — arranged so the tool sciences
            prepare the student before the core sciences begin, in the{" "}
            {facts.tradition}.
          </p>

          <dl className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
            <FactStat icon={CalendarRange} label="Duration" value={`${facts.durationYears} years · ${facts.totalSemesters} semesters`} />
            <FactStat icon={Clock} label="Study commitment" value={`≈ ${facts.weeklyHours} hours per week`} />
            <FactStat icon={BookOpen} label="Books" value={`${facts.totalBooks} classical texts`} />
          </dl>
        </div>
      </section>

      {/* Academic stages */}
      <section className="mx-auto max-w-content px-4 py-14 sm:px-6" aria-labelledby="stages-heading">
        <h2 id="stages-heading" className="text-2xl font-bold text-foreground">
          Academic stages
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          Each year of the programme corresponds to a stage of the traditional
          madrasa course, from the general secondary years through to the
          condensed Dawrah-e-Hadith.
        </p>

        <ol className="mt-8 space-y-6">
          {years.map((year, index) => {
            const subjects = Array.from(
              new Set(
                year.semesters.flatMap((semester) =>
                  semester.books.map((book) => book.subject)
                )
              )
            );
            const objectives = yearStageObjectives[index] ?? [];
            return (
              <li
                key={year.slug}
                className="grid gap-6 rounded-2xl border border-border bg-surface p-6 shadow-card md:grid-cols-[auto_1fr_1fr] md:p-8"
              >
                <div className="flex items-start gap-4 md:flex-col">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
                    {year.year}
                  </span>
                  <p className="font-urdu text-base leading-[2] text-muted md:mt-2" dir="rtl" lang="ur">
                    {yearStageUrdu[index] ?? ""}
                  </p>
                </div>

                <div>
                  <h3 className="text-lg font-bold leading-snug text-foreground">
                    {year.title.replace(/^Year \d+:\s*/, "")}
                  </h3>
                  <p className="mt-1 text-sm font-medium text-primary">
                    {year.equivalent_stage}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    {yearStageSummary[index] ?? ""}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {subjects.map((subject) => (
                      <span
                        key={subject}
                        className="rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted"
                      >
                        {subject}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="md:border-l md:border-border md:pl-6">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                    Learning objectives
                  </p>
                  <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
                    {objectives.map((objective) => (
                      <li key={objective} className="flex items-start gap-2">
                        <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                        {objective}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-xs text-muted">
                    Semester split: {year.semesters.map((s) => `S${s.semester} (${s.books.length} books)`).join(" · ")} · Tools/core emphasis {year.study_ratio.fann_tools_pct}%/{year.study_ratio.maqsad_core_pct}%
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Entry & commitment */}
      <section
        className="border-t border-border bg-surface-muted/50"
        aria-labelledby="entry-heading"
      >
        <div className="mx-auto grid max-w-content gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:gap-16">
          <div>
            <Layers className="h-6 w-6 text-gold" aria-hidden />
            <h2 id="entry-heading" className="mt-3 text-2xl font-bold text-foreground">
              Entry requirements
            </h2>
            <div className="mt-4 space-y-4 text-base leading-relaxed text-muted">
              <p>
                The platform enforces no registration, fees or formal entry
                requirements — the curriculum, reader and library are open to
                browse. This is stated plainly because the platform does not
                award any certificate or recognition; it is a study
                environment, not an enrolling institution.
              </p>
              <p>
                For the practical demands of the books themselves: the
                first-year texts are taught through Urdu medium and include
                introductory Arabic grammar from the beginning, and the
                recommended commitment is about {facts.weeklyHours} hours of
                study per week across the three years.
              </p>
            </div>
          </div>
          <div>
            <Clock className="h-6 w-6 text-gold" aria-hidden />
            <h2 className="mt-3 text-2xl font-bold text-foreground">
              Weekly study rhythm
            </h2>
            <div className="mt-4 space-y-4 text-base leading-relaxed text-muted">
              <p>
                The programme is arranged for the seminary&rsquo;s weekly cadence:
                new Dars lessons are followed by same-day Takrar, the week
                closes with review of the previous material, and each semester
                ends by completing its books before the next stage opens.
              </p>
              <p>
                The workspace supports this rhythm directly — reading position,
                completion state and revision status are tracked for every
                book, so the rhythm survives a busy week.
              </p>
            </div>
            <Link
              href={WORKSPACE_URL}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
            >
              Open the study workspace
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

/* Stage summaries grounded in the year titles/subjects of the curriculum. */
const yearStageUrdu = ["پہلا سال: زبان کی بنیاد", "دوسرا سال: عربی متون اور فقہ", "تیسرا سال: تفسیر، حدیث اور کلام"] as const;

const yearStageSummary = [
  "The linguistic foundation: Sarf and Nahw from their beginner texts, Arabic prose through Faiz-ul-Adab, Tajweed, first-year Fiqh through Bahar-e-Shariat, and the Aqeedah foundations with Tamhid-e-Iman — alongside the first steps in Mantiq, Seerah and Tafsir.",
  "The classical core: Arabic grammar deepens through Kafiyah and Sharh al-Jami, Fiqh moves to Mukhtasar al-Quduri and Kanz-ud-Daqa'iq with their Usul, and the hadith sciences begin with the Arba'in, Riyad-us-Salihin and Nukhbat-ul-Fikr.",
  "The summit year: Tafsir al-Jalalayn with its Usul, the great Fiqh of Al-Hidayah, the hadith collections from Mishkat to the Sahihain, and Kalam through Sharh al-Aqa'id — closing with the Mufti's craft in the final semester.",
] as const;

const yearStageObjectives = [
  [
    "Read elementary Arabic sentences with correct i'rab using Sarf and Nahw fundamentals",
    "Recite the Qur'an with applied Tajweed rules",
    "Understand the basic rulings of Taharah, Salah, Sawm and Zakah through Bahar-e-Shariat",
    "State the core articles of Maturidi Aqeedah from Tamhid-e-Iman",
  ],
  [
    "Parse and translate classical Arabic prose and verse from the intermediate canon",
    "Explain the structure of Hanafi Fiqh through Quduri and Kanz with their commentaries",
    "Apply Usul al-Fiqh and Usul al-Hadith frameworks to texts",
    "Follow the hadith collections with the Arba'in and Riyad-us-Salihin selections",
  ],
  [
    "Read Tafsir al-Jalalayn with the Usul of Tafsir from At-Tibyan and Al-Fawz al-Kabir",
    "Study the hedaya-level Fiqh of Al-Hidayah with its core chapters",
    "Engage the Sahih collections by key books with their sharh",
    "Engage Kalam through Sharh al-Aqa'id and see the Mufti's method in Sharh Uqud Rasm al-Mufti",
  ],
] as const;

function FactStat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof CalendarRange;
  label: string;
  value: string;
}) {
  return (
    <div className="bg-surface px-6 py-5">
      <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
        <Icon className="h-4 w-4 text-gold" aria-hidden />
        {label}
      </dt>
      <dd className="mt-1.5 text-base font-bold text-primary">{value}</dd>
    </div>
  );
}
