"use client";

import Link from "next/link";
import { BookOpen, Menu, Moon, Search, Sun, Sunset } from "lucide-react";
import { useUiStore } from "@/store/useUiStore";
import { SyncStatusBadge } from "@/components/ui/SyncStatusBadge";
import type { CompletionStats, ReadingTheme } from "@/types/curriculum";

interface TopBarProps {
  programTitle: string;
  programTradition: string;
  overall: CompletionStats;
}

const THEMES: { value: ReadingTheme; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "sepia", label: "Sepia", Icon: Sunset },
  { value: "dark", label: "Dark", Icon: Moon },
];

/** Sticky top bar: brand, live overall progress, search trigger, theme switcher. */
export function TopBar({ programTitle, programTradition, overall }: TopBarProps) {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);

  const pct = overall.weightedProgressPct;

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" aria-hidden />
        </button>

        <Link
          href="/dashboard"
          className="flex min-w-0 items-center gap-2.5"
          title={programTitle}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <BookOpen className="h-4 w-4" aria-hidden />
          </span>
          <span className="hidden min-w-0 flex-col leading-tight sm:flex">
            <span className="truncate text-sm font-semibold text-primary">
              Dars-e-Nizami LMS
            </span>
            <span className="hidden truncate text-[11px] text-muted md:block">
              {programTradition}
            </span>
          </span>
        </Link>

        <div className="flex-1" />

        {/* Live overall progress */}
        <div
          className="hidden items-center gap-2 sm:flex"
          aria-label={`Overall curriculum progress: ${pct} percent`}
        >
          <div
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-muted md:w-36"
          >
            <div
              className="h-full rounded-full bg-gold transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs font-semibold tabular-nums text-primary">{pct}%</span>
          <span className="hidden text-xs text-muted md:inline">
            {overall.completed}/{overall.totalBooks} books
          </span>
        </div>

        {/* Live study-progress sync state (localStorage-first, GitHub when admin) */}
        <SyncStatusBadge autoInit className="hidden md:inline-flex" />

        {/* Search trigger */}
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-muted hover:border-gold/60 hover:text-foreground"
          aria-label="Open search (Ctrl K)"
          aria-keyshortcuts="Control+K Meta+K"
        >
          <Search className="h-4 w-4" aria-hidden />
          <span className="hidden md:inline">Search books</span>
          <kbd className="hidden rounded border border-border bg-surface-muted px-1.5 py-0.5 font-sans text-[10px] lg:inline">
            Ctrl K
          </kbd>
        </button>

        {/* Theme switcher */}
        <div
          className="flex items-center rounded-lg border border-border bg-surface p-0.5"
          role="group"
          aria-label="Reading theme"
        >
          {THEMES.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setTheme(value)}
              aria-pressed={theme === value}
              title={`${label} theme`}
              aria-label={`${label} theme`}
              className={`rounded-md p-1.5 transition-colors ${
                theme === value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
