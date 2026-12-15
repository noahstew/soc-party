import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, SupportLink } from "@/components/legal-page";
import { pageMetadata, siteName } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: `Terms of Use | ${siteName}`,
  description:
    "The rules for playing on sonk.party: who can play, what not to post, and how to report a problem.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="2026-12-15">
      <p>
        These terms apply when you use {siteName}. By creating or joining a
        room, you agree to them. If you do not agree, please do not play.
      </p>

      <LegalSection title="Who runs sonk.party">
        <p>
          {siteName} is an independent project based in Canada. In these terms,
          &ldquo;we&rdquo; and &ldquo;us&rdquo; mean its operator. You can reach
          us at <SupportLink />.
        </p>
      </LegalSection>

      <LegalSection title="Who can play">
        <p>
          You must be at least 13 years old to use {siteName}. If you are under
          the age of majority where you live, check with a parent or guardian
          before you play.
        </p>
      </LegalSection>

      <LegalSection title="Playing fair">
        <p>
          Other players see your name and your answers. You are responsible for
          what you type. Do not use a name or write an answer that:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li>harasses, bullies or threatens anyone</li>
          <li>attacks people for who they are, or promotes hate</li>
          <li>sexualises children in any way</li>
          <li>is illegal, or encourages something illegal</li>
          <li>
            shares someone else&rsquo;s personal information, such as their full
            name, address, phone number or school
          </li>
          <li>pretends to be someone else to mislead or harm them</li>
        </ul>
        <p>
          Do not try to break, overload or get around the limits of the service,
          and do not use it to send spam.
        </p>
      </LegalSection>

      <LegalSection title="Rooms">
        <p>
          The player who creates a room owns it and can remove players from it.
          We may also remove players, close rooms or block access, without
          notice, to keep the service working and safe.
        </p>
        <p>
          Some prompt packs, such as &ldquo;Mature (18+)&rdquo;, are for adults
          only. The room owner chooses the packs and is responsible for picking
          ones that suit everyone in the room. Players under 18 must not play
          with these packs.
        </p>
      </LegalSection>

      <LegalSection title="Reporting a problem">
        <p>
          To report a player, a name, an answer, a prompt or anything else that
          breaks these terms, email <SupportLink />. If you can, include the
          room code, the time and what happened. We do not keep answers after a
          room closes, so a clear description helps. We read every report and
          may block access when needed.
        </p>
      </LegalSection>

      <LegalSection title="A free playtest">
        <p>
          {siteName} is free and is in an early playtest. It is provided
          &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties
          of any kind. We do not promise that it will always be online, that a
          game will finish, or that anything will be saved. A game can end
          without warning, for example when we update the service.
        </p>
        <p>
          The site does not show ads today. We may add ads, or other ways to pay
          for the service, in the future. If we do, we will update these terms
          and our{" "}
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>{" "}
          before they start.
        </p>
      </LegalSection>

      <LegalSection title="Limits on our liability">
        <p>
          As far as the law allows, we are not liable for any indirect or
          consequential loss, or for what other players say or do. Because the
          service is free, our total liability to you for any claim is limited
          to zero dollars. Nothing in these terms takes away rights that the law
          where you live says cannot be waived.
        </p>
      </LegalSection>

      <LegalSection title="Content and ownership">
        <p>
          The games, prompts, artwork, music and code on {siteName} belong to us
          or to the people who licensed them to us. Do not copy them except to
          play.
        </p>
        <p>
          Your answers stay yours. By typing a name or an answer, you let us
          show it to the other players in your room during the game. We do not
          use your answers for anything else.
        </p>
      </LegalSection>

      <LegalSection title="Accessibility">
        <p>
          We want everyone to be able to play {siteName}. The site aims to work
          with a keyboard alone, to show clearly where the keyboard focus is,
          and to respect your device&rsquo;s reduced-motion setting. Answering
          and voting have time limits that cannot be extended, because the game
          is played live against the other players.
        </p>
        <p>
          We have checked the site with automated axe scans and by playing a
          full game with only a keyboard. It has not been tested with screen
          readers or with Windows high-contrast mode, so parts of it may not
          work well there.
        </p>
        <p>
          If something makes it hard for you to play, email <SupportLink /> and
          tell us what happened and which device and browser you used.
        </p>
      </LegalSection>

      <LegalSection title="Changes to these terms">
        <p>
          We may update these terms. When we do, we change the date at the top
          of this page, and we point out important changes on the site. Playing
          after a change means you accept the new terms.
        </p>
      </LegalSection>

      <LegalSection title="Governing law">
        <p>
          These terms are governed by the laws of the Province of Saskatchewan
          and the federal laws of Canada that apply there.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions, feedback and reports: <SupportLink />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
