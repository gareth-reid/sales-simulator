import type {
  DiscoveryArea,
  EngineAction,
  GameState,
  OpportunityScores,
  ScoreEffects,
  Stage,
  TurnResult,
} from "./types";
import { makeRng } from "./rng";
import { makeLearningEvent, TRIGGERS } from "./training";
import type { LearningEvent } from "./types";

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

// Capture a structured learning record for the Training area.
function record(state: GameState, triggerKey: string, overrides?: Partial<LearningEvent>) {
  const ev = makeLearningEvent(state, triggerKey, overrides);
  if (ev) state.learningEvents.push(ev);
}

function applyEffects(scores: OpportunityScores, effects?: ScoreEffects) {
  if (!effects) return;
  for (const key of Object.keys(effects) as (keyof OpportunityScores)[]) {
    scores[key] = clamp(scores[key] + (effects[key] ?? 0));
  }
}

// Weighted probability the deal closes won (spec §7). Engine-owned, never the LLM's.
export function computeProbability(s: OpportunityScores): number {
  const positive =
    s.customer_need_strength * 0.2 +
    s.budget_confidence * 0.18 +
    s.technical_confidence * 0.13 +
    s.sponsor_strength * 0.15 +
    s.decision_process_clarity * 0.14 +
    s.customer_trust * 0.12 +
    s.urgency * 0.08;
  const drag = s.competitive_pressure * 0.25;
  return Math.max(0.02, Math.min(0.95, (positive - drag) / 100));
}

// Coverage of each discovery area, 0..1, based on revealed facts weighted by importance.
export function discoveryCoverage(state: GameState): Record<DiscoveryArea, number> {
  const totals: Record<string, number> = {};
  const got: Record<string, number> = {};
  for (const f of state.opportunity.facts) {
    totals[f.area] = (totals[f.area] ?? 0) + f.importance;
    if (f.revealed) got[f.area] = (got[f.area] ?? 0) + f.importance;
  }
  const out: Record<string, number> = {};
  for (const area of Object.keys(totals)) {
    out[area] = totals[area] ? (got[area] ?? 0) / totals[area] : 0;
  }
  return out as Record<DiscoveryArea, number>;
}

export interface QuoteReadiness {
  ready: boolean;
  missing: string[];
}

// The quotation checkpoint (spec §15). A formal quote should not be safe until
// the deal-critical unknowns are resolved.
export function quoteReadiness(state: GameState): QuoteReadiness {
  const missing: string[] = [];
  const revealed = new Set(state.opportunity.facts.filter((f) => f.revealed).map((f) => f.id));
  const s = state.opportunity.scores;

  const criticalFacts = state.opportunity.facts.filter((f) => f.importance === 3);
  const unresolvedCritical = criticalFacts.filter((f) => !revealed.has(f.id));

  if (s.budget_confidence < 45) missing.push("budget / funding not confirmed");
  if (s.decision_process_clarity < 45) missing.push("decision-maker & approval path unclear");
  if (s.technical_confidence < 45) missing.push("technical solution / requirements not validated");
  if (unresolvedCritical.length > 0) missing.push("deal-critical discovery still open");

  return { ready: missing.length === 0, missing };
}

function log(state: GameState, entry: Omit<GameState["log"][number], "day">) {
  state.log.push({ day: state.day, ...entry });
}

// ---------------------------------------------------------------------------
// Apply a single turn: reveal any facts, then execute each proposed action.
// The LLM proposes; the engine decides the numbers and consequences.
// ---------------------------------------------------------------------------

