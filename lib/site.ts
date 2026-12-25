/**
 * Public website data and helpers (Prompt 9).
 *
 * Everything the public pages render is derived from the canonical
 * curriculum JSON or is written here as reviewed static copy — no fabricated
 * institutional claims, statistics or references. Imports are relative and
 * purely typed so the module can be compiled and unit-tested outside
 * Next.js, exactly like lib/curriculum.ts.
 */
import type { CurriculumData, FlattenedBook } from "../types/curriculum";

/* ------------------------------------------------------------------ */
/* Navigation                                                          */
/* ------------------------------------------------------------------ */

export interface SiteNavItem {
  href: string;
  label: string;
}

/** Primary public website navigation (rendered by SiteHeader). */
export const SITE_NAV: SiteNavItem[] = [
  { href: "/about", label: "About" },
  { href: "/programmes", label: "Programmes" },
  { href: "/curriculum", label: "Curriculum" },
  { href: "/methodology", label: "Methodology" },
  { href: "/library", label: "Library" },
  { href: "/faq", label: "FAQ" },
];

/** Entry point of the student learning workspace (former LMS dashboard). */
export const WORKSPACE_URL = "/dashboard";

/** Public contact channel — the project's real, verifiable repository. */
export const CONTACT_REPO_URL =
  "https://github.com/AshfaqAIML/Three-Year-Dars-e-Nizame-Course";

/* ------------------------------------------------------------------ */
/* Programme facts (derived from the curriculum data — never invented)   */
/* ------------------------------------------------------------------ */

export interface ProgramFacts {
  title: string;
  tradition: string;
  referenceBoards: string[];
  durationYears: number;
  totalSemesters: number;
  totalBooks: number;
  weeklyHours: number;
  subjects: string[];
}

/** Distils the canonical programme metadata into public-page facts. */
export function buildProgramFacts(data: CurriculumData): ProgramFacts {
  const subjects = new Set<string>();
  for (const year of data.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        subjects.add(book.subject);
      }
    }
  }

  return {
    title: data.program.title,
    tradition: data.program.tradition,
    referenceBoards: data.program.reference_boards,
    durationYears: data.program.duration_years,
    totalSemesters: data.program.total_semesters,
    totalBooks: data.program.total_books,
    weeklyHours: data.program.recommended_weekly_hours,
    subjects: Array.from(subjects).sort((a, b) => a.localeCompare(b)),
  };
}

/* ------------------------------------------------------------------ */
/* Featured classical books                                            */
/* ------------------------------------------------------------------ */

export interface FeaturedBook {
  id: string;
  title: string;
  arabicTitle: string;
  author: string;
  subject: string;
  year: number;
}

/**
 * Landmark texts spanning the three years, chosen from the canonical
 * syllabus only. IDs must exist in the curriculum JSON.
 */
const FEATURED_BOOK_IDS: readonly string[] = [
  "y1-s1-fiqh-bahar",
  "y1-s2-nahw-hidayat",
  "y2-s3-fiqh-quduri",
  "y2-s4-usul-hadith-nukhbah",
  "y3-s5-tafsir-jalalayn",
  "y3-s5-hadith-mishkat",
];

/**
 * Resolves the featured-book projection against the actual syllabus.
 * Unknown IDs (syllabus changed underneath us) are skipped, never faked.
 */
export function getFeaturedBooks(books: readonly FlattenedBook[]): FeaturedBook[] {
  const byId = new Map(books.map((book) => [book.id, book]));
  const featured: FeaturedBook[] = [];

  for (const id of FEATURED_BOOK_IDS) {
    const book = byId.get(id);
    if (!book) continue;
    featured.push({
      id: book.id,
      title: book.title,
      arabicTitle: book.arabic_title,
      author: book.author,
      subject: book.subject,
      year: book.year,
    });
  }

  return featured;
}

/* ------------------------------------------------------------------ */
/* Study methodology (Matn → Sharh → Dars → Takrar)                    */
/* ------------------------------------------------------------------ */

export interface MethodologyStep {
  urdu: string;
  arabic: string;
  title: string;
  summary: string;
  detail: string;
}

/**
 * The four classical stages of Dars-e-Nizami study as this platform
 * implements them. `detail` describes the platform feature, so no
 * scholarship claim is invented — the pedagogy is the tradition's own.
 */
