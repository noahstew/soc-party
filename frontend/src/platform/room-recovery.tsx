import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export type Recovery = { code: string; state: "reconnecting" | "failed" };

/** Shown while a reload restores a saved seat, instead of the admission form. */
export function RoomRecovery({
  recovery,
  onRetry,
  onHome,
}: {
  recovery: Recovery;
  onRetry: () => void;
  onHome: () => void;
}) {
  const reconnecting = recovery.state === "reconnecting";
  return (
    <section
      aria-label="Room recovery"
      className="mx-auto w-full max-w-lg"
      aria-busy={reconnecting}
    >
      <Card className="items-center gap-6 px-6 py-10 text-center sm:px-10">
        <h1>
          <Brand />
        </h1>
        <p role="status" className="font-heading text-lg">
          {reconnecting
            ? `Reconnecting to room ${recovery.code}…`
            : `Room ${recovery.code} is not answering.`}
        </p>
        <p className="text-sm text-muted-foreground">
          {reconnecting
            ? "Your seat is saved. The server can take up to a minute to wake up."
            : "Your seat is still saved on this device."}
        </p>
        {!reconnecting && (
          <div className="flex gap-3">
            <Button variant="neutral" onClick={onHome}>
              Return home
            </Button>
            <Button onClick={onRetry}>Try again</Button>
          </div>
        )}
      </Card>
    </section>
  );
}
