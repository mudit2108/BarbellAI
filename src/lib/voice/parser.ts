import type { Exercise, WeightUnit } from "@/lib/types";
import { matchExercise } from "./exerciseMatcher";
import { normalizeNumberWords } from "./numberWords";

export interface ParsedSetCommand {
  exerciseId: string | null; // null if no confident match — user must pick
  exerciseNameRaw: string; // best-guess text, shown even if match failed
  sets: number | null;
  reps: number | null;
  weight: number | null;
  unit: WeightUnit | null;
  confidence: "high" | "low" | "none";
}

export interface VoiceCommandParser {
  parse(transcript: string, knownExercises: Exercise[]): Promise<ParsedSetCommand>;
}

const WEIGHT_RE = /(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilograms?|kilos?)\b/i;
const SETS_OF_REPS_RE = /(\d+)\s*sets?\s*(?:of|x|\*)\s*(\d+)\s*(?:reps?)?/i;
const REPS_FOR_SETS_RE = /(\d+)\s*reps?\s*for\s*(\d+)\s*sets?/i;
const N_X_M_RE = /(\d+)\s*x\s*(\d+)/i;
const BARE_REPS_RE = /(\d+)\s*reps?\b/i;

function unitFromMatch(raw: string): WeightUnit {
  return /kg|kilo/i.test(raw) ? "kg" : "lb";
}

// Ships first: free, offline, no API key, handles the formulaic phrasing
// workout logging naturally uses ("bench press 3 sets of 10 at 135 pounds").
// The VoiceCommandParser interface above is the swap boundary — a future
// LLMVoiceCommandParser calling a Next.js API route can replace this at the
// single getVoiceParser() call site with no changes anywhere else.
export class RuleBasedParser implements VoiceCommandParser {
  async parse(transcript: string, knownExercises: Exercise[]): Promise<ParsedSetCommand> {
    const normalized = normalizeNumberWords(transcript.toLowerCase().trim());
    let remainder = normalized;

    let weight: number | null = null;
    let unit: WeightUnit | null = null;
    const weightMatch = remainder.match(WEIGHT_RE);
    if (weightMatch) {
      weight = parseFloat(weightMatch[1]);
      unit = unitFromMatch(weightMatch[2]);
      remainder = remainder.replace(weightMatch[0], " ");
    }

    let sets: number | null = null;
    let reps: number | null = null;
    const setsOfReps = remainder.match(SETS_OF_REPS_RE);
    const repsForSets = remainder.match(REPS_FOR_SETS_RE);
    const nxm = remainder.match(N_X_M_RE);
    if (setsOfReps) {
      sets = parseInt(setsOfReps[1], 10);
      reps = parseInt(setsOfReps[2], 10);
      remainder = remainder.replace(setsOfReps[0], " ");
    } else if (repsForSets) {
      reps = parseInt(repsForSets[1], 10);
      sets = parseInt(repsForSets[2], 10);
      remainder = remainder.replace(repsForSets[0], " ");
    } else if (nxm) {
      sets = parseInt(nxm[1], 10);
      reps = parseInt(nxm[2], 10);
      remainder = remainder.replace(nxm[0], " ");
    } else {
      const bareReps = remainder.match(BARE_REPS_RE);
      if (bareReps) {
        reps = parseInt(bareReps[1], 10);
        sets = 1;
        remainder = remainder.replace(bareReps[0], " ");
      }
    }

    const exerciseNameRaw = remainder
      .replace(/\bat\b|\bfor\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const match = matchExercise(exerciseNameRaw, knownExercises);
    const exerciseId = match && match.score <= 0.4 ? match.exercise.id : null;

    const hasAllFields = exerciseId !== null && sets !== null && reps !== null && weight !== null;
    const hasSome = exerciseId !== null || sets !== null || reps !== null || weight !== null;
    const confidence: ParsedSetCommand["confidence"] = hasAllFields ? "high" : hasSome ? "low" : "none";

    return {
      exerciseId,
      exerciseNameRaw: exerciseNameRaw || transcript,
      sets,
      reps,
      weight,
      unit,
      confidence,
    };
  }
}

let parserInstance: VoiceCommandParser | null = null;

// Single seam for swapping in a server-backed (e.g. LLM) parser later.
export function getVoiceParser(): VoiceCommandParser {
  if (!parserInstance) parserInstance = new RuleBasedParser();
  return parserInstance;
}
