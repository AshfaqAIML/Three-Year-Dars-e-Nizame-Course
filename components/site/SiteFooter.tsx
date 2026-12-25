import Link from "next/link";
import { BookOpen } from "lucide-react";
import { CONTACT_REPO_URL } from "@/lib/site";

/** Complete public website footer: brand, explore, workspace and legal. */
export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-content gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
        {/* Brand */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <BookOpen className="h-4 w-4" aria-hidden />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-primary">Dars-e-Nizami</p>
              <p className="font-urdu text-[13px] text-muted" dir="rtl" lang="ur">
                دارِ نظامی
              </p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted">
            A three-year classical Islamic curriculum in the Hanafi-Barelvi
            tradition — paired Arabic Matn and Urdu Sharh study, Dars lectures
            and Takrar revision, in one digital workspace.
          </p>
        </div>

        {/* Explore */}
        <nav aria-label="Explore">
          <p className="pb-3 text-xs font-semibold uppercase tracking-wider text-muted">
            Explore
          </p>
          <ul className="space-y-2 text-sm">
            <li><FooterLink href="/about">About the programme</FooterLink></li>
            <li><FooterLink href="/programmes">Programmes</FooterLink></li>
            <li><FooterLink href="/curriculum">Full curriculum</FooterLink></li>
            <li><FooterLink href="/methodology">Study methodology</FooterLink></li>
            <li><FooterLink href="/library">Digital library</FooterLink></li>
            <li><FooterLink href="/faq">FAQ</FooterLink></li>
          </ul>
        </nav>

        {/* Workspace */}
        <nav aria-label="Workspace">
          <p className="pb-3 text-xs font-semibold uppercase tracking-wider text-muted">
            Workspace
          </p>
          <ul className="space-y-2 text-sm">
            <li><FooterLink href="/dashboard">Study dashboard</FooterLink></li>
            <li><FooterLink href="/library">Library & sources</FooterLink></li>
            <li><FooterLink href="/admin">Administration</FooterLink></li>
            <li>
              <a
                href={CONTACT_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted transition-colors hover:text-foreground"
              >
                Project repository ↗
              </a>
            </li>
          </ul>
        </nav>

        {/* Legal */}
        <nav aria-label="Legal">
          <p className="pb-3 text-xs font-semibold uppercase tracking-wider text-muted">
            Legal
          </p>
          <ul className="space-y-2 text-sm">
            <li><FooterLink href="/privacy">Privacy policy</FooterLink></li>
            <li><FooterLink href="/terms">Terms of use</FooterLink></li>
            <li><FooterLink href="/contact">Contact</FooterLink></li>
          </ul>
          <p className="pt-5 font-arabic text-lg text-primary" dir="rtl" lang="ar">
            رَبِّ زِدْنِي عِلْمًا
          </p>
          <p className="text-xs text-muted">
            “My Lord, increase me in knowledge.” — Qur&rsquo;an 20:114
          </p>
        </nav>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-content flex-col gap-1 px-4 py-4 text-xs text-muted sm:px-6 md:flex-row md:items-center md:justify-between">
          <p>© {year} Dars-e-Nizami — Three-Year Classical Islamic Curriculum.</p>
          <p>
            Curriculum aligned with Al-Jamiatul Ashrafia, Manzar-e-Islam,
            Tanzeem-ul-Madaris &amp; Kanz-ul-Madaris boards.
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-muted transition-colors hover:text-foreground">
      {children}
    </Link>
  );
}
