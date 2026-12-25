import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MessageCircleQuestion } from "lucide-react";
import { FAQ_ITEMS, WORKSPACE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Frequently asked questions about the three-year Dars-e-Nizami platform: the curriculum, study materials, accounts, progress saving and content accuracy.",
};

/** Public FAQ page rendered from the reviewed FAQ copy in lib/site.ts. */
export default function FaqPage() {
  return (
    <div>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">FAQ</p>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            Frequently asked questions
          </h1>
          <p className="mt-3 font-urdu text-lg leading-[2.2] text-muted" dir="rtl" lang="ur">
            عمومی سوالات و جوابات
          </p>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            The essentials of the programme, the platform and how study works.
            If your question is not answered here, the contact page lists the
            open enquiry channel.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 py-14 sm:px-6" aria-label="Questions and answers">
        <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-card">
          {FAQ_ITEMS.map((item, index) => (
            <details key={item.question} className="group px-6 py-5" open={index < 1}>
              <summary className="cursor-pointer list-none text-sm font-semibold text-foreground marker:hidden group-open:text-primary">
                {item.question}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted">{item.answer}</p>
            </details>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-border bg-surface-muted/60 p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <MessageCircleQuestion className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden />
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Still unanswered? The contact page explains how to raise a
              question, report a content issue or suggest a correction — the
              fastest channel reaches the project directly.
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            Contact
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <section className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-content flex-col items-start gap-4 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p className="max-w-xl text-base leading-relaxed text-muted">
            Everything the FAQ describes can be tried directly — the workspace
            and library are open without an account.
          </p>
          <Link
            href={WORKSPACE_URL}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
          >
            Open the workspace
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  );
}
