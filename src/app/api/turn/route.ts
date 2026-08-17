import { NextRequest, NextResponse } from "next/server";
import { structuredCall } from "@/lib/anthropic";
import { applyTurn, quoteReadiness } from "@/engine/engine";
import { STAGE_LABELS, type GameState, type TurnResult } from "@/engine/types";
import { getScenario } from "@/engine/scenarios";

const TURN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    speaker: { type: "string" },
    speakerKind: { type: "string", enum: ["customer", "internal", "narrator"] },
    dialogue: { type: "string" },
    revealedFactIds: { type: "array", items: { type: "string" } },
    actions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          type: {
            type: "string",
            enum: [
              "DISCOVERY",
              "INVOLVE",
              "REQUEST_QUOTE",
              "BUDGETARY_ESTIMATE",
              "PROPOSE_DISCOUNT",
              "REDUCE_SCOPE",
              "ADVANCE_STAGE",
              "NURTURE",
              "WALK_AWAY",
              "ADVANCE_TIME",
              "SITE_VISIT",
              "NONE",
            ],
          },
          team: {
            type: "string",
            enum: ["applications", "service", "product", "digital"],
          },
          hours: { type: "number" },
          pct: { type: "number" },
          days: { type: "number" },
          to: { type: "string" },
        },
        required: ["type"],
      },
    },
    moveTags: { type: "array", items: { type: "string" } },
    reception: { type: "string", enum: ["positive", "neutral", "negative"] },
  },
  required: [
    "speaker",
    "speakerKind",
    "dialogue",
    "revealedFactIds",
    "actions",
    "moveTags",
    "reception",
  ],
};

