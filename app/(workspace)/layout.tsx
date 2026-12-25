import { AppShell } from "@/components/layout/AppShell";
import {
  buildNavYears,
  buildSearchIndex,
  computeOverallStats,
  loadCurriculum,
} from "@/lib/curriculum";

/**
 * Study-workspace chrome: top bar, curriculum sidebar and the global search
 * modal. Applies to the learner dashboard, the study reader and the admin
 * portal — everything under `/dashboard`, `/study/*` and `/admin/*`.
 */
export default function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const curriculum = loadCurriculum();
  const years = buildNavYears(curriculum);
  const books = buildSearchIndex(curriculum);
  const overall = computeOverallStats(curriculum);

  return (
    <AppShell
      programTitle={curriculum.program.title}
      programTradition={curriculum.program.tradition}
      years={years}
      books={books}
      overall={overall}
    >
      {children}
    </AppShell>
  );
}
