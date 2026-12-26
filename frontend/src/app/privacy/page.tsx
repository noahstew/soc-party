import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, SupportLink } from "@/components/legal-page";
import { browserStorageKeys, pageMetadata, siteName } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: `Privacy Policy | ${siteName}`,
  description:
    "What sonk.party collects when you play, why, how long it is kept, who processes it and how to use your privacy rights.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="2026-12-22">
      <p>
        {siteName} is built to need very little about you. There are no
        accounts, no ads, no tracking cookies and no third-party scripts. This
        page explains what we do collect, why, and what you can do about it.
      </p>

      <LegalSection title="Who we are">
        <p>
          {siteName} is an independent project based in Canada. Its operator is
          responsible for your personal information and is the person in charge
          of privacy for the service. For any privacy question or request, email{" "}
          <SupportLink />.
        </p>
      </LegalSection>

      <LegalSection title="What we collect and why">
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <strong>Your display name and avatar</strong>, so other players in
            your room can see who is who. Do not use your full real name.
          </li>
          <li>
            <strong>Your answers and votes</strong>, to run the game. They are
            shown only to players in your room and are kept in the
            server&rsquo;s memory, never written to our database. After a game,
            anyone in the room can save or share an image of its top answer with
            the author&rsquo;s display name. Their browser makes the image; it
            is not sent to us.
          </li>
          <li>
            <strong>Room details</strong>: the room code, its settings, when it
            was created and closed, when each player joined, and a scrambled
            copy of each player&rsquo;s reconnect token, so you can rejoin after
            a dropped connection.
          </li>
          <li>
            <strong>Your IP address and browser details</strong>, which every
            website receives. Our hosting providers record them in their request
            logs to deliver and protect the service. Our server holds IP
            addresses in memory for a few minutes to limit abuse and never saves
            them to our database.
          </li>
          <li>
            <strong>Emails you send us</strong> at <SupportLink />, to answer
            you and deal with reports.
          </li>
        </ul>
        <p>
          We do not ask for your real name, email address, age, phone number or
          location, and we do not track you across sites. If you are in the UK
          or EU, we rely on our legitimate interest in running a game you chose
          to play, and on your request when you email us.
        </p>
      </LegalSection>

      <LegalSection title="Anonymous usage totals">
        <p>
          To plan capacity and improve the game, we keep anonymous totals: per
          hour, the number of connected players, open rooms and games; and per
          game, the number of players, the packs picked, whether it finished and
          how long it took. These totals contain no names, answers, room codes,
          room or player IDs, or IP addresses, and nothing about them is stored
          in your browser. They cannot identify you, and we keep them
          indefinitely.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <strong>Answers and votes:</strong> until the room closes, at most 2
            hours.
          </li>
          <li>
            <strong>Names, avatars and room details:</strong> deleted 24 hours
            after the room was created. Deletion runs every 15 minutes while the
            server is up; if the server was asleep, it runs as soon as it starts
            again.
          </li>
          <li>
            <strong>Backups:</strong> our database provider keeps a restore
            history, so deleted data can remain there for up to 6 more hours.
          </li>
          <li>
            <strong>Hosting logs:</strong> kept by our hosting providers for a
            short time under their own policies.
          </li>
          <li>
            <strong>Emails:</strong> as long as needed to deal with your
            message. Ask us and we will delete them.
          </li>
          <li>
            <strong>Browser storage:</strong> on your own device until you clear
            it (see below).
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Who processes it and where">
        <p>
          We use these service providers. They process data only to provide
          their service to us.
        </p>
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <strong>Vercel</strong> serves the website, from servers in the
            United States (Oregon) and a worldwide delivery network.
          </li>
          <li>
            <strong>Render</strong> runs the game server, in the United States
            (Oregon).
          </li>
          <li>
            <strong>Neon</strong> hosts the database, on Amazon Web Services in
            the United States (Oregon).
          </li>
          <li>
            <strong>Cloudflare</strong> provides our domain name system and
            forwards email sent to <SupportLink />, using servers worldwide.
          </li>
        </ul>
        <p>
          This means your information is stored and processed in the United
          States, outside Canada, the UK and the EU, where privacy laws differ.
          We do not sell or rent your information, and we do not share it for
          advertising.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          You must be 13 or older to play (see the{" "}
          <Link href="/terms" className="underline">
            Terms
          </Link>
          ). We do not knowingly collect information from children under 13. If
          you believe a child under 13 has played, email us and we will delete
          anything we can find.
        </p>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          Depending on where you live, you can ask to see, correct or delete
          your personal information, to limit or object to how we use it, or to
          get a copy of it. Email <SupportLink /> with the room code and name
          you used, if you have them. Most game data is deleted within a day,
          and we cannot link it to you without those details. We reply within 30
          days.
        </p>
        <p>
          You can also complain to a privacy regulator: in Canada, the Office of
          the Privacy Commissioner of Canada or, in Quebec, the Commission
          d&rsquo;accès à l&rsquo;information; in the UK, the Information
          Commissioner&rsquo;s Office; in the EU, your local data protection
          authority.
        </p>
      </LegalSection>

      <LegalSection title="Cookies and browser storage">
        <p>
          {siteName} sets no cookies and uses no analytics or advertising
          trackers. It saves a few small values in your browser&rsquo;s own
          storage. They never leave your device except the reconnect details,
          which are sent to our server only to put you back in your room.
          Because they are needed to play or only remember your choices, no
          consent banner is needed. You can delete them at any time in your
          browser settings.
        </p>
        <dl className="space-y-3">
          {browserStorageKeys.map((item) => (
            <div
              key={item.key}
              className="rounded-base border-2 border-border bg-background p-3"
            >
              <dt className="font-mono text-sm break-all">{item.key}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">
                {item.where} · {item.kind}
              </dd>
              <dd className="mt-1">{item.purpose}</dd>
            </div>
          ))}
        </dl>
      </LegalSection>

      <LegalSection title="Changes to this policy">
        <p>
          We will update this page before we change what we collect, for example
          before adding ads or analytics. We change the date at the top of this
          page with every update and point out important changes on the site.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Privacy questions and requests: <SupportLink />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
