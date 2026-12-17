"use client";

import clsx from "clsx";
import { useEffect } from "react";
import { MicIcon } from "@/components/ui/icons";
import type { Exercise } from "@/lib/types";
import { getVoiceParser, type ParsedSetCommand } from "@/lib/voice/parser";
import { useSpeechRecognition } from "@/lib/voice/speechRecognition";

interface VoiceCaptureButtonProps {
  exercises: Exercise[];
  onResult: (result: ParsedSetCommand, rawTranscript: string) => void;
}

// The "Say a set" card: big mic button plus a hint, listening state and errors.
export function VoiceCaptureButton({ exercises, onResult }: VoiceCaptureButtonProps) {
  const { isSupported, isListening, transcript, error, start } = useSpeechRecognition();

  useEffect(() => {
    if (!transcript) return;
    getVoiceParser()
      .parse(transcript, exercises)
      .then((result) => onResult(result, transcript));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcript]);

  return (
    <section className="flex items-center gap-3.5 rounded-card border border-line bg-surface p-3.5 lg:gap-4 lg:p-5">
      <button
        type="button"
        onClick={start}
        disabled={!isSupported || isListening}
        aria-label="Log a set by voice"
        className={clsx(
          "flex size-14 shrink-0 items-center justify-center rounded-full transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          !isSupported
            ? "cursor-not-allowed border border-line-strong text-subtle"
            : isListening
              ? "animate-pulse bg-accent text-accent-ink ring-4 ring-accent/25"
              : "bg-accent text-accent-ink hover:bg-accent-hover",
        )}
      >
        <MicIcon size={26} />
      </button>
      <div className="flex min-w-0 flex-col gap-0.5 lg:gap-1">
        {!isSupported ? (
          <>
            <span className="text-base font-semibold lg:text-[15px]">Voice isn&apos;t available here</span>
            <span className="text-[13px] leading-[18px] text-fg-3">
              Voice input works best in Chrome — use manual entry below.
            </span>
          </>
        ) : (
          <>
            <span className="text-base font-semibold lg:text-[15px]" aria-live="polite">
              {isListening ? "Listening…" : "Say a set"}
            </span>
            <span className="text-[13px] leading-[18px] text-fg-3">“bench press 1 set of 8 at 60 kilos”</span>
            {error ? (
              <span className="text-xs text-pink">{error}</span>
            ) : (
              <span className="text-[11px] text-muted lg:text-xs">Works best in Chrome.</span>
            )}
          </>
        )}
      </div>
    </section>
  );
}
