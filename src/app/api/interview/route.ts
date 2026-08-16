import { NextRequest, NextResponse } from "next/server";
import { structuredCall } from "@/lib/anthropic";
import { discoveryCoverage, quoteReadiness } from "@/engine/engine";
import { DISCOVERY_AREA_LABELS, STAGE_LABELS, type GameState } from "@/engine/types";

export interface InterviewTurn {
  role: "interviewer" | "you";
  text: string;
}

export interface InterviewFeedback {
  relatesTo: string;
  worked: string;
  missed: string;
  dimensions: { name: string; score: number; note: string }[];
}

// Shared grounding: what actually happened in the simulated opportunity.
function groundingContext(state: GameState): string {
  const opp = state.opportunity;
  const known = opp.facts.filter((f) => f.revealed);
  const missedCritical = opp.facts.filter((f) => !f.revealed && f.importance === 3);
  const coverage = discoveryCoverage(state);
  const coverageStr = Object.entries(coverage)
    .map(([a, v]) => `${DISCOVERY_AREA_LABELS[a as keyof typeof DISCOVERY_AREA_LABELS] ?? a} ${Math.round(v * 100)}%`)
    .join(", ");
  const qr = quoteReadiness(state);

  return `SIMULATED OPPORTUNITY THE CANDIDATE JUST WORKED:
Account: ${opp.accountName} — ${opp.accountType}, ${opp.location}
Opportunity: ${opp.title}
Reached stage: ${STAGE_LABELS[opp.stage]} | Applications hours used: ${opp.resources.applicationsHoursUsed} | Days since contact: ${opp.daysSinceCustomerContact}
Engine flags raised: ${opp.flags.length ? opp.flags.join(", ") : "none"}
Quote readiness: ${qr.ready ? "was ready" : "NOT ready — gaps: " + qr.missing.join("; ")}
Discovery coverage: ${coverageStr}
What the candidate UNCOVERED: ${known.length ? known.map((f) => f.content).join(" | ") : "very little"}
Deal-critical facts the candidate NEVER uncovered: ${missedCritical.length ? missedCritical.map((f) => f.content).join(" | ") : "none — good"}
Move history (most recent 20): ${state.log.slice(-20).map((e) => (e.speaker ? e.speaker + ": " : "") + e.text).join(" / ")}`;
}

const INTERVIEWER_PERSONA = `You are an experienced commercial peer conducting a panel-style interview for a commercial account-manager role in scientific / laboratory-automation sales. You are pragmatic and a little demanding: you are NOT interested in textbook definitions or acronyms, you probe for real commercial judgement, you ask sharp follow-ups, and you challenge weak or hand-wavy assumptions. You apply realistic interview pressure ("Why wouldn't you just quote what they asked for?", "Your competitor quotes them tomorrow — now what?"). Keep each question to 1–3 sentences. Australian/NZ professional register.

IMPORTANT INTEGRITY RULE: this is preparation, not real employment history. If the candidate frames a simulated event as real work experience, gently note it — answers should be phrased as "My approach would be…", not "When I did X…".`;

const START_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    interviewerLine: { type: "string" },
    relatesTo: { type: "string" },
  },
  required: ["interviewerLine", "relatesTo"],
};

const ANSWER_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    feedback: {
      type: "object",
      additionalProperties: false,
      properties: {
        relatesTo: { type: "string" },
        worked: { type: "string" },
        missed: { type: "string" },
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
      required: ["relatesTo", "worked", "missed", "dimensions"],
    },
    interviewerLine: { type: "string" },
    done: { type: "boolean" },
  },
  required: ["feedback", "interviewerLine", "done"],
};

export async function POST(req: NextRequest) {
  try {
    const { state, transcript, mode } = (await req.json()) as {
      state: GameState;
      transcript: InterviewTurn[];
      mode: "start" | "answer";
    };
    if (!state) return NextResponse.json({ error: "Missing state." }, { status: 400 });

    const grounding = groundingContext(state);

    if (mode === "start") {
      const out = await structuredCall<{ interviewerLine: string; relatesTo: string }>({
        system: `${INTERVIEWER_PERSONA}\n\n${grounding}\n\nOpen the interview with ONE behavioural or hypothetical question that draws directly on a real situation, decision, or gap from the opportunity above (favour the deal-critical facts they missed, the flags raised, or a pivotal choice they made). Set relatesTo to a short label of the situation it's testing. Do not evaluate anything yet.`,
        user: "Ask your opening question.",
        schema: START_SCHEMA,
        effort: "low",
        maxTokens: 700,
      });
      return NextResponse.json({ interviewerLine: out.interviewerLine, relatesTo: out.relatesTo });
    }

    // mode === "answer": evaluate the latest answer, then challenge with a follow-up.
    const convo = transcript
      .map((t) => `${t.role === "interviewer" ? "INTERVIEWER" : "CANDIDATE"}: ${t.text}`)
      .join("\n");

    const out = await structuredCall<{ feedback: InterviewFeedback; interviewerLine: string; done: boolean }>({
      system: `${INTERVIEWER_PERSONA}\n\n${grounding}\n\nYou are also the private Interview Coach. Evaluate the CANDIDATE's most recent answer, then continue the interview.

For feedback:
- relatesTo: which simulated situation the answer connects to.
- worked: what was commercially strong (structure, judgement, customer orientation, prioritisation, risk awareness, internal collaboration, clarity, credibility). Be honest if thin.
- missed: the biggest weakness — a weak assumption, a missing step, ignoring a stakeholder or a risk. Tie to the real opportunity where possible.
- dimensions: score 1–10 with a one-line note for the 3–5 dimensions most relevant to THIS answer (from: Structure, Commercial Judgement, Customer Orientation, Prioritisation, Risk Awareness, Internal Collaboration, Clarity, Credibility).

For interviewerLine: your next question — a pointed follow-up that presses on the weakest part of their answer or raises the stakes (competitor, timing, budget, sponsor loss). Set done=true only if the candidate clearly signals they want to stop.`,
      user: `Interview so far:\n${convo}\n\nEvaluate the candidate's most recent answer and ask your follow-up.`,
      schema: ANSWER_SCHEMA,
      effort: "medium",
      maxTokens: 1600,
    });

    return NextResponse.json(out);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
