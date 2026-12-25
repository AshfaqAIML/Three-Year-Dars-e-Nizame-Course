import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Columns2, NotebookPen, PlayCircle, ScrollText } from "lucide-react";
import { METHODOLOGY_STEPS, WORKSPACE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Study Methodology",
  description:
    "How Dars-e-Nizami is studied the classical way — Matn, Sharh, Dars and Takrar explained, and how this platform implements each stage.",
};

/**
 * Study methodology page: the classical four-stage cycle (Matn, Sharh, Dars,
 * Takrar) explained, with revision guidance and the platform feature that
 * implements each stage.
 */
export default function MethodologyPage() {
  return (
    <div>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Methodology
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            How a Dars-e-Nizami book is studied
          </h1>
          <p className="mt-3 font-urdu text-lg leading-[2.2] text-muted" dir="rtl" lang="ur">
            متن، شرح، درس، تکرار — چار مرحلوں کا سلسلہ
          </p>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            The seminaries study every book through the same cycle: the concise
            Arabic Matn is read first, the Urdu Sharh opens its meanings, the
            teacher&rsquo;s Dars binds the two, and Takrar seals the lesson.
            This platform is built stage by stage around that cycle.
          </p>
        </div>
      </section>

      {/* The four stages */}
      <section className="mx-auto max-w-content px-4 py-14 sm:px-6" aria-labelledby="stages-heading">
        <h2 id="stages-heading" className="sr-only">
          The four stages
        </h2>
        <ol className="space-y-6">
          {METHODOLOGY_STEPS.map((step, index) => (
            <li
              key={step.title}
              className="grid gap-6 rounded-2xl border border-border bg-surface p-6 shadow-card md:grid-cols-[auto_1.2fr_1fr] md:p-8"
            >
              <div className="flex items-start gap-4 md:flex-col">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
                  {index + 1}
                </span>
                <p className="font-arabic text-2xl text-gold" dir="rtl" lang="ar">
                  {step.arabic}
                </p>
                <p className="font-urdu text-xl text-primary" dir="rtl" lang="ur">
                  {step.urdu}
                </p>
              </div>

              <div>
                <h3 className="text-lg font-bold text-foreground">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.summary}</p>
                <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
                  <p>
                    {index === 0 &&
                      "The Matn is deliberately concise — often a few lines that carry a whole science. Reading it first, before any explanation, trains the student to meet the author's own words: memorised, recited and written out in the classical practice."}
                    {index === 1 &&
                      "The Sharh is the authorized commentary that unfolds the Matn line by line, in the order of the text itself. Studying the two side by side — never the commentary alone — is what preserves the student's connection to the original wording."}
                    {index === 2 &&
                      "The Dars is where the teacher demonstrates the method: how a passage is parsed, which rulings follow, and where the difficulties lie. The student's role is to prepare beforehand and review afterwards — the lecture is the bridge, not the substitute for reading."}
                    {index === 3 &&
                      "Takrar — repetition — is where the lesson is truly learned. Reciting the Matn again, re-deriving the explanation from memory, and revisiting yesterday's material each week is the classical engine of retention; the tradition holds that knowledge without takrar does not remain."}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                  On this platform
                </p>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* The weekly cycle */}
      <section
        className="border-y border-border bg-surface-muted/50"
        aria-labelledby="cycle-heading"
      >
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6">
          <h2 id="cycle-heading" className="text-2xl font-bold text-foreground">
            The weekly cycle
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
            Within each semester, the stages repeat weekly for every subject in
            parallel — a rhythm the platform&rsquo;s tracking is designed to keep
            alive on a personal schedule.
          </p>

          <ol className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              {
                icon: ScrollText,
                title: "Prepare",
                text: "Read the coming passage of the Matn before its Dars — even imperfectly. The reader reopens each book at the exact page last studied.",
              },
              {
                icon: PlayCircle,
                title: "Attend",
                text: "Follow the Dars with the text open. The lecture player docks beside the reading panes, so passage and explanation stay together.",
              },
              {
                icon: Columns2,
                title: "Study the Sharh",
                text: "The same day, read the Sharh's commentary on the passage — the paired panes keep Matn and Sharh in one view on any screen.",
              },
              {
                icon: NotebookPen,
                title: "Takrar & record",
                text: "Recite, revise and write the day's points in the book's Takrar notes. Status tracking moves each book through In Progress → Revision → Completed.",
              },
            ].map((phase, index) => (
              <li
                key={phase.title}
                className="relative rounded-2xl border border-border bg-surface p-6 shadow-card"
              >
                <span className="absolute right-5 top-5 text-4xl font-bold text-border" aria-hidden>
                  {index + 1}
                </span>
                <phase.icon className="h-6 w-6 text-gold" aria-hidden />
                <h3 className="mt-3 text-sm font-bold text-foreground">{phase.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{phase.text}</p>
              </li>
            ))}
          </ol>

          <div className="mt-10 rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">
            <h3 className="text-lg font-bold text-foreground">On revision — تکرار</h3>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
              Revision in this tradition is not re-reading; it is re-producing
              the lesson from memory and checking it against the Matn. A
              practical rule followed across the seminaries: keep the
              previous lesson in the same day&rsquo;s takrar, the previous week
              on the weekly review, and the semester&rsquo;s books on the
              semester review — which is why the workspace records a separate
              <span className="font-semibold text-foreground"> Revision </span>
              status in addition to completion, so a completed book still stays
              in the revision rhythm.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto flex max-w-content flex-col items-start gap-4 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
        <p className="max-w-xl text-base leading-relaxed text-muted">
          The methodology only works when it is practised — open the workspace
          and take a book through one full cycle today.
        </p>
        <Link
          href={WORKSPACE_URL}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
        >
          Begin studying
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
