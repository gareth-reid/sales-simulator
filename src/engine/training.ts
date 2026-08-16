import type { GameState, LearningEvent } from "./types";

// Practical commercial categories for the Live Commercial Summary (addendum §1.1).
export const CATEGORIES = [
  "Pipeline",
  "Discovery",
  "Solution Shaping",
  "Internal Collaboration",
  "Quoting",
  "Negotiation",
  "Account Management",
  "Delivery / Handover",
  "Commercial Judgement",
] as const;

interface TriggerDef {
  category: string;
  concept: string;
  assessment: "strong" | "weak" | "neutral";
  keywords: string[];
  interviewTopics: string[];
  principle: string;
  userAction: string;
  outcome: string;
  situation: (account: string) => string;
}

// Deterministic learning triggers — keyed to engine flags / actions / reveals.
export const TRIGGERS: Record<string, TriggerDef> = {
  premature_quote: {
    category: "Quoting",
    concept: "quote_readiness",
    assessment: "weak",
    keywords: ["quote", "scope", "assumptions", "readiness", "urgency"],
    interviewTopics: ["quotation process", "managing customer expectations", "cross-functional collaboration"],
    principle: "Customer urgency does not remove the need to understand what you are pricing.",
    userAction: "Issued a formal quotation while deal-critical unknowns were still open.",
    outcome: "Scope ambiguity / rework / margin or credibility risk created.",
    situation: (a) => `${a}: pushed to a formal quote before the requirement, budget or solution was validated.`,
  },
  quote_ready: {
    category: "Quoting",
    concept: "quote_readiness",
    assessment: "strong",
    keywords: ["quote", "readiness", "validation", "scope"],
    interviewTopics: ["quotation process", "quote readiness"],
    principle: "Formal pricing should reflect a sufficiently validated solution.",
    userAction: "Issued a formal quotation on a well-qualified opportunity.",
    outcome: "Priced with the requirement, budget and solution understood.",
    situation: (a) => `${a}: quoted only once the opportunity was properly qualified.`,
  },
  estimate_no_budget: {
    category: "Quoting",
    concept: "budget_before_pricing",
    assessment: "weak",
    keywords: ["budgetary estimate", "budget", "indicative", "pricing"],
    interviewTopics: ["quotation process", "qualification"],
    principle: "An indicative estimate still needs a sense of whether the money exists.",
    userAction: "Gave an indicative estimate without any read on available budget.",
    outcome: "Momentum offered, but the estimate rests on unknown funding.",
    situation: (a) => `${a}: provided a budgetary estimate before understanding whether budget exists.`,
  },
  applications_early: {
    category: "Internal Collaboration",
    concept: "resource_before_qualification",
    assessment: "weak",
    keywords: ["Applications", "technical resource", "qualification", "opportunity cost"],
    interviewTopics: ["working with technical specialists", "resource management", "qualification"],
    principle: "Know exactly what uncertainty a specialist's effort will resolve before consuming it.",
    userAction: "Brought Applications in before the workflow was understood.",
    outcome: "Specialist time spent for little gain; opportunity cost incurred.",
    situation: (a) => `${a}: engaged Applications before basic discovery justified their time.`,
  },
  unnecessary_discount: {
    category: "Negotiation",
    concept: "discount_discipline",
    assessment: "weak",
    keywords: ["discount", "margin", "objection", "value", "procurement"],
    interviewTopics: ["handling discount requests", "negotiation", "protecting margin"],
    principle: "Diagnose the objection before discounting; price is only one commercial variable.",
    userAction: "Offered a discount where budget was healthy and price pressure was low.",
    outcome: "Margin and goodwill likely left on the table.",
    situation: (a) => `${a}: discounted before diagnosing whether price was really the objection.`,
  },
  scope_reduction: {
    category: "Negotiation",
    concept: "value_over_discount",
    assessment: "strong",
    keywords: ["scope", "configuration", "value", "discount", "terms"],
    interviewTopics: ["handling discount requests", "value selling"],
    principle: "Scope, configuration and terms can solve a price problem before a discount does.",
    userAction: "Proposed reducing scope rather than cutting price.",
    outcome: "Preserved economics while addressing the price concern.",
    situation: (a) => `${a}: reached for scope/configuration before a discount.`,
  },
  went_quiet: {
    category: "Pipeline",
    concept: "next_action_discipline",
    assessment: "weak",
    keywords: ["next action", "follow-up", "pipeline hygiene", "momentum"],
    interviewTopics: ["managing long sales cycles", "pipeline discipline"],
    principle: "Establish an agreed next step before ending contact.",
    userAction: "Let time pass without an agreed next customer action.",
    outcome: "Trust and momentum decayed; the deal drifted.",
    situation: (a) => `${a}: went quiet with no agreed next step, and momentum slipped.`,
  },
  nurture: {
    category: "Pipeline",
    concept: "pipeline_hygiene",
    assessment: "neutral",
    keywords: ["nurture", "defer", "pipeline hygiene", "prioritise"],
    interviewTopics: ["prioritisation", "pipeline discipline"],
    principle: "Parking an opportunity is a decision, not neglect — keep it warm with intent.",
    userAction: "Moved the opportunity to nurture to focus effort elsewhere.",
    outcome: "Active effort reduced while the opportunity stays warm.",
    situation: (a) => `${a}: deliberately moved to nurture rather than forcing progress.`,
  },
  walk_away: {
    category: "Commercial Judgement",
    concept: "opportunity_cost",
    assessment: "neutral",
    keywords: ["walk away", "opportunity cost", "sunk cost", "qualification"],
    interviewTopics: ["when to stop pursuing", "opportunity cost", "prioritisation"],
    principle: "Separate sunk investment from current opportunity quality.",
    userAction: "Chose to walk away from the opportunity.",
    outcome: "Freed resources; judged the opportunity not worth continued investment.",
    situation: (a) => `${a}: walked away rather than protect effort already spent.`,
  },
  site_visit: {
    category: "Discovery",
    concept: "workflow_grounding",
    assessment: "strong",
    keywords: ["site visit", "workflow", "layout", "discovery"],
    interviewTopics: ["customer discovery", "solution design"],
    principle: "Grounding a solution in the real workflow reduces late-stage surprises.",
    userAction: "Booked a site visit to see the workflow first-hand.",
    outcome: "Deeper grounding and stronger customer trust.",
    situation: (a) => `${a}: went to see the actual workflow rather than working from assumptions.`,
  },
  deal_critical_discovery: {
    category: "Discovery",
    concept: "qualification",
    assessment: "strong",
    keywords: ["discovery", "qualification", "budget", "decision maker", "sponsor"],
    interviewTopics: ["how you qualify an opportunity", "what you ask in discovery"],
    principle: "Uncover the decision-critical facts before shaping or pricing.",
    userAction: "Uncovered a deal-critical fact through targeted discovery.",
    outcome: "Qualification strengthened on a fact that changes the deal.",
    situation: (a) => `${a}: earned a deal-critical piece of information through good questioning.`,
  },
  whitespace_analysis: {
    category: "Account Management",
    concept: "whitespace_analysis",
    assessment: "strong",
    keywords: ["whitespace", "gap analysis", "opportunity origination", "automatable", "workflow", "land and expand"],
    interviewTopics: ["how you identify an opportunity", "how you find new business", "account expansion"],
    principle: "An automatable gap only becomes an opportunity when it connects to a business consequence someone will fund.",
    userAction: "Spotted automatable whitespace and tied it to a real commercial driver.",
    outcome: "A credible entry point identified rather than an interesting-but-unfunded technical project.",
    situation: (a) => `${a}: found automatable whitespace and connected it to a fundable business driver.`,
  },
  value_beyond_throughput: {
    category: "Commercial Judgement",
    concept: "value_beyond_throughput",
    assessment: "strong",
    keywords: ["throughput", "error rate", "variability", "data integrity", "walk-away", "quality", "compliance", "value case"],
    interviewTopics: ["how you build a value case", "qualifying beyond volume", "value selling"],
    principle: "Automation value is not only throughput — error reduction, data integrity, variability and freed scientist time can justify it at low volume.",
    userAction: "Saw the value case beyond raw sample volume.",
    outcome: "Built the case on quality / data / risk rather than throughput alone.",
    situation: (a) => `${a}: looked past low throughput to the error, data and quality value case.`,
  },
  automation_by_data: {
    category: "Solution Shaping",
    concept: "automation_by_data",
    assessment: "strong",
    keywords: ["informatics", "LIMS", "middleware", "data pipeline", "QC pipeline", "analysis software", "integration", "automation by data"],
    interviewTopics: ["informatics opportunities", "data integration", "solution scope"],
    principle: "The informatics layer — analysis software, QC pipelines, data integration — is itself an automation opportunity, not an afterthought.",
    userAction: "Identified the data / informatics automation opportunity.",
    outcome: "Surfaced the software and data-flow scope, not just the instruments.",
    situation: (a) => `${a}: spotted the data / informatics automation opportunity, not just the hardware.`,
  },
  account_expansion: {
    category: "Account Management",
    concept: "account_expansion",
    assessment: "strong",
    keywords: ["expansion", "land and expand", "existing customer", "installed base", "integration", "SLA"],
    interviewTopics: ["how you grow an account", "account expansion", "land and expand"],
    principle: "The installed base is the fastest path to new revenue — protect the relationship while scoping the expansion honestly.",
    userAction: "Worked an expansion on the installed base.",
    outcome: "Pursued growth on an existing account with realistic integration scope.",
    situation: (a) => `${a}: developed an expansion opportunity on an already-installed platform.`,
  },
};

