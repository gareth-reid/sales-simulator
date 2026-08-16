import { NextRequest, NextResponse } from "next/server";
import { structuredCall } from "@/lib/anthropic";
import { CONCEPT_LABELS, deriveKnowledge, deriveRules } from "@/engine/training";
import type { LearningEvent } from "@/engine/types";

export interface CheatSheet {
  pipeline: string[];
  discovery: string[];
  whoToInvolve: { role: string; when: string }[];
  beforeQuote: string[];
  whenThingsGoWrong: { situation: string; instinct: string }[];
  language: { term: string; meaning: string }[];
  myFiveLessons: string[];
  myFiveScenarios: string[];
  questionsForThermo: string[];
}

const CHEAT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    pipeline: { type: "array", items: { type: "string" } },
    discovery: { type: "array", items: { type: "string" } },
    whoToInvolve: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { role: { type: "string" }, when: { type: "string" } },
        required: ["role", "when"],
      },
    },
    beforeQuote: { type: "array", items: { type: "string" } },
    whenThingsGoWrong: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { situation: { type: "string" }, instinct: { type: "string" } },
        required: ["situation", "instinct"],
      },
    },
    language: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { term: { type: "string" }, meaning: { type: "string" } },
        required: ["term", "meaning"],
      },
    },
    myFiveLessons: { type: "array", items: { type: "string" } },
    myFiveScenarios: { type: "array", items: { type: "string" } },
    questionsForThermo: { type: "array", items: { type: "string" } },
  },
  required: [
    "pipeline",
    "discovery",
    "whoToInvolve",
    "beforeQuote",
    "whenThingsGoWrong",
    "language",
    "myFiveLessons",
    "myFiveScenarios",
    "questionsForThermo",
  ],
};

function summariseStore(events: LearningEvent[]): string {
  const knowledge = deriveKnowledge(events);
  const rules = deriveRules(events);
  const situations = Array.from(new Set(events.map((e) => e.situation))).slice(-30);
  const principles = Array.from(new Set(events.flatMap((e) => e.principles)));
  const byConcept: Record<string, { strong: number; weak: number }> = {};
  for (const e of events) {
    byConcept[e.concept] ??= { strong: 0, weak: 0 };
    if (e.assessment === "strong") byConcept[e.concept].strong++;
    if (e.assessment === "weak") byConcept[e.concept].weak++;
  }
  const conceptLines = Object.entries(byConcept)
    .map(([c, v]) => `  ${CONCEPT_LABELS[c] ?? c}: ${v.strong} strong / ${v.weak} weak`)
    .join("\n");

  return `Total learning records: ${events.length}
KNOW (demonstrated repeatedly): ${knowledge.know.join(", ") || "—"}
RECOGNISE (understood, inconsistent): ${knowledge.recognise.join(", ") || "—"}
NEED TO PRACTISE: ${knowledge.practise.join(", ") || "—"}
Auto-learned rules (recurring weak patterns): ${rules.map((r) => r.text).join(" | ") || "none yet"}
Concept performance:
${conceptLines || "  (none yet)"}
Principles surfaced: ${principles.join(" | ") || "—"}
Situations worked (recent): ${situations.join(" | ") || "—"}`;
}

export async function POST(req: NextRequest) {
  try {
    const { events } = (await req.json()) as { events: LearningEvent[] };
    const list = Array.isArray(events) ? events : [];

    const sheet = await structuredCall<CheatSheet>({
      system: `You generate a highly compressed 1–2 page interview cheat sheet for a technical/scientific professional moving into a commercial account-management role (ANZ scientific / laboratory-automation sales). It must be designed for review IMMEDIATELY before an interview: punchy, concrete, memory-trigger style — not prose paragraphs.

Personalise it from the user's own training history below. Where the history is thin, fall back to sound, generic commercial fundamentals for this domain, but bias toward the concepts the user has actually worked and their weak areas.

USER TRAINING HISTORY:
${summariseStore(list)}

Produce these sections:
- pipeline: 4–7 bullets — the key pipeline stages and what actually matters at each.
- discovery: 5–8 sharp discovery questions worth remembering.
- whoToInvolve: internal roles (Applications, Product, Service, Digital/Informatics, Commercial Manager, Finance/Contracts/Legal) → one line on when and why to involve them.
- beforeQuote: a short pre-quote checklist (5–8 items).
- whenThingsGoWrong: common situations → first commercial instinct (quote-too-early, price objection, sponsor leaves, competitor undercuts, deal goes quiet, implementation issue, project completes).
- language: 8–14 highest-value commercial terms → one-sentence meaning.
- myFiveLessons: exactly the user's most important personal lessons drawn from their weak patterns and learned rules (up to 5). If they have none yet, give 5 fundamentals framed as rules.
- myFiveScenarios: up to 5 one-line memory triggers drawn from situations the user actually worked (phrase as reusable patterns, never as real employment).
- questionsForThermo: 5–8 company-specific process questions the simulator cannot legitimately answer and the user should ask the real employer (e.g. formal quoting workflow, discount authority, account ownership model, CRM/forecast cadence, Applications engagement model, Service handoff, regional portfolio structure).

Integrity: never phrase simulated experience as real work history. Return ONLY the structured object.`,
      user: "Generate my interview cheat sheet.",
      schema: CHEAT_SCHEMA,
      effort: "medium",
      maxTokens: 3500,
    });

    return NextResponse.json({ sheet });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