export function applyTurn(state: GameState, turn: TurnResult): GameState {
  const opp = state.opportunity;
  const rng = makeRng(state.seed + state.day * 97 + state.log.length * 13);

  // Contacting the customer resets the contact clock.
  if (turn.speakerKind === "customer") {
    opp.daysSinceCustomerContact = 0;
  }

  // 1. Reveal facts and apply their score effects.
  for (const id of turn.revealedFactIds) {
    const fact = opp.facts.find((f) => f.id === id && !f.revealed);
    if (fact) {
      fact.revealed = true;
      applyEffects(opp.scores, fact.effects);
      // Discovering a hidden stakeholder makes them "known".
      if (fact.area === "stakeholders") {
        for (const sh of opp.stakeholders) if (!sh.known) sh.known = true;
      }
      // Uncovering a deal-critical fact is a strong learning signal. A fact may
      // carry its own trigger (e.g. whitespace analysis); otherwise fall back to
      // a generic deal-critical-discovery signal for importance-3 facts.
      const eid = `LE-${state.seed}-${state.day}-${state.log.length}-${fact.id}`;
      if (fact.learningTrigger && TRIGGERS[fact.learningTrigger]) {
        record(state, fact.learningTrigger, { id: eid });
      } else if (fact.importance === 3) {
        record(state, "deal_critical_discovery", {
          id: eid,
          keywords: ["discovery", "qualification", fact.area],
        });
      }
    }
  }

  // 2. Reception folds into trust (small, engine-owned).
  if (turn.reception === "positive") applyEffects(opp.scores, { customer_trust: 3 });
  if (turn.reception === "negative") applyEffects(opp.scores, { customer_trust: -4 });

  // 3. Execute each structured action.
  for (const action of turn.actions) {
    executeAction(state, action, rng);
  }

  return state;
}

