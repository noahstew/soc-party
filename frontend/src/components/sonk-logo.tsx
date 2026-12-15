import Image from "next/image";

/** `compact` is the in-game header size: small on phones, full size from `sm`. */
export function SonkLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Image
      src="/sonk/logo.png"
      alt="sonk"
      width={715}
      height={384}
      className={`object-contain ${compact ? "h-10 w-20 sm:h-20 sm:w-40" : "h-auto w-40 max-w-full"}`}
    />
  );
}
