import type { Metadata, Viewport } from "next";
import { Amiri, Noto_Nastaliq_Urdu, Plus_Jakarta_Sans } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import {
  buildNavYears,
  buildSearchIndex,
  computeOverallStats,
  loadCurriculum,
} from "@/lib/curriculum";
import "./globals.css";

/* Scholarly typography: UI sans, Arabic (Amiri), Urdu Nastaliq */
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const amiri = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
});

const notoNastaliqUrdu = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-urdu",
  display: "swap",
});

const curriculum = loadCurriculum();

export const metadata: Metadata = {
  title: {
    default: curriculum.program.title,
    template: `%s | ${curriculum.program.title}`,
  },
  description: `Three-year Dars-e-Nizami LMS (${curriculum.program.tradition}) — paired Arabic Matn and Urdu Sharh study, Dars lectures, and Takrar revision tracking.`,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF8F3" },
    { media: "(prefers-color-scheme: dark)", color: "#111715" },
  ],
};

/* Applies the persisted theme before React hydration so the page never
   flashes the wrong theme. Key must match store/useUiStore.ts. */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("dars-theme");if(t!=="light"&&t!=="sepia"&&t!=="dark"){t="light";}document.documentElement.setAttribute("data-theme",t);}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const years = buildNavYears(curriculum);
  const books = buildSearchIndex(curriculum);
  const overall = computeOverallStats(curriculum);

  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${amiri.variable} ${notoNastaliqUrdu.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <AppShell
          programTitle={curriculum.program.title}
          programTradition={curriculum.program.tradition}
          years={years}
          books={books}
          overall={overall}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
