"use client";

import { useEffect } from "react";
import type { Exercise } from "@/lib/types";
import { getVoiceParser, type ParsedSetCommand } from "@/lib/voice/parser";
import { useSpeechRecognition } from "@/lib/voice/speechRecognition";

interface VoiceCaptureButtonProps {
  exercises: Exercise[];
  onResult: (result: ParsedSetCommand, rawTranscript: string) => void;
}

export function VoiceCaptureButton({ exercises, onResult }: VoiceCaptureButtonProps) {
  const { isSupported, isListening, transcript, error, start } = useSpeechRecognition();

  useEffect(() => {
    if (!transcript) return;
    getVoiceParser()
      .parse(transcript, exercises)
      .then((result) => onResult(result, transcript));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcript]);

  if (!isSupported) {
    return (
      <p className="text-xs text-gray-500">Voice input works best in Chrome — use manual entry below.</p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={start}
        disabled={isListening}
        aria-label="Log a set by voice"
        className={`flex h-14 w-14 items-center justify-center rounded-full text-2xl text-white ${
          isListening ? "animate-pulse bg-red-500" : "bg-blue-600"
        }`}
      >
        🎙
      </button>
      {isListening && <p className="text-xs text-gray-500">Listening…</p>}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
