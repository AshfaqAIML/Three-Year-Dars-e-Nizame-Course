"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, GraduationCap, Menu, X } from "lucide-react";
import { SITE_NAV, WORKSPACE_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * Public website header: brand wordmark, sectioned navigation and the
 * study-workspace entry button. Sticky with a translucent parchment surface;
 * collapses into a slide-down menu below the md breakpoint.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 max-w-content items-center gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2.5"
          title="Dars-e-Nizami — Three-Year Classical Islamic Curriculum"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <BookOpen className="h-5 w-5" aria-hidden />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold text-primary">
              Dars-e-Nizami
            </span>
            <span className="truncate font-urdu text-[13px] text-muted" dir="rtl" lang="ur">
              دارِ نظامی
            </span>
          </span>
        </Link>

        <nav
          aria-label="Public website"
          className="ml-auto hidden items-center gap-1 lg:flex"
        >
          {SITE_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-2 text-sm transition-colors",
                isActive(item.href)
                  ? "font-semibold text-primary"
                  : "text-muted hover:bg-surface-muted hover:text-foreground"
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Link
          href={WORKSPACE_URL}
          className="ml-auto hidden items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 lg:ml-3 lg:inline-flex"
        >
          <GraduationCap className="h-4 w-4" aria-hidden />
          Study Workspace
        </Link>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="ml-auto rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground lg:hidden"
          aria-expanded={open}
          aria-controls="site-mobile-nav"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        >
          {open ? (
            <X className="h-5 w-5" aria-hidden />
          ) : (
            <Menu className="h-5 w-5" aria-hidden />
          )}
        </button>
      </div>

      {/* Mobile slide-down navigation */}
      <div
        id="site-mobile-nav"
        className={`border-t border-border bg-surface lg:hidden ${
          open ? "block" : "hidden"
        }`}
      >
        <nav aria-label="Public website" className="mx-auto max-w-content px-4 py-3 sm:px-6">
          <ul className="space-y-0.5">
            {SITE_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={cn(
                    "block rounded-lg px-3 py-2.5 text-sm transition-colors",
                    isActive(item.href)
                      ? "bg-surface-muted font-semibold text-primary"
                      : "text-muted hover:bg-surface-muted hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="pt-2">
              <Link
                href={WORKSPACE_URL}
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                <GraduationCap className="h-4 w-4" aria-hidden />
                Study Workspace
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
