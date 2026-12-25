import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";

/**
 * Public website chrome: editorial header and complete footer. Applies to
 * every page outside the study workspace and the admin portal — the
 * homepage, about, programmes, curriculum, methodology, library, contact,
 * FAQ, privacy and terms pages.
 */
export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="min-w-0 flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