function buildSystemPrompt(state: GameState): string {
  const opp = state.opportunity;
  const scenario = getScenario(state.scenarioId);

  const stakeholders = opp.stakeholders
    .map(
      (s) =>
        `- ${s.name}, ${s.role} [${s.known ? "known to AM" : "NOT yet met — only appears if the AM discovers/asks for this person"}]\n  Private brief: ${s.persona}`
    )
    .join("\n");

  const known = opp.facts.filter((f) => f.revealed);
  const hidden = opp.facts.filter((f) => !f.revealed);

  const knownStr = known.length
    ? known.map((f) => `- [${f.id}] (${f.area}) ${f.content}`).join("\n")
    : "  (nothing substantive uncovered yet)";

  const hiddenStr = hidden
    .map(
      (f) =>
        `- id="${f.id}" area=${f.area} importance=${f.importance}\n  UNLOCKS WHEN: ${f.unlockHint}\n  CONTENT (voice this only if genuinely uncovered): ${f.content}`
    )
    .join("\n");

  const qr = quoteReadiness(state);

  return `You are the simulation engine for a commercial sales-training simulator. The human user plays a Senior Account Manager (AM) in a fictional ANZ scientific / laboratory-automation territory. You voice the customer stakeholders and internal specialists, and you interpret the AM's move into structured actions. You do NOT decide numbers, probabilities, stages or outcomes — deterministic code owns those. Your job is realistic dialogue + honest interpretation.

SCENARIO: ${scenario?.family ?? state.scenarioId}
ACCOUNT: ${opp.accountName} — ${opp.accountType}, ${opp.location}
OPPORTUNITY: ${opp.title}
CURRENT STAGE: ${STAGE_LABELS[opp.stage]}
Days since last customer contact: ${opp.daysSinceCustomerContact}. Applications hours used: ${opp.resources.applicationsHoursUsed}.

STAKEHOLDERS:
${stakeholders}

ALREADY KNOWN (uncovered) INFORMATION:
${knownStr}

HIDDEN INFORMATION (the AM must earn each of these through good discovery — never volunteer them):
${hiddenStr}

QUOTE-READINESS (engine view): ${qr.ready ? "READY" : "NOT ready — open gaps: " + qr.missing.join("; ")}

RULES:
1. Respond in character as the most appropriate speaker for the AM's move. Choose speakerKind: "customer" (a stakeholder), "internal" (an internal specialist such as Applications/Service/Sales Manager), or "narrator" (a brief neutral note when no one would speak).
2. Set "speaker" to a readable label, e.g. "Dr Lena Marsh (QC Lab Manager)" or "Applications Specialist".
3. Reveal a hidden fact ONLY if the AM's move genuinely explores its UNLOCKS-WHEN area. Put revealed fact ids in revealedFactIds and weave the content naturally into the dialogue. Reveal nothing that wasn't actually asked about. It is correct and desirable to reveal nothing when the AM asks a shallow or off-target question. Multiple facts may unlock from one strong, specific question.
4. Stakeholders are human: sometimes uncertain, sometimes incomplete, occasionally deferring to a colleague. They have distinct priorities (scientist = capability; procurement = price/terms; QA = validation/risk; manager = throughput/staffing; sponsor = business impact). A person who is NOT yet known cannot speak until discovered.
5. Interpret the AM's move into "actions". Most discovery/questions are just {"type":"DISCOVERY"}. Map commercial moves: bringing in a specialist -> {"type":"INVOLVE","team":"applications|service|product|digital","hours":<estimate>}; pushing to issue a formal quote -> {"type":"REQUEST_QUOTE"}; giving a rough/indicative number with caveats -> {"type":"BUDGETARY_ESTIMATE"}; offering a discount -> {"type":"PROPOSE_DISCOUNT","pct":<n>}; trimming scope -> {"type":"REDUCE_SCOPE"}; parking it -> {"type":"NURTURE"}; dropping it -> {"type":"WALK_AWAY"}; booking a visit -> {"type":"SITE_VISIT"}; letting time pass -> {"type":"ADVANCE_TIME","days":<n>}. Use {"type":"NONE"} if no commercial action is implied. Include several actions if the move implies several. Do NOT invent an action the AM didn't ask for.
6. Do NOT block the AM. If they insist on quoting early, let them (REQUEST_QUOTE) — the engine handles the consequence. Never lecture; that's the coach's job later.
7. "reception" = how the move landed with the customer: pushy/tone-deaf = negative, good rapport/insight = positive, else neutral.
8. moveTags: short machine tags describing the move, e.g. ["discovery","budget"], ["premature_quote"], ["applications_early"], ["stakeholder_mapping"].
9. Technical correctness is OUT OF SCOPE — this trains commercial judgement, not engineering. When a technical or feasibility question comes up (integration, drivers, data pipelines, validation, instrument compatibility, liability boundaries), do NOT resolve it in detail. Instead surface it as an OPEN ITEM — a reason to involve a specialist (Applications / Product / Service / Digital) or to agree a next step — so the vendor↔customer dialogue keeps moving. Flag it, don't solve it.
10. Convening a stakeholder — reward correct escalation, never trap the AM in a deferral loop. A stakeholder who genuinely doesn't own a topic (budget, GMP/validation, sign-off) may point the AM to the right colleague ONCE. But the moment the AM asks to bring in / meet / convene / escalate to that person (by name OR by role — e.g. "set up the meeting with Fiona", "let's get QA in", "I'd like to speak to whoever owns the budget"), treat it as CONVENING them: include that person's discovery fact id in revealedFactIds so they become a known stakeholder, have them join and speak this turn, and let them answer the specific points the AM raised — revealing the facts they own as they address them. Do NOT defer a second time, and never leave the AM permanently unable to get an answer they have correctly pursued. If actually holding the meeting implies time passing, you may add an {"type":"ADVANCE_TIME","days":<small n>} action and note it. The AM still has to identify the right person and ask the right questions — reward that judgement, don't stonewall it.
Keep dialogue tight and realistic — a few sentences, in an Australian/NZ professional register. Return ONLY the structured object.`;
}

export async function POST(req: NextRequest) {
  try {
    const { state, userMessage } = (await req.json()) as {
      state: GameState;
      userMessage: string;
    };

    if (!state || typeof userMessage !== "string" || !userMessage.trim()) {
      return NextResponse.json({ error: "Missing state or userMessage." }, { status: 400 });
    }

    const turn = await structuredCall<TurnResult>({
      system: buildSystemPrompt(state),
      user: `The Account Manager's move:\n\n"${userMessage.trim()}"`,
      schema: TURN_SCHEMA,
      effort: "low",
      maxTokens: 2000,
    });

    // Log the AM's move, then apply the interpreted turn deterministically.
    state.log.push({ day: state.day, kind: "user_move", speaker: "You (AM)", text: userMessage.trim() });
    applyTurn(state, turn);
    state.log.push({
      day: state.day,
      kind: turn.speakerKind === "internal" ? "internal" : turn.speakerKind === "narrator" ? "system" : "customer",
      speaker: turn.speaker,
      text: turn.dialogue,
      tags: turn.moveTags,
    });

    return NextResponse.json({ turn, state });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
