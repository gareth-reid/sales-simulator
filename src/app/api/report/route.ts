import { NextRequest, NextResponse } from "next/server";
import { structuredCall } from "@/lib/anthropic";
import { buildReportContext } from "@/engine/training";
import { SCENARIOS } from "@/engine/scenarios";
import type { LearningEvent } from "@/engine/types";

export interface TrainingReport {
  readiness: string;
  strongest: string[];
  developing: string[];
  interviewPriorities: string[];
  skillMatrix: {
    skill: string;
    level: string;
    trend: string;
    evidence: string;
    commonMistake: string;
    nextScenario: string;
  }[];
  behaviourPatterns: { kind: "positive" | "risk" | "improving"; text: string }[];
  decisionHistory: { scenario: string; decision: string; outcome: string; lesson: string }[];
  mistakeLibrary: {
    title: string;
    whatHappened: string;
    consequence: string;
    lesson: string;
    interviewRelevance: string[];
  }[];
  experienceLibrary: {
    situation: string;
    decision: string;
    outcome: string;
    principle: string;
    usefulFor: string[];
  }[];
  interviewReadiness: { comfortable: string[]; likelyToExpose: string[]; practiseAgain: string[] };
  rapidAnswers: { situation: string; think: string }[];
  vocabulary: { term: string; meaning: string; whyItMatters: string; exampleFromSim: string }[];
  recommendations: { title: string; why: string }[];
}

const strs = { type: "array", items: { type: "string" } };

const REPORT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    readiness: { type: "string" },
    strongest: strs,
    developing: strs,
    interviewPriorities: strs,
    skillMatrix: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          skill: { type: "string" },
          level: { type: "string" },
          trend: { type: "string" },
          evidence: { type: "string" },
          commonMistake: { type: "string" },
          nextScenario: { type: "string" },
        },
        required: ["skill", "level", "trend", "evidence", "commonMistake", "nextScenario"],
      },
    },
    behaviourPatterns: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          kind: { type: "string", enum: ["positive", "risk", "improving"] },
          text: { type: "string" },
        },
        required: ["kind", "text"],
      },
    },
    decisionHistory: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          scenario: { type: "string" },
          decision: { type: "string" },
          outcome: { type: "string" },
          lesson: { type: "string" },
        },
        required: ["scenario", "decision", "outcome", "lesson"],
      },
    },
    mistakeLibrary: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: { type: "string" },
          whatHappened: { type: "string" },
          consequence: { type: "string" },
          lesson: { type: "string" },
          interviewRelevance: strs,
        },
        required: ["title", "whatHappened", "consequence", "lesson", "interviewRelevance"],
      },
    },
    experienceLibrary: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          situation: { type: "string" },
          decision: { type: "string" },
          outcome: { type: "string" },
          principle: { type: "string" },
          usefulFor: strs,
        },
        required: ["situation", "decision", "outcome", "principle", "usefulFor"],
      },
    },
    interviewReadiness: {
      type: "object",
      additionalProperties: false,
      properties: { comfortable: strs, likelyToExpose: strs, practiseAgain: strs },
      required: ["comfortable", "likelyToExpose", "practiseAgain"],
    },
    rapidAnswers: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { situation: { type: "string" }, think: { type: "string" } },
        required: ["situation", "think"],
      },
    },
    vocabulary: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          term: { type: "string" },
          meaning: { type: "string" },
          whyItMatters: { type: "string" },
          exampleFromSim: { type: "string" },
        },
        required: ["term", "meaning", "whyItMatters", "exampleFromSim"],
      },
    },
    recommendations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { title: { type: "string" }, why: { type: "string" } },
        required: ["title", "why"],
      },
    },
  },
  required: [
    "readiness",
    "strongest",
    "developing",
    "interviewPriorities",
    "skillMatrix",
    "behaviourPatterns",
    "decisionHistory",
    "mistakeLibrary",
    "experienceLibrary",
    "interviewReadiness",
    "rapidAnswers",
    "vocabulary",
    "recommendations",
  ],
};

export async function POST(req: NextRequest) {
  try {
    const { events } = (await req.json()) as { events: LearningEvent[] };
    const list = Array.isArray(events) ? events : [];

    if (list.length === 0) {
      return NextResponse.json({ error: "No training history yet — play a scenario first." }, { status: 400 });
    }

    const scenariosAvailable = SCENARIOS.map((s) => `"${s.name}" (${s.family})`).join("; ");

    const report = await structuredCall<TrainingReport>({
      system: `You produce a longitudinal Training Report for someone preparing for a commercial account-management interview (ANZ scientific / laboratory-automation sales). It is a deeper analysis than a quick summary: it must answer "what commercial judgement have I shown, what patterns are emerging, and what should I practise next?"

Ground EVERYTHING in the structured learning history below — it is the source of truth, not your own assumptions. Use the trend signals (improving/slipping/steady) to describe change over time, which is the point of this report. Be candid: do not soften mistakes. Where history is thin, say so and keep claims modest rather than inventing evidence.

Currently implemented practice scenarios the user can actually run: ${scenariosAvailable}. When recommending next practice or a nextScenario, prefer these where they fit; otherwise describe the kind of scenario briefly.

LEARNING HISTORY:
${buildReportContext(list)}

Produce:
- readiness: one short verdict, e.g. "Developing" or "Developing → Strong", plus a one-line justification.
- strongest / developing: bullet areas, evidence-based.
- interviewPriorities: the highest-priority topics to prepare, given the gaps.
- skillMatrix: for the dimensions the history actually speaks to (choose from Qualification, Discovery, Solution Shaping, Commercial Judgement, Pipeline Management, Account Prioritisation, Internal Resource Management, Stakeholder Mapping, Quotation Readiness, Pricing/Negotiation, Customer Communication, Service/SLA Thinking, Account Expansion) — give level, trend, one line of evidence, the common mistake, and a recommended next exercise. Only include dimensions with evidence.
- behaviourPatterns: repeated behaviours as positive / risk / improving (this is about change over time — lean on the trends).
- decisionHistory: a compact table of the most significant decisions (scenario/account, decision, outcome, lesson).
- mistakeLibrary: failures as explicit learning assets (what happened, consequence, lesson, and which interview questions it maps to). Do not hide or soften.
- experienceLibrary: memorable simulated situations (situation, decision, outcome, principle, and what interview questions it helps answer). These are PREPARATION, never real employment history.
- interviewReadiness: questions I should be comfortable with / likely to expose me / worth practising again.
- rapidAnswers: 3–6 "Think:" trigger chains for key situations (e.g. "Customer asks for quote → Requirement → qualification → validation → scope → internal input → approval → quote").
- vocabulary: 8–14 commercial terms actually relevant to this history — meaning, why it matters, and an example from the simulation where one exists.
- recommendations: no more than FIVE next exercises, prioritising gaps likely to arise in interview, commercially important, and not already well demonstrated.

Integrity: never phrase simulated experience as real work history. Return ONLY the structured object.`,
      user: "Generate my training report.",
      schema: REPORT_SCHEMA,
      effort: "medium",
      maxTokens: 8000,
    });

    return NextResponse.json({ report });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
