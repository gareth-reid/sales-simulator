import { NextRequest, NextResponse } from "next/server";
import { structuredCall } from "@/lib/anthropic";
import {
  computeProbability,
  discoveryCoverage,
  quoteReadiness,
} from "@/engine/engine";
import { DISCOVERY_AREA_LABELS, STAGE_LABELS, type GameState } from "@/engine/types";

export interface CoachReview {
  whatWorked: string;
  whatMissed: string;
  riskCreated: string;
  alternative: string;
  principle: string;
  dimensions: { name: string; score: number; note: string }[];
}

const COACH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    whatWorked: { type: "string" },
    whatMissed: { type: "string" },
    riskCreated: { type: "string" },
    alternative: { type: "string" },
    principle: { type: "string" },
    dimensions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          score: { type: "integer" },
          note: { type: "string" },
        },
        required: ["name", "score", "note"],
      },
    },
  },
  required: ["whatWorked", "whatMissed", "riskCreated", "alternative", "principle", "dimensions"],
};

function buildSystem(state: GameState): string {
  const opp = state.opportunity;
  const coverage = discoveryCoverage(state);
  const coverageStr = Object.entries(coverage)
    .map(([area, v]) => `  ${DISCOVERY_AREA_LABELS[area as keyof typeof DISCOVERY_AREA_LABELS] ?? area}: ${Math.round(v * 100)}%`)
    .join("\n");

  const missedCritical = opp.facts
    .filter((f) => !f.revealed && f.importance === 3)
    .map((f) => `  - (${f.area}) ${f.content}`)
    .join("\n");

  const qr = quoteReadiness(state);
  const prob = Math.round(computeProbability(opp.scores) * 100);

  const recentLog = state.log
    .slice(-24)
    .map((e) => `[day ${e.day}] ${e.speaker ? e.speaker + ": " : ""}${e.text}`)
    .join("\n");

  return `You are the Commercial Coach in a sales-training simulator. You review the Account Manager's (AM) decisions AFTER the fact. You are candid and specific — never flatter. It is expected and useful to point out what was technically sensible but commercially premature, effort spent without improving qualification, or protecting an opportunity out of sunk cost. Base every claim on the evidence below; do not invent events.

You may see the engine's hidden state; the AM cannot. Deal-critical facts the AM has NOT yet uncovered are the clearest coaching material.

ACCOUNT: ${opp.accountName} — ${opp.title}
STAGE: ${STAGE_LABELS[opp.stage]} | Estimated value: $${opp.estimatedValue.toLocaleString()} | Modelled win probability: ${prob}%
Applications hours used: ${opp.resources.applicationsHoursUsed} | Days since customer contact: ${opp.daysSinceCustomerContact}
Engine flags raised: ${opp.flags.length ? opp.flags.join(", ") : "none"}
Quote readiness: ${qr.ready ? "READY" : "NOT ready — open gaps: " + qr.missing.join("; ")}

Discovery coverage by area:
${coverageStr}

Deal-critical information still UNDISCOVERED by the AM:
${missedCritical || "  (none — all deal-critical facts uncovered)"}

Recent activity log:
${recentLog}

Write the review. Be concrete about THIS opportunity, not generic sales theory. Sections:
- whatWorked: the strongest commercial reasoning shown (be honest if it's thin).
- whatMissed: the most important information, stakeholder or step overlooked — tie to a specific undiscovered fact or gap where possible.
- riskCreated: the concrete downside the AM has introduced or left open.
- alternative: one or two reasonable alternative approaches from here.
- principle: one short underlying commercial principle (plain English, no acronym drills).
Then score these dimensions 1–10 with a one-line note each (only those relevant to what's happened): Discovery, Qualification, Customer Orientation, Commercial Judgement, Technical Resource Management, Stakeholder Management, Pipeline Discipline, Follow-Up. Narrative matters more than the numbers. Return ONLY the structured object.`;
}

export async function POST(req: NextRequest) {
  try {
    const { state } = (await req.json()) as { state: GameState };
    if (!state) {
      return NextResponse.json({ error: "Missing state." }, { status: 400 });
    }

    const review = await structuredCall<CoachReview>({
      system: buildSystem(state),
      user: "Review the Account Manager's handling of this opportunity so far.",
      schema: COACH_SCHEMA,
      effort: "medium",
      maxTokens: 2500,
    });

    return NextResponse.json({ review });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
