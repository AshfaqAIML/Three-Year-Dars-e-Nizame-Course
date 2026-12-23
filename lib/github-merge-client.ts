import type { BookProgress, CurriculumData } from "@/types/curriculum";

/**
 * Client-safe immutable merge of local study progress into a CurriculumData tree
 * for JSON backup exports (avoids importing server-only lib/github.ts).
 */
export function mergeProgressIntoCurriculum(
  curriculum: CurriculumData,
  progressMap: Record<string, BookProgress>
): CurriculumData {
  if (Object.keys(progressMap).length === 0) return curriculum;

  return {
    ...curriculum,
    years: curriculum.years.map((yearItem) => ({
      ...yearItem,
      semesters: yearItem.semesters.map((semesterItem) => ({
        ...semesterItem,
        books: semesterItem.books.map((book) => {
          const override = progressMap[book.id];
          if (!override) return book;
          return {
            ...book,
            progress: override,
          };
        }),
      })),
    })),
  };
}