export function makeLearningEvent(
  state: GameState,
  triggerKey: string,
  overrides?: Partial<LearningEvent>
): LearningEvent | null {
  const t = TRIGGERS[triggerKey];
  if (!t) return null;
  const account = state.opportunity.accountName;
  return {
    id: `LE-${state.seed}-${state.day}-${state.log.length}-${triggerKey}`,
    scenarioId: state.scenarioId,
    account,
    day: state.day,
    category: t.category,
    concept: t.concept,
    situation: t.situation(account),
    userAction: t.userAction,
    outcome: t.outcome,
    assessment: t.assessment,
    principles: [t.principle],
    keywords: t.keywords,
    interviewTopics: t.interviewTopics,
    source: "engine",
    ...overrides,
  };
}

// ---- Human labels for concepts ----
export const CONCEPT_LABELS: Record<string, string> = {
  quote_readiness: "Quotation readiness",
  budget_before_pricing: "Budget before pricing",
  resource_before_qualification: "Using technical resources well",
  discount_discipline: "Discount discipline",
  value_over_discount: "Value over discount",
  next_action_discipline: "Next-action discipline",
  pipeline_hygiene: "Pipeline hygiene",
  opportunity_cost: "Opportunity cost / knowing when to walk",
  workflow_grounding: "Grounding solutions in the real workflow",
  qualification: "Qualification & discovery",
  whitespace_analysis: "Whitespace / opportunity origination",
  value_beyond_throughput: "Value beyond throughput",
  automation_by_data: "Automation by data (informatics)",
  account_expansion: "Account expansion / land-and-expand",
};

