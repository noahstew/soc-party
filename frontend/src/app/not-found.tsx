import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardContent } from "@/components/ui/card";

// Next adds the noindex tag and the 404 status itself.
export const metadata: Metadata = {
  title: "Page not found",
  description: "This page does not exist. Head home to create or join a room.",
};

// Styled as a Zinger prompt and its losing answer.
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-center justify-center gap-8 px-4 py-10 text-center sm:px-6">
      <header>
        <p className="text-8xl font-heading sm:text-9xl">404</p>
        <h1 className="mt-2 text-2xl font-heading sm:text-3xl">
          Page not found
        </h1>
      </header>
      <div className="w-full max-w-md">
        <Card className="bg-secondary">
          <CardContent className="text-xl font-heading">
            The worst place to look for a party
          </CardContent>
        </Card>
        <Card size="sm" className="relative mx-6 -mt-2 -rotate-2 bg-main">
          <CardContent className="text-lg font-heading">This page</CardContent>
        </Card>
      </div>
      <p className="max-w-md">
        The link may be mistyped or out of date. If a friend invited you, ask
        for the six-character room code and join from the home page.
      </p>
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        Go to sonk.party
      </Link>
    </main>
  );
}
