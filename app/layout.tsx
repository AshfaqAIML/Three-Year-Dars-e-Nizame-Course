import type { Metadata, Viewport } from "next";
import { Amiri, Noto_Nastaliq_Urdu, Plus_Jakarta_Sans } from "next/font/google";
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

export const metadata: Metadata = {
  title: {
    default: "Dars-e-Nizami — Three-Year Classical Islamic Curriculum",
    template: "%s | Dars-e-Nizami",
  },
  description:
    "A three-year Dars-e-Nizami programme in the Hanafi-Barelvi tradition: 35 classical books across six semesters, paired Arabic Matn and Urdu Sharh study, Dars lectures and Takrar revision — with a complete digital study workspace.",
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

/**
 * Root layout: fonts, theme bootstrap and the document shell only. Page
 * chrome is decided by the route groups — `app/(site)/layout.tsx` renders the
 * public website header/footer, `app/(workspace)/layout.tsx` renders the
 * study-workspace AppShell (top bar, curriculum sidebar, search modal).
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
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
        {children}
      </body>
    </html>
  );
}
