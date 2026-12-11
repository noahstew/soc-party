import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardContent } from "@/components/ui/card";
import { findGame } from "@/games/catalog";
import { pageMetadata, siteName, siteURL } from "@/lib/site";

type Props = { params: Promise<{ gameId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const game = findGame((await params).gameId);
  if (!game) notFound();
  return pageMetadata({
    title: `${game.title} — ${game.tagline} | ${siteName}`,
    description: game.description,
    path: `/games/${game.id}`,
    image: `/og/${game.id}`,
    imageAlt: `${game.title} on ${siteName}`,
  });
}

export default async function GamePage({ params }: Props) {
  const game = findGame((await params).gameId);
  if (!game) notFound();
  const url = `${siteURL}/games/${game.id}`;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "VideoGame",
          name: game.title,
          description: game.description,
          url,
          image: `${siteURL}/og/${game.id}`,
          genre: game.genre,
          gamePlatform: "Web browser",
          applicationCategory: "GameApplication",
          operatingSystem: "Any",
          playMode: "https://schema.org/MultiPlayer",
          numberOfPlayers: {
            "@type": "QuantitativeValue",
            minValue: game.minPlayers,
            maxValue: game.maxPlayers,
          },
          isAccessibleForFree: true,
          publisher: { "@type": "Organization", name: siteName, url: siteURL },
        }}
      />
      <header className="flex flex-col items-center gap-4 text-center">
        <Image
          src={game.logo}
          alt=""
          width={1024}
          height={512}
          className="h-auto w-72 max-w-full"
          priority
        />
        <h1 className="text-3xl font-heading sm:text-4xl">
          {game.title}: {game.tagline.toLowerCase()}
        </h1>
        <p className="max-w-xl text-lg">{game.description}</p>
        <Link href="/" className={buttonVariants({ size: "lg" })}>
          Play {game.title}
        </Link>
      </header>
      <section aria-labelledby="how-to-play">
        <h2 id="how-to-play" className="text-2xl font-heading">
          How to play {game.title}
        </h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-2">
          {game.steps.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full bg-secondary-background">
                <CardContent>
                  <h3 className="text-lg font-heading">
                    {index + 1}. {step.title}
                  </h3>
                  <p className="mt-2">{step.text}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="questions">
        <h2 id="questions" className="text-2xl font-heading">
          Questions
        </h2>
        <dl className="mt-4 space-y-4">
          {game.faq.map(({ question, answer }) => (
            <div key={question}>
              <dt className="font-heading">{question}</dt>
              <dd className="mt-1">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
