import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { supportEmail } from "@/lib/site";

// Shared frame for plain-text policy pages such as /terms.
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14">
      <Link href="/" className="w-fit font-heading underline">
        Back to sonk.party
      </Link>
      <Card className="gap-6 px-5 py-8 leading-relaxed sm:px-10">
        <header>
          <h1 className="text-3xl font-heading sm:text-4xl">{title}</h1>
          <p className="mt-2 text-muted-foreground">
            Last updated <time dateTime={updated}>{updated}</time>
          </p>
        </header>
        {children}
      </Card>
    </main>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-heading">{title}</h2>
      {children}
    </section>
  );
}

export function SupportLink() {
  return (
    <a href={`mailto:${supportEmail}`} className="underline">
      {supportEmail}
    </a>
  );
}