// ---- Auto-learned rules (addendum §1.3): emerge from repeated weak patterns ----
const RULE_TEMPLATES: Record<string, string> = {
  quote_readiness: "Don't let a customer's urgency for a quote substitute for discovery.",
  budget_before_pricing: "Confirm the money exists before you put a number on paper.",
  resource_before_qualification: "When Applications gets heavily involved, know exactly what uncertainty their effort is resolving.",
  discount_discipline: "Diagnose the objection before discounting — price is rarely the whole problem.",
  next_action_discipline: "Never end a meeting without an agreed next step.",
};

export interface LearnedRule {
  id: string; // = concept
  text: string;
  concept: string;
  occurrences: number;
}

// A rule surfaces once its weak pattern has recurred (repeatedly encountered).
export function deriveRules(events: LearningEvent[]): LearnedRule[] {
  const weakByConcept: Record<string, number> = {};
  for (const e of events) {
    if (e.assessment === "weak") weakByConcept[e.concept] = (weakByConcept[e.concept] ?? 0) + 1;
  }
  const rules: LearnedRule[] = [];
  for (const concept of Object.keys(RULE_TEMPLATES)) {
    const n = weakByConcept[concept] ?? 0;
    if (n >= 2) rules.push({ id: concept, text: RULE_TEMPLATES[concept], concept, occurrences: n });
  }
  return rules.sort((a, b) => b.occurrences - a.occurrences);
}

// ---- KNOW / RECOGNISE / NEED TO PRACTISE (addendum §6) ----
export interface Knowledge {
  know: string[];
  recognise: string[];
  practise: string[];
}

export function deriveKnowledge(events: LearningEvent[]): Knowledge {
  const strong: Record<string, number> = {};
  const weak: Record<string, number> = {};
  for (const e of events) {
    if (e.assessment === "strong") strong[e.concept] = (strong[e.concept] ?? 0) + 1;
    if (e.assessment === "weak") weak[e.concept] = (weak[e.concept] ?? 0) + 1;
  }
  const concepts = new Set([...Object.keys(strong), ...Object.keys(weak)]);
  const know: string[] = [];
  const recognise: string[] = [];
  const practise: string[] = [];
  for (const c of concepts) {
    const s = strong[c] ?? 0;
    const w = weak[c] ?? 0;
    const label = CONCEPT_LABELS[c] ?? c;
    if (w >= 2 || (w >= 1 && s === 0)) practise.push(label);
    else if (s >= 2 && w === 0) know.push(label);
    else recognise.push(label);
  }
  return { know: know.sort(), recognise: recognise.sort(), practise: practise.sort() };
}

