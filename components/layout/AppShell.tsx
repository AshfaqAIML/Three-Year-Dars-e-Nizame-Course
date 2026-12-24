"use client";

import { useEffect } from "react";
import { THEME_STORAGE_KEY, useUiStore } from "@/store/useUiStore";
import { TopBar } from "./TopBar";
import { Sidebar } from "./Sidebar";
import { SearchModal } from "./SearchModal";
import type {
  CompletionStats,
  NavYearItem,
  SearchBookItem,
} from "@/types/curriculum";

interface AppShellProps {
  programTitle: string;
  programTradition: string;
  years: NavYearItem[];
  books: SearchBookItem[];
  overall: CompletionStats;
  children: React.ReactNode;
}

/**
 * Global application shell: top bar, curriculum sidebar, main content and
 * the global search modal. Server components pass lean, serializable
 * curriculum projections down as props.
 */
export function AppShell({
  programTitle,
  programTradition,
  years,
  books,
  overall,
  children,
}: AppShellProps) {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);

  // Sync the store with the theme the pre-hydration script restored.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "light" || saved === "sepia" || saved === "dark") {
        setTheme(saved);
      }
    } catch {
      // Storage unavailable (private mode etc.) — keep the light default.
    }
  }, [setTheme]);

  // Keep <html data-theme> in sync with the store.
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar
        programTitle={programTitle}
        programTradition={programTradition}
        overall={overall}
      />
      <div className="flex flex-1 items-stretch">
        <Sidebar years={years} />
        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
      <SearchModal books={books} />
    </div>
  );
}
