import Image from "next/image";

// Logos for official prompt packs, keyed by the server's pack slug. Pack names and slugs
// come from the server; a pack missing here shows its name as text instead.
export const packLogos: Record<
  string,
  { src: string; width: number; height: number }
> = {
  original: { src: "/sonk/packs/original.png", width: 654, height: 348 },
  nsfw: { src: "/sonk/packs/nsfw.png", width: 644, height: 335 },
};

/** The pack's logo, with its name as the alt text, or the name alone when it has none. */
export function PackLogo({ slug, title }: { slug: string; title: string }) {
  const logo = Object.hasOwn(packLogos, slug) ? packLogos[slug] : undefined;
  if (!logo) return <>{title}</>;
  return (
    <Image
      src={logo.src}
      alt={title}
      width={logo.width}
      height={logo.height}
      className="h-auto max-h-20 w-36 max-w-full object-contain"
    />
  );
}
