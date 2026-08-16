// Core simulation types.
//
// Design rule (spec §31): this deterministic layer OWNS all numbers, dates,
// stages, resources and history. The LLM agents only voice dialogue and
// coaching, and *propose* structured actions that the engine then executes.

export type Stage =
  | "target"
  | "initial_engagement"
  | "qualification"
  | "discovery"
  | "solution_shaping"
  | "technical_validation"
  | "proposal"
  | "formal_quotation"
  | "negotiation"
  | "closed_won"
  | "closed_lost"
  | "deferred"
  | "implementation"
  | "commissioning"
  | "handover"
  | "service"
  | "expansion";

export const STAGE_LABELS: Record<Stage, string> = {
  target: "Target / Prospect",
  initial_engagement: "Initial Engagement",
  qualification: "Qualification",
  discovery: "Discovery",
  solution_shaping: "Solution Shaping",
  technical_validation: "Technical Validation",
  proposal: "Proposal / Budgetary Estimate",
  formal_quotation: "Formal Quotation",
  negotiation: "Negotiation / Procurement",
  closed_won: "Closed Won",
  closed_lost: "Closed Lost",
  deferred: "Deferred",
  implementation: "Design / Implementation",
  commissioning: "Installation / Commissioning",
  handover: "Acceptance / Handover",
  service: "Service / Support",
  expansion: "Expansion / Follow-on",
};

// Discovery areas (spec §14). Used to tag hidden facts and to score coverage.
export type DiscoveryArea =
  | "workflow"
  | "automation"
  | "digital"
  | "operational"
  | "regulatory"
  | "commercial"
  | "stakeholders"
  | "competition";

export const DISCOVERY_AREA_LABELS: Record<DiscoveryArea, string> = {
  workflow: "Scientific / Workflow",
  automation: "Automation",
  digital: "Digital / Informatics",
  operational: "Operational",
  regulatory: "Regulatory / Quality",
  commercial: "Commercial",
  stakeholders: "Stakeholders",
  competition: "Competition",
};

// The internal scores that qualify an opportunity (spec §7). 0–100.
export interface OpportunityScores {
  customer_need_strength: number;
  budget_confidence: number;
  technical_confidence: number;
  sponsor_strength: number;
  decision_process_clarity: number;
  customer_trust: number;
  competitive_pressure: number; // higher = worse for us
  urgency: number;
}

// Effect a revealed fact or an action has on the internal scores.
export type ScoreEffects = Partial<OpportunityScores>;

export interface Stakeholder {
  id: string;
  name: string;
  role: string; // e.g. "Laboratory Manager"
  persona: string; // private brief that shapes how this person speaks & what they care about
  disposition: "champion" | "neutral" | "skeptic" | "blocker" | "unknown";
  known: boolean; // has the user met / discovered this person yet?
}

// A discoverable fact. Some start known; most are hidden until the user asks
// the right kind of question (spec §8). Facts only surface through discovery.
export interface Fact {
  id: string;
  area: DiscoveryArea;
  importance: 1 | 2 | 3; // 3 = deal-critical
  // What the user must genuinely explore to unlock this. Guidance for the LLM,
  // never shown verbatim to the user.
  unlockHint: string;
  // The information itself, voiced by the customer when revealed.
  content: string;
  // Score movement applied by the engine when this fact becomes known.
  effects?: ScoreEffects;
  // Optional learning-capture trigger fired when this fact is revealed (a key in
  // training.ts TRIGGERS). Defaults to a generic deal-critical-discovery signal
  // for importance-3 facts.
  learningTrigger?: string;
  revealed: boolean;
}

export interface ResourcePool {
  applicationsHoursUsed: number;
  serviceHoursUsed: number;
  productHoursUsed: number;
  digitalHoursUsed: number;
  travelCost: number;
}

export interface LogEntry {
  day: number;
  kind: "user_move" | "customer" | "internal" | "event" | "system" | "coach";
  speaker?: string; // who spoke, if dialogue
  text: string;
  // Machine tags for coaching analysis.
  tags?: string[];
}

export interface Opportunity {
  id: string;
  accountName: string;
  accountType: string;
  location: string;
  title: string;
  stage: Stage;
  estimatedValue: number;
  scores: OpportunityScores;
  resources: ResourcePool;
  daysSinceCustomerContact: number;
  daysInStage: number;
  stakeholders: Stakeholder[];
  facts: Fact[];
  // Free narrative the customer opens with.
  openingSituation: string;
  // Flags the engine sets as consequences accumulate.
  flags: string[];
}

// A structured learning record (Training Intelligence addendum §5). These are
// captured deterministically as the user plays and by the coach, then persisted
// across scenarios/sessions to build a searchable commercial playbook.
export interface LearningEvent {
  id: string;
  scenarioId: string;
  account: string;
  day: number;
  category: string; // one of the summary categories (see training.ts CATEGORIES)
  concept: string; // machine key, e.g. "quote_readiness"
  situation: string;
  userAction: string;
  outcome: string;
  assessment: "strong" | "weak" | "neutral";
  principles: string[];
  keywords: string[];
  interviewTopics: string[];
  source: "engine" | "coach";
}

export interface GameState {
  scenarioId: string;
  seed: number;
  day: number; // simulated day counter from 0
  opportunity: Opportunity;
  log: LogEntry[];
  // Whether a formal quote has been issued, and whether it was issued prematurely.
  quoteIssued: boolean;
  quotePremature: boolean;
  outcome: "open" | "won" | "lost" | "deferred";
  // Learning records captured this game; the client merges new ones into the
  // persistent cross-scenario training store.
  learningEvents: LearningEvent[];
}

// ---- Actions the LLM may propose; the engine executes them deterministically ----

export type EngineAction =
  | { type: "DISCOVERY" } // pure information-seeking; facts handled separately
  | { type: "INVOLVE"; team: "applications" | "service" | "product" | "digital"; hours: number }
  | { type: "REQUEST_QUOTE" } // user pushes to issue a formal quotation
  | { type: "BUDGETARY_ESTIMATE" } // rough/indicative number with stated assumptions
  | { type: "PROPOSE_DISCOUNT"; pct: number }
  | { type: "REDUCE_SCOPE" }
  | { type: "ADVANCE_STAGE"; to: Stage }
  | { type: "NURTURE" }
  | { type: "WALK_AWAY" }
  | { type: "ADVANCE_TIME"; days: number }
  | { type: "SITE_VISIT" }
  | { type: "NONE" };

// Shape returned by the /api/turn route.
export interface TurnResult {
  speaker: string; // "Dr Chen (Lab Manager)" or "Applications" or "Narrator"
  speakerKind: "customer" | "internal" | "narrator";
  dialogue: string;
  revealedFactIds: string[];
  actions: EngineAction[];
  moveTags: string[]; // coaching tags e.g. ["discovery", "premature_quote"]
  // A short read on how the move landed, for the engine to fold into trust.
  reception: "positive" | "neutral" | "negative";
}