function executeAction(state: GameState, action: EngineAction, rng: () => number) {
  const opp = state.opportunity;
  const s = opp.scores;
  const coverage = discoveryCoverage(state);
  const workflowKnown = (coverage.workflow ?? 0) + (coverage.automation ?? 0);

  switch (action.type) {
    case "INVOLVE": {
      const hours = Math.max(1, Math.round(action.hours || 4));
      const key =
        action.team === "applications"
          ? "applicationsHoursUsed"
          : action.team === "service"
          ? "serviceHoursUsed"
          : action.team === "product"
          ? "productHoursUsed"
          : "digitalHoursUsed";
      opp.resources[key] += hours;

      // Effectiveness depends on whether discovery justified the involvement.
      // Pulling Applications in cold (spec §11) burns capacity for little gain.
      const grounded = workflowKnown > 0.35;
      if (action.team === "applications") {
        if (grounded) {
          applyEffects(s, { technical_confidence: 10 });
        } else {
          applyEffects(s, { technical_confidence: 3 });
          if (!opp.flags.includes("applications_early")) opp.flags.push("applications_early");
          record(state, "applications_early");
          log(state, {
            kind: "internal",
            speaker: "Applications",
            text:
              "Applications spent time on this but there wasn't enough workflow detail yet to be useful — " +
              "they've asked you to come back once you understand the process and volumes.",
            tags: ["resource_waste", "applications_early"],
          });
        }
      } else if (action.team === "service") {
        applyEffects(s, { technical_confidence: 4, customer_need_strength: 2 });
      } else if (action.team === "digital") {
        applyEffects(s, { technical_confidence: 6 });
      } else {
        applyEffects(s, { technical_confidence: 5 });
      }
      break;
    }

    case "SITE_VISIT": {
      opp.resources.travelCost += 400 + Math.round(rng() * 400);
      applyEffects(s, { customer_trust: 6, technical_confidence: 5, customer_need_strength: 3 });
      opp.daysSinceCustomerContact = 0;
      record(state, "site_visit");
      break;
    }

    case "BUDGETARY_ESTIMATE": {
      applyEffects(s, { urgency: 4 });
      // A clearly-caveated indicative number is reasonable earlier than a formal quote,
      // but is still weak if budget is completely unknown.
      if (s.budget_confidence < 25) {
        if (!opp.flags.includes("estimate_no_budget")) opp.flags.push("estimate_no_budget");
        record(state, "estimate_no_budget");
      }
      log(state, {
        kind: "system",
        text: "You provided an indicative budgetary estimate with stated assumptions.",
        tags: ["budgetary_estimate"],
      });
      break;
    }

    case "REQUEST_QUOTE": {
      const readiness = quoteReadiness(state);
      state.quoteIssued = true;
      opp.stage = "formal_quotation";
      if (!readiness.ready) {
        state.quotePremature = true;
        if (!opp.flags.includes("premature_quote")) opp.flags.push("premature_quote");
        record(state, "premature_quote");
        applyEffects(s, { customer_trust: -6, technical_confidence: -4 });
        log(state, {
          kind: "system",
          text:
            "You issued a formal quotation, but key unknowns were still open: " +
            readiness.missing.join("; ") +
            ". This creates real downside risk (scope ambiguity, rework, margin or credibility).",
          tags: ["premature_quote"],
        });
      } else {
        applyEffects(s, { customer_trust: 4, urgency: 6 });
        record(state, "quote_ready");
        log(state, {
          kind: "system",
          text: "You issued a formal quotation on a well-qualified opportunity.",
          tags: ["quote_ready"],
        });
      }
      break;
    }

    case "PROPOSE_DISCOUNT": {
      const pct = Math.max(1, Math.min(40, Math.round(action.pct || 10)));
      opp.estimatedValue = Math.round(opp.estimatedValue * (1 - pct / 100));
      applyEffects(s, { customer_trust: 2 });
      // Discounting when the customer clearly has budget / low price pressure is a giveaway.
      if (s.budget_confidence > 60 && s.competitive_pressure < 40) {
        if (!opp.flags.includes("unnecessary_discount")) opp.flags.push("unnecessary_discount");
        record(state, "unnecessary_discount");
      }
      log(state, {
        kind: "system",
        text: `You offered a ${pct}% discount (value now $${opp.estimatedValue.toLocaleString()}).`,
        tags: ["discount"],
      });
      break;
    }

    case "REDUCE_SCOPE": {
      opp.estimatedValue = Math.round(opp.estimatedValue * 0.85);
      applyEffects(s, { customer_trust: 3, technical_confidence: 3 });
      record(state, "scope_reduction");
      log(state, {
        kind: "system",
        text: "You proposed reducing scope rather than cutting price, preserving economics.",
        tags: ["scope_reduction"],
      });
      break;
    }

    case "ADVANCE_STAGE": {
      opp.stage = action.to as Stage;
      opp.daysInStage = 0;
      break;
    }

    case "NURTURE": {
      if (!opp.flags.includes("nurtured")) opp.flags.push("nurtured");
      record(state, "nurture");
      log(state, {
        kind: "system",
        text: "You moved this opportunity to nurture — reducing active effort while keeping it warm.",
        tags: ["nurture"],
      });
      break;
    }

    case "WALK_AWAY": {
      state.outcome = "lost";
      opp.stage = "closed_lost";
      record(state, "walk_away");
      log(state, {
        kind: "system",
        text: "You chose to walk away from this opportunity.",
        tags: ["walk_away"],
      });
      break;
    }

    case "ADVANCE_TIME": {
      const days = Math.max(1, Math.round(action.days || 7));
      state.day += days;
      opp.daysSinceCustomerContact += days;
      opp.daysInStage += days;
      // Going quiet costs momentum.
      if (opp.daysSinceCustomerContact > 10) {
        applyEffects(s, { customer_trust: -3, urgency: -2 });
        if (!opp.flags.includes("went_quiet")) {
          opp.flags.push("went_quiet");
          record(state, "went_quiet");
        }
      }
      log(state, {
        kind: "system",
        text: `Time advanced ${days} day${days === 1 ? "" : "s"} (now day ${state.day}).`,
        tags: ["time"],
      });
      break;
    }

    case "DISCOVERY":
    case "NONE":
    default:
      break;
  }
}