export const METHODOLOGY_STEPS: readonly MethodologyStep[] = [
  {
    urdu: "متن",
    arabic: "المتن",
    title: "Matn — the classical text",
    summary: "Read the original concise Arabic text of the book.",
    detail:
      "Every book in the curriculum has an Arabic Matn slot. The study reader presents the Matn PDF in a dedicated pane with page-position memory, so the lesson always reopens exactly where study stopped.",
  },
  {
    urdu: "شرح",
    arabic: "الشرح",
    title: "Sharh — the commentary",
    summary: "Study the Urdu Sharh alongside the Matn, verse by verse.",
    detail:
      "Each book carries a paired Urdu Sharh slot. The workspace lays Matn and Sharh side by side on the desktop and in tabbed panes on mobile, mirroring the classical practice of reading a text with its authorized commentary.",
  },
  {
    urdu: "درس",
    arabic: "الدرس",
    title: "Dars — the lecture",
    summary: "Attend the teacher's recorded Dars for the book.",
    detail:
      "Books link to their Dars lecture playlists (YouTube, privacy-enhanced embeds). The Dars player docks beside the reading panes so a lesson can be followed while reading the text.",
  },
  {
    urdu: "تکرار",
    arabic: "التکرار",
    title: "Takrar — the revision",
    summary: "Repeat, note and revise until the lesson settles.",
    detail:
      "Takrar notes are attached to every book in the workspace — write Arabic tarkib, Urdu explanation and revision points, and they persist on the device and sync safely when signed in.",
  },
];

/* ------------------------------------------------------------------ */
/* Frequently asked questions                                          */
/* ------------------------------------------------------------------ */

export interface FaqItem {
  question: string;
  answer: string;
}

/**
 * Public FAQ copy. Every answer is grounded in the platform's actual
 * behaviour or in facts from the curriculum JSON.
 */
export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: "What is Dars-e-Nizami?",
    answer:
      "Dars-e-Nizami is the classical Islamic seminary curriculum, standardised in the 18th century through the madrasa of Mulla Nizamuddin of Lucknow. It sequences the tool sciences (Sarf, Nahw, Mantiq, Balaghah) before the core sciences (Fiqh, Usul, Tafsir, Hadith, Aqeedah). This platform follows the three-year intensive arrangement taught in the Hanafi-Barelvi tradition of the Ahl-e-Sunnat wal-Jama'at.",
  },
  {
    question: "How long is the programme, and how is it organised?",
    answer:
      "Three academic years divided into six semesters, covering 35 classical books. Year 1 builds the linguistic foundation with basic Fiqh and Aqeedah; Year 2 moves into classical Arabic texts and Hanafi jurisprudence with its principles; Year 3 reaches advanced Tafsir, Hadith, high Fiqh and Kalam. The recommended study commitment is about 16 hours per week.",
  },
  {
    question: "Do I need an account to study?",
    answer:
      "No. The study workspace opens directly in the browser: reading, lectures and Takrar notes work without registration, and progress is saved on your own device. Signing in as the administrator additionally synchronises progress and notes across devices.",
  },
  {
    question: "Are the PDFs and lectures available yet?",
    answer:
      "The library is being filled progressively. Every one of the 35 books has catalogued slots for its Arabic Matn, Urdu Sharh and Dars lectures, and each slot shows its true availability. PDFs are sourced only from verified public libraries, and a book is never marked available before its file actually opens.",
  },
  {
    question: "Which books will I study?",
    answer:
      "The syllabus spans the classical canon — from Nisab-us-Sarf, Khulasat-un-Nahw and Bahar-e-Shariat in the first year, through Mukhtasar al-Quduri, Sharh al-Jami and Nur-ul-Anwar in the second, to Tafsir al-Jalalayn, Al-Hidayah, Mishkat al-Masabih and the Sahih collections in the third. The complete, semester-by-semester list is on the curriculum page.",
  },
  {
    question: "How is my study progress saved?",
    answer:
      "Progress is stored first in your browser (it works offline), and is synchronised to the platform's versioned data branch whenever the administrator is signed in. Nothing is lost if you close the tab mid-lesson — the reader reopens on the last page studied.",
  },
  {
    question: "Can I download the material for offline study?",
    answer:
      "PDFs that have been attached to the library open through the built-in reader and can be downloaded from it directly, subject to the terms of the source libraries they come from. A fuller offline mode for lessons and revision resources is on the roadmap.",
  },
  {
    question: "Is this platform affiliated with a madrasa or board?",
    answer:
      "The curriculum is aligned with the boards followed across the Hanafi-Barelvi seminaries of South Asia — Al-Jamiatul Ashrafia (Mubarakapur), Manzar-e-Islam (Bareilly), Tanzeem-ul-Madaris Ahl-e-Sunnat and Kanz-ul-Madaris (Dawat-e-Islami) — as a study arrangement, not as a formal institutional affiliation.",
  },
  {
    question: "How accurate is the content?",
    answer:
      "The platform never fabricates texts or attributions. Every book entry carries its author and recommended published editions, PDFs come from verified public repositories, and lecture playlists are attached by the administrator after review. For religious rulings, the platform is a study aid — the guidance of qualified scholars remains the authority.",
  },
  {
    question: "Does it work on a phone or tablet?",
    answer:
      "Yes. The website and the study workspace are fully responsive: the dual Matn/Sharh panes become tabbed reading on small screens, and the reading themes (light, sepia, dark) reduce glare for long sessions on any device.",
  },
];

/** First `count` FAQ items, shown as the homepage teaser. */
export function getFaqTeaser(count = 3): FaqItem[] {
  return FAQ_ITEMS.slice(0, count);
}
