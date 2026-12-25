import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminLoginClient } from "@/components/admin/AdminLoginClient";

export const metadata: Metadata = {
  title: "Admin Sign In",
  description:
    "Authenticate to manage Dars-e-Nizami PDFs on Cloudflare R2 and syllabus commits on GitHub.",
};

function LoginSkeleton() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-content items-center justify-center px-4 py-8">
      <div className="h-80 w-full max-w-md animate-pulse rounded-2xl border border-border bg-surface-muted/60" />
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<LoginSkeleton />}>
      <AdminLoginClient />
    </Suspense>
  );
}
