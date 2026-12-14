"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useAudio, type AudioTrack } from "@/lib/use-audio";

function useSavedVolume(key: string) {
  const [volume, setVolume] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null && Number.isFinite(Number(saved)))
        return Math.max(0, Math.min(1, Number(saved)));
    } catch {
      /* Storage is optional. */
    }
    return 1;
  });
  const save = (value: number) => {
    setVolume(value);
    try {
      localStorage.setItem(key, String(value));
    } catch {
      /* Storage is optional. */
    }
  };
  return [volume, save] as const;
}

/** One row of the settings grid: mute button, label and slider. */
function VolumeRow({
  label,
  icon,
  volume,
  muted,
  onVolumeChange,
  onMutedChange,
}: {
  label: string;
  icon: ReactNode;
  volume: number;
  muted: boolean;
  onVolumeChange: (volume: number) => void;
  onMutedChange: (muted: boolean) => void;
}) {
  const id = useId();
  return (
    <>
      <Button
        variant="neutral"
        size="icon"
        aria-label={`${muted ? "Unmute" : "Mute"} ${label.toLowerCase()}`}
        onClick={() => onMutedChange(!muted)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          {icon}
        </svg>
      </Button>
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min="0"
        max="100"
        value={volume * 100}
        className="w-full min-w-0 accent-main"
        onChange={(event) => onVolumeChange(Number(event.target.value) / 100)}
      />
    </>
  );
}

export function AudioController({ track }: { track: AudioTrack | null }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [musicVolume, setMusicVolume] = useSavedVolume(
    "sonk-party.music-volume",
  );
  const [musicMuted, setMusicMuted] = useState(false);
  const [effectsVolume, setEffectsVolume] = useSavedVolume(
    "sonk-party.effects-volume",
  );
  const [effectsMuted, setEffectsMuted] = useState(false);
  useAudio(
    track,
    { volume: musicVolume, muted: musicMuted },
    { volume: effectsVolume, muted: effectsMuted },
  );

  // Touch presses outside do not always move focus, so blur alone misses them.
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside, true);
    return () =>
      document.removeEventListener("pointerdown", closeOutside, true);
  }, [open]);

  return (
    <div
      ref={root}
      // Focusable so presses on labels, padding and Safari's unfocusable controls
      // keep focus in here instead of dropping it, which would close the menu.
      tabIndex={-1}
      className="fixed top-4 right-4 z-40 outline-none"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <Button
        ref={trigger}
        variant="neutral"
        size="icon"
        aria-label="Audio settings"
        aria-expanded={open}
        aria-controls="audio-settings"
        onClick={() => setOpen(!open)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="m9 3-.7 3-2 .9-2.7-.8-2 3.4L3.8 12l-2.2 2.5 2 3.4 2.7-.8 2 .9.7 3h4l.7-3 2-.9 2.7.8 2-3.4L18.2 12l2.2-2.5-2-3.4-2.7.8-2-.9L13 3Z" />
          <circle cx="11" cy="12" r="3" />
        </svg>
      </Button>
      {open && (
        <div
          id="audio-settings"
          role="group"
          aria-label="Audio controls"
          className="absolute top-full right-0 mt-2 grid w-max max-w-[calc(100vw-2rem)] grid-cols-[auto_auto_minmax(0,7rem)] items-center gap-3 rounded-base border-2 border-border bg-secondary-background p-3 shadow-shadow"
        >
          <VolumeRow
            label="Music"
            icon={
              <>
                <path d="M9 18V6l11-2v12" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="17" cy="16" r="3" />
                {musicMuted && <path d="m3 3 18 18" />}
              </>
            }
            volume={musicVolume}
            muted={musicMuted}
            onVolumeChange={setMusicVolume}
            onMutedChange={setMusicMuted}
          />
          <VolumeRow
            label="Sound effects"
            icon={
              <>
                <path d="M11 5 6 9H3v6h3l5 4Z" />
                <path
                  d={
                    effectsMuted
                      ? "m16 9 6 6m0-6-6 6"
                      : "M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"
                  }
                />
              </>
            }
            volume={effectsVolume}
            muted={effectsMuted}
            onVolumeChange={setEffectsVolume}
            onMutedChange={setEffectsMuted}
          />
        </div>
      )}
    </div>
  );
}