// ---- "What Would I Do?" quick reference (addendum §1.4) ----
export const WHAT_WOULD_I_DO: { situation: string; instinct: string }[] = [
  { situation: "Customer asks for a quote too early", instinct: "Clarify the requirement and decide whether indicative or formal pricing is appropriate." },
  { situation: "Price objection", instinct: "Understand the objection before discounting." },
  { situation: "Sponsor leaves", instinct: "Requalify need, ownership, budget and timeline." },
  { situation: "Applications overloaded", instinct: "Reassess opportunity qualification and prioritisation." },
  { situation: "Competitor undercuts", instinct: "Revisit value, requirements and differentiation." },
  { situation: "Deal goes quiet", instinct: "Establish the reason, an agreed next step, and whether it belongs in active pipeline." },
  { situation: "Implementation issue", instinct: "Keep customer ownership while mobilising the right internal expertise." },
  { situation: "Project completes", instinct: "Confirm success, service needs and expansion opportunities." },
  { situation: "You spot automatable work but no one asked", instinct: "Qualify the gap commercially — automatable is not the same as worth automating; tie it to a driver someone will fund." },
];

// ---- Longitudinal aggregation for the Training Report (addendum §2, §5) ----
// Trends are computed from the actual record order, not LLM memory.
export interface ConceptStat {
  concept: string;
  label: string;
  strong: number;
  weak: number;
  trend: "improving" | "slipping" | "steady" | "n/a";
}

export function conceptStats(events: LearningEvent[]): ConceptStat[] {
  const byConcept: Record<string, LearningEvent[]> = {};
  for (const e of events) (byConcept[e.concept] ??= []).push(e);

  const out: ConceptStat[] = [];
  for (const [concept, list] of Object.entries(byConcept)) {
    const strong = list.filter((e) => e.assessment === "strong").length;
    const weak = list.filter((e) => e.assessment === "weak").length;
    let trend: ConceptStat["trend"] = "n/a";
    if (list.length >= 4) {
      const mid = Math.floor(list.length / 2);
      const early = list.slice(0, mid);
      const late = list.slice(mid);
      const earlyWeak = early.filter((e) => e.assessment === "weak").length / early.length;
      const lateWeak = late.filter((e) => e.assessment === "weak").length / late.length;
      if (lateWeak < earlyWeak - 0.15) trend = "improving";
      else if (lateWeak > earlyWeak + 0.15) trend = "slipping";
      else trend = "steady";
    }
    out.push({ concept, label: CONCEPT_LABELS[concept] ?? concept, strong, weak, trend });
  }
  return out.sort((a, b) => b.strong + b.weak - (a.strong + a.weak));
}

// A compact, deterministic context block the report LLM narrates from.
export function buildReportContext(events: LearningEvent[]): string {
  const knowledge = deriveKnowledge(events);
  const rules = deriveRules(events);
  const stats = conceptStats(events);
  const accounts = Array.from(new Set(events.map((e) => e.account)));
  const scenarioCount = new Set(events.map((e) => e.scenarioId)).size;

  const statLines = stats
    .map((s) => `  ${s.label}: ${s.strong} strong / ${s.weak} weak — trend ${s.trend}`)
    .join("\n");

  const mistakes = events
    .filter((e) => e.assessment === "weak")
    .slice(-12)
    .map((e) => `  - [${e.category}] ${e.situation} (principle: ${e.principles[0]})`)
    .join("\n");

  const experiences = events
    .filter((e) => e.assessment === "strong")
    .slice(-12)
    .map((e) => `  - [${e.category}] ${e.situation} (principle: ${e.principles[0]})`)
    .join("\n");

  const timeline = events
    .slice(-24)
    .map((e) => `  day${e.day} ${e.account} · ${e.category} · ${e.assessment}: ${e.situation}`)
    .join("\n");

  return `Total learning records: ${events.length} across ${scenarioCount} scenario run(s). Accounts worked: ${accounts.join(", ") || "—"}.

KNOW: ${knowledge.know.join(", ") || "—"}
RECOGNISE: ${knowledge.recognise.join(", ") || "—"}
NEED TO PRACTISE: ${knowledge.practise.join(", ") || "—"}

Concept performance & trend (from record order):
${statLines || "  (none yet)"}

Auto-learned rules (recurring weak patterns): ${rules.map((r) => `${r.text} [seen ${r.occurrences}x]`).join(" | ") || "none yet"}

Recent WEAK moments (mistake material):
${mistakes || "  (none)"}

Recent STRONG moments (experience material):
${experiences || "  (none)"}

Chronological record (most recent 24):
${timeline || "  (none)"}`;
}

// ---- Plain-language keyword search over the learning history (addendum §1.5) ----
export function searchEvents(events: LearningEvent[], query: string): LearningEvent[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/);
  return events.filter((e) => {
    const hay = [
      e.category,
      e.concept,
      CONCEPT_LABELS[e.concept] ?? "",
      e.situation,
      e.userAction,
      e.outcome,
      ...e.principles,
      ...e.keywords,
      ...e.interviewTopics,
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
