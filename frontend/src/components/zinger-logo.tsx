import Image from "next/image";

/** `compact` is the in-game header size: small on phones, full size from `sm`. */
export function ZingerLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Image
      src="/zinger/logo.png"
      alt="Zinger"
      width={715}
      height={384}
      className={`object-contain ${compact ? "h-10 w-20 sm:h-20 sm:w-40" : "h-auto w-40 max-w-full"}`}
    />
  );
}
