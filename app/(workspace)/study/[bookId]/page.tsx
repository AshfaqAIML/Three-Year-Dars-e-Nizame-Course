import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StudyStudioClient } from "@/components/reader/StudyStudioClient";
import { flattenBooks, getBookById, loadCurriculum } from "@/lib/curriculum";

interface StudyPageProps {
  params: { bookId: string };
}

export function generateStaticParams(): Array<{ bookId: string }> {
  const books = flattenBooks(loadCurriculum());
  return books.map((book) => ({ bookId: book.id }));
}

export function generateMetadata({ params }: StudyPageProps): Metadata {
  const book = getBookById(loadCurriculum(), params.bookId);
  if (!book) {
    return { title: "Book Not Found" };
  }
  return {
    title: `${book.title} — Study Reader`,
    description: `Read ${book.title} (${book.arabic_title}) with paired Arabic Matn and Urdu Sharh PDFs, Dars lectures, and Takrar notes.`,
  };
}

function StudyStudioSkeleton() {
  return (
    <div
      className="mx-auto flex min-h-[600px] max-w-[1600px] flex-col gap-3 px-4 py-4 sm:px-6"
      aria-busy="true"
    >
      <div className="h-14 animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
      <div className="grid flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="min-h-[420px] animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
        <div className="min-h-[420px] animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
      </div>
    </div>
  );
}

export default function StudyPage({ params }: StudyPageProps) {
  const curriculum = loadCurriculum();
  const allBooks = flattenBooks(curriculum);
  const currentIndex = allBooks.findIndex((book) => book.id === params.bookId);

  if (currentIndex === -1) {
    notFound();
  }

  const currentBook = allBooks[currentIndex];
  if (!currentBook) {
    notFound();
  }

  const prevItem = currentIndex > 0 ? allBooks[currentIndex - 1] : undefined;
  const nextItem =
    currentIndex < allBooks.length - 1 ? allBooks[currentIndex + 1] : undefined;

  return (
    <Suspense fallback={<StudyStudioSkeleton />}>
      <StudyStudioClient
        initialBook={currentBook}
        sourcesDirectory={curriculum.sources_directory}
        prevBook={
          prevItem
            ? { id: prevItem.id, order: prevItem.order, title: prevItem.title }
            : null
        }
        nextBook={
          nextItem
            ? { id: nextItem.id, order: nextItem.order, title: nextItem.title }
            : null
        }
      />
    </Suspense>
  );
}
