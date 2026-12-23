"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Search, X } from "lucide-react";
import { useUiStore } from "@/store/useUiStore";
import type { SearchBookItem } from "@/types/curriculum";

const MAX_RESULTS = 12;

interface SearchModalProps {
  books: SearchBookItem[];
}

/** Instant filter across English title, Arabic title, subject and author. */
function matches(book: SearchBookItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return true;
  return [book.title, book.arabicTitle, book.subject, book.author].some(
    (field) => field.toLowerCase().includes(needle)
  );
}

/** Highlights the first case-insensitive occurrence of the query. */
function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  if (needle.length === 0) return <>{text}</>;
  const index = text.toLowerCase().indexOf(needle.toLowerCase());
  if (index === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-gold/25 px-0.5 text-foreground">
        {text.slice(index, index + needle.length)}
      </mark>
      {text.slice(index + needle.length)}
    </>
  );
}

/**
 * Global search modal: opens with Ctrl+K / Cmd+K or the top bar trigger,
 * filters instantly, supports arrow-key navigation and Enter to jump to the
 * book's dashboard card.
 */
export function SearchModal({ books }: SearchModalProps) {
  const searchOpen = useUiStore((state) => state.searchOpen);
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const results = useMemo(
    () =>
      books
        .filter((book) => matches(book, query))
        .slice(0, MAX_RESULTS),
    [books, query]
  );

  // Reset and focus the input whenever the modal opens.
  useEffect(() => {
    if (searchOpen) {
      setQuery("");
      setActiveIndex(0);
      inputRef.current?.focus();
    }
  }, [searchOpen]);

  // Keep the active index inside the result list.
  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(results.length - 1, 0)));
  }, [results.length]);

  // Lock body scroll while open.
  useEffect(() => {
    if (!searchOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [searchOpen]);

  const close = useCallback(() => setSearchOpen(false), [setSearchOpen]);

  // Global shortcuts: Ctrl+K / Cmd+K toggles, Escape closes.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(!useUiStore.getState().searchOpen);
        return;
      }
      if (event.key === "Escape" && useUiStore.getState().searchOpen) {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, setSearchOpen]);

  const selectBook = (book: SearchBookItem) => {
    close();
    router.push(`/?year=${book.year}&semester=${book.semester}#book-${book.id}`);
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const book = results[activeIndex];
      if (book) selectBook(book);
    }
  };

  if (!searchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Search books"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-primary/40 backdrop-blur-sm"
        onClick={close}
        aria-label="Close search"
        tabIndex={-1}
      />
      <div className="absolute left-1/2 top-[12vh] w-[min(40rem,92vw)] -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search books — title, Arabic title, subject, author…"
            aria-label="Search books"
            aria-controls="search-results"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted"
          />
          <button
            type="button"
            onClick={close}
            className="rounded-md p-1 text-muted hover:text-foreground"
            aria-label="Close search"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <ul
          id="search-results"
          className="max-h-[55vh] overflow-y-auto p-2 scrollbar-thin"
          role="listbox"
          aria-label="Search results"
        >
          {results.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-muted">
              No books match &ldquo;{query}&rdquo;.
            </li>
          ) : (
            results.map((book, index) => (
              <li
                key={book.id}
                role="option"
                aria-selected={index === activeIndex}
              >
                <button
                  type="button"
                  onClick={() => selectBook(book)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    index === activeIndex
                      ? "bg-surface-muted"
                      : "hover:bg-surface-muted/60"
                  }`}
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium">
                        <Highlight text={book.title} query={query} />
                      </span>
                      <span className="font-arabic shrink-0 text-sm text-primary">
                        {book.arabicTitle}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                      <span className="shrink-0">
                        <Highlight text={book.subject} query={query} />
                      </span>
                      <span aria-hidden>·</span>
                      <span className="truncate">
                        <Highlight text={book.author} query={query} />
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted">
                    Y{book.year} · S{book.semester}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[11px] text-muted">
          <span>&uarr;&darr; navigate &middot; Enter open &middot; Esc close</span>
          <span>{books.length} books indexed</span>
        </div>
      </div>
    </div>
  );
}
