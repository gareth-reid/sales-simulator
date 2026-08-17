"use client";

import { useEffect, useRef, useState } from "react";
import { SCENARIOS, buildGame } from "@/engine/scenarios";
import { discoveryCoverage } from "@/engine/engine";
import {
  DISCOVERY_AREA_LABELS,
  STAGE_LABELS,
  type DiscoveryArea,
  type GameState,
  type LearningEvent,
  type ResourcePool,
} from "@/engine/types";
import type { CoachReview } from "./api/coach/route";
import type { InterviewTurn, InterviewFeedback } from "./api/interview/route";
import TrainingView, { type RuleOverride } from "./TrainingView";
import { loadStore, saveKey } from "@/lib/clientStore";

const STORAGE_KEY = "cps-game-v1";
const TRAINING_KEY = "cps-training-v1";
const LAST_REVIEW_KEY = "cps-last-review-v1"; // legacy single review, migrated into REVIEWS_KEY
const REVIEWS_KEY = "cps-reviews-v1";

type InterviewEntry =
  | { kind: "interviewer"; text: string }
  | { kind: "you"; text: string }
  | { kind: "feedback"; feedback: InterviewFeedback };

// A snapshot of a scenario's end state — sidebar metrics + the last coach
// review — captured when the user ends or switches scenarios, so it can be
// revisited later.
interface LastReview {
  id: string;
  savedAt: string;
  scenarioName: string;
  accountName: string;
  accountType: string;
  location: string;
  title: string;
  stageLabel: string;
  estimatedValue: number;
  day: number;
  daysSinceCustomerContact: number;
  resources: ResourcePool;
  coverage: Record<string, number>;
  known: { area: DiscoveryArea; content: string }[];
  flags: string[];
  coach: CoachReview | null;
}

export default function Home() {
  const [game, setGame] = useState<GameState | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coach, setCoach] = useState<CoachReview | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  // Retained across moves (unlike `coach`, which clears on each turn) so the
  // most recent review can be folded into the last-scenario snapshot.
  const [latestCoach, setLatestCoach] = useState<CoachReview | null>(null);
  const [reviews, setReviews] = useState<LastReview[]>([]);
  const logRef = useRef<HTMLDivElement>(null);

  // Interview Drill mode + Training.
  const [mode, setMode] = useState<"play" | "interview" | "training">("play");
  const [iEntries, setIEntries] = useState<InterviewEntry[]>([]);
  const [iInput, setIInput] = useState("");
  const [iLoading, setILoading] = useState(false);
  const iLogRef = useRef<HTMLDivElement>(null);

  // Persistent training store (accumulates across scenarios/sessions).
  const [trainingEvents, setTrainingEvents] = useState<LearningEvent[]>([]);
  const [ruleOverrides, setRuleOverrides] = useState<Record<string, RuleOverride>>({});

  // Render an inert shell until mounted + loaded from the server file store, so
  // hydration always matches (no mismatch from persisted state or extensions)
  // and the first real render already has the durable data.
  const [mounted, setMounted] = useState(false);

  // Load all persisted state from the server store on mount. One-time: adopt
  // any pre-existing browser localStorage into the server store, then drop it.
  useEffect(() => {
    (async () => {
      const data = await loadStore();

      const pickLocal = (key: string): unknown => {
        try {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : undefined;
        } catch {
          return undefined;
        }
      };
      const resolve = (key: string): unknown => {
        if (data[key] !== undefined) return data[key];
        const local = pickLocal(key);
        if (local !== undefined) {
          saveKey(key, local);
          try { localStorage.removeItem(key); } catch { /* ignore */ }
        }
        return local;
      };

      const g = resolve(STORAGE_KEY);
      if (g) setGame(g as GameState);

      const training = resolve(TRAINING_KEY) as
        | { events?: LearningEvent[]; ruleOverrides?: Record<string, RuleOverride> }
        | undefined;
      if (training?.events) setTrainingEvents(training.events);
      if (training?.ruleOverrides) setRuleOverrides(training.ruleOverrides);

      let revs = resolve(REVIEWS_KEY) as LastReview[] | undefined;
      if (!Array.isArray(revs)) {
        const legacy = pickLocal(LAST_REVIEW_KEY) as LastReview | undefined;
        if (legacy) {
          if (!legacy.id) legacy.id = `R-${Date.parse(legacy.savedAt) || Date.now()}`;
          revs = [legacy];
          saveKey(REVIEWS_KEY, revs);
          try { localStorage.removeItem(LAST_REVIEW_KEY); } catch { /* ignore */ }
        }
      }
      if (Array.isArray(revs)) setReviews(revs);

      setMounted(true);
    })();
  }, []);

  // Write-through persistence to the server store (after the initial load).
  useEffect(() => {
    if (mounted) saveKey(STORAGE_KEY, game); // null clears the in-progress game
  }, [game, mounted]);

  useEffect(() => {
    if (mounted) saveKey(TRAINING_KEY, { events: trainingEvents, ruleOverrides });
  }, [trainingEvents, ruleOverrides, mounted]);

  // Merge learning events captured by the engine (dedupe by id).
  useEffect(() => {
    const captured = game?.learningEvents;
    if (!captured || captured.length === 0) return;
    setTrainingEvents((prev) => {
      const ids = new Set(prev.map((e) => e.id));
      const add = captured.filter((e) => !ids.has(e.id));
      return add.length ? [...prev, ...add] : prev;
    });
  }, [game]);

  function onRuleOverride(id: string, patch: RuleOverride) {
    setRuleOverrides((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  // Snapshot the current scenario's end state (sidebar metrics + last coach
  // review) and append it to the persisted history, so every scenario is kept.
  function captureLastReview() {
    if (!game) return;
    const opp = game.opportunity;
    const snapshot: LastReview = {
      id: `R-${Date.now()}`,
      savedAt: new Date().toISOString(),
      scenarioName: SCENARIOS.find((s) => s.id === game.scenarioId)?.name ?? game.scenarioId,
      accountName: opp.accountName,
      accountType: opp.accountType,
      location: opp.location,
      title: opp.title,
      stageLabel: STAGE_LABELS[opp.stage],
      estimatedValue: opp.estimatedValue,
      day: game.day,
      daysSinceCustomerContact: opp.daysSinceCustomerContact,
      resources: opp.resources,
      coverage: discoveryCoverage(game),
      known: opp.facts.filter((f) => f.revealed).map((f) => ({ area: f.area, content: f.content })),
      flags: opp.flags,
      coach: latestCoach,
    };
    const next = [snapshot, ...reviews]; // most recent first
    setReviews(next);
    saveKey(REVIEWS_KEY, next);
  }

  function removeReview(id: string) {
    setReviews((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveKey(REVIEWS_KEY, next);
      return next;
    });
  }

  // Auto-scroll conversation.
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [game?.log.length, loading]);

  function start(scenarioId: string) {
    captureLastReview(); // snapshot any scenario being replaced
    const seed = Math.floor(Math.random() * 0xffffffff);
    setGame(buildGame(scenarioId, seed));
    setCoach(null);
    setLatestCoach(null);
    setError(null);
  }

  function reset() {
    captureLastReview(); // snapshot before leaving the scenario
    localStorage.removeItem(STORAGE_KEY);
    setGame(null);
    setCoach(null);
    setLatestCoach(null);
    setInput("");
    setError(null);
    setMode("play");
  }

  async function sendMove() {
    if (!game || !input.trim() || loading) return;
    setLoading(true);
    setError(null);
    setCoach(null);
    try {
      const res = await fetch("/api/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: game, userMessage: input }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setGame(data.state as GameState);
      setInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function getCoach() {
    if (!game || coachLoading) return;
    setCoachLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: game }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setCoach(data.review as CoachReview);
      setLatestCoach(data.review as CoachReview);
      // Capture the coach's structured learning records into the training store.
      const coachEvents = (data.learningEvents ?? []) as Omit<LearningEvent, "id" | "scenarioId" | "account" | "day" | "source">[];
      if (coachEvents.length && game) {
        const stamped: LearningEvent[] = coachEvents.map((le, i) => ({
          ...le,
          id: `CLE-${Date.now()}-${i}`,
          scenarioId: game.scenarioId,
          account: game.opportunity.accountName,
          day: game.day,
          source: "coach",
        }));
        setTrainingEvents((prev) => [...prev, ...stamped]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setCoachLoading(false);
    }
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      sendMove();
    }
  }

  // ---- Interview Drill ----
  useEffect(() => {
    if (iLogRef.current) iLogRef.current.scrollTop = iLogRef.current.scrollHeight;
  }, [iEntries.length, iLoading]);

  async function startInterview() {
    if (!game || iLoading) return;
    setMode("interview");
    setIEntries([]);
    setIInput("");
    setError(null);
    setILoading(true);
    try {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: game, transcript: [], mode: "start" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setIEntries([{ kind: "interviewer", text: data.interviewerLine }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setILoading(false);
    }
  }

  async function answerInterview() {
    if (!game || !iInput.trim() || iLoading) return;
    const answer = iInput.trim();
    setILoading(true);
    setError(null);

    // Build the transcript (interviewer/you lines only) including this answer.
    const priorTurns: InterviewTurn[] = iEntries
      .filter((e): e is Extract<InterviewEntry, { kind: "interviewer" | "you" }> => e.kind !== "feedback")
      .map((e) => ({ role: e.kind, text: e.text }));
    const transcript: InterviewTurn[] = [...priorTurns, { role: "you", text: answer }];

    setIEntries((prev) => [...prev, { kind: "you", text: answer }]);
    setIInput("");

    try {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: game, transcript, mode: "answer" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setIEntries((prev) => [
        ...prev,
        { kind: "feedback", feedback: data.feedback as InterviewFeedback },
        { kind: "interviewer", text: data.interviewerLine as string },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setILoading(false);
    }
  }

  function onInterviewKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      answerInterview();
    }
  }

  // Inert, deterministic shell until mounted — see note by the `mounted` state.
  if (!mounted) return <div className="app" suppressHydrationWarning />;

  // ---- Training (available any time) ----
  if (mode === "training") {
    return (
      <div className="app">
        <div className="topbar">
          <div>
            <h1>Training</h1>
            <div className="sub">Your commercial playbook — built from what you&rsquo;ve actually worked through</div>
          </div>
          <button className="btn" onClick={() => setMode("play")}>← Back</button>
        </div>
        <TrainingView
          events={trainingEvents}
          ruleOverrides={ruleOverrides}
          onRuleOverride={onRuleOverride}
          onStartScenario={(id) => { start(id); setMode("play"); }}
        />
      </div>
    );
  }

  // ---- Scenario picker ----
  if (!game) {
    return (
      <div className="app">
        <div className="topbar">
          <div>
            <h1>Commercial Pipeline Simulator</h1>
            <div className="sub">ANZ scientific / laboratory-automation territory — interview training</div>
          </div>
          <button className="btn" onClick={() => setMode("training")}>
            {trainingEvents.length > 0 ? `Training (${trainingEvents.length})` : "Training"}
          </button>
        </div>
        <div className="intro">
          You are the <strong>Senior Account Manager</strong> for a fictional ANZ scientific-instrumentation and
          laboratory-automation territory. Your job is not simply to close deals — it is to qualify opportunities,
          understand customer problems, coordinate internal specialists, protect company resources and shape
          commercially viable solutions. You&rsquo;ll receive incomplete information. Ask questions. Some opportunities
          will fail regardless of what you do. Your commercial coach reviews decisions <em>afterwards</em>, never while
          you&rsquo;re making them.
        </div>
        <p className="sub" style={{ marginTop: 18 }}>Pick a scenario to begin:</p>
        <div className="picker">
          {SCENARIOS.map((s) => (
            <div className="card" key={s.id}>
              <div className="family">{s.family}</div>
              <h3>{s.name}</h3>
              <div className="teaches">Tests: {s.teaches.join(" · ")}</div>
              <button className="btn primary" onClick={() => start(s.id)}>
                Start scenario
              </button>
            </div>
          ))}
        </div>
        {reviews.length > 0 && (
          <div className="reviews">
            <h2 className="reviews-head">Past scenario reviews <span className="sub">({reviews.length})</span></h2>
            {reviews.map((r, i) => (
              <LastReviewPanel key={r.id} review={r} defaultOpen={i === 0} onRemove={() => removeReview(r.id)} />
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---- Play view ----
  const opp = game.opportunity;
  const coverage = discoveryCoverage(game);
  const knownFacts = opp.facts.filter((f) => f.revealed);
  const areas = Object.keys(DISCOVERY_AREA_LABELS) as DiscoveryArea[];

  return (
    <div className="app">
      <div className="topbar">
        <div>
          <h1>{opp.accountName}</h1>
          <div className="sub">
            {opp.title} · {opp.accountType} · {opp.location} · Day {game.day}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {mode === "interview" && (
            <button className="btn" onClick={() => setMode("play")}>
              ← Back to simulation
            </button>
          )}
          <button className="btn" onClick={() => setMode("training")}>
            {trainingEvents.length > 0 ? `Training (${trainingEvents.length})` : "Training"}
          </button>
          <button className="btn ghost" onClick={reset}>
            End &amp; choose another
          </button>
        </div>
      </div>

      {mode === "interview" ? (
        <div className="conversation">
          <div className="log" ref={iLogRef}>
            <div className="msg system">
              <div className="who">Interview panel</div>
              An experienced commercial peer will question you on the opportunity you just worked. Answer as you would
              in a real interview — phrase things as how you <em>would</em> approach it, not as real past experience.
            </div>
            {iEntries.map((e, i) => {
              if (e.kind === "interviewer")
                return (
                  <div className="msg customer" key={i}>
                    <div className="who">Interviewer</div>
                    {e.text}
                  </div>
                );
              if (e.kind === "you")
                return (
                  <div className="msg user_move" key={i}>
                    <div className="who">You</div>
                    {e.text}
                  </div>
                );
              const f = e.feedback;
              return (
                <div className="coach" key={i} style={{ marginTop: 0, marginBottom: 12 }}>
                  <div className="sub" style={{ marginBottom: 8 }}>Relates to: {f.relatesTo}</div>
                  <section className="worked">
                    <h5>Strong</h5>
                    <p>{f.worked}</p>
                  </section>
                  <section className="missed">
                    <h5>Weak / missed</h5>
                    <p>{f.missed}</p>
                  </section>
                  {f.dimensions?.length > 0 && (
                    <div className="dims">
                      {f.dimensions.map((d, j) => (
                        <div className="dim" key={j}>
                          <div className="dim-head">
                            <span>{d.name}</span>
                            <span className="score">{d.score}/10</span>
                          </div>
                          <div className="dim-note">{d.note}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {iLoading && <div className="thinking">The interviewer is considering…</div>}
          </div>
          <div className="composer">
            <textarea
              placeholder="Your answer…  (⌘/Ctrl+Enter to send)"
              value={iInput}
              onChange={(e) => setIInput(e.target.value)}
              onKeyDown={onInterviewKey}
              disabled={iLoading}
            />
          </div>
          <div className="actions-row">
            <button className="btn primary" onClick={answerInterview} disabled={iLoading || !iInput.trim()}>
              {iLoading ? "Sending…" : "Answer"}
            </button>
            <button className="btn" onClick={startInterview} disabled={iLoading}>
              Restart interview
            </button>
          </div>
          {error && <div className="error">{error}</div>}
        </div>
      ) : (
      <>
      <div className="play">
        <div className="conversation">
          <div className="log" ref={logRef}>
            {game.log.map((e, i) => (
              <div className={`msg ${e.kind}`} key={i}>
                {e.speaker && <div className="who">{e.speaker}</div>}
                {e.text}
              </div>
            ))}
            {loading && <div className="thinking">The territory is responding…</div>}
          </div>

          <div className="composer">
            <textarea
              placeholder="What do you want to do? e.g. 'Walk me through your current ELISA process, especially where the team drowns at peak volume.'  (⌘/Ctrl+Enter to send)"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKey}
              disabled={loading}
            />
          </div>
          <div className="actions-row">
            <button className="btn primary" onClick={sendMove} disabled={loading || !input.trim()}>
              {loading ? "Sending…" : "Make this move"}
            </button>
            <button className="btn" onClick={getCoach} disabled={coachLoading}>
              {coachLoading ? "Coach reviewing…" : "Ask the coach to review"}
            </button>
            <button className="btn" onClick={startInterview} disabled={iLoading}>
              Interview me on this
            </button>
          </div>
          {error && <div className="error">{error}</div>}
        </div>

        <div className="sidebar">
          <div className="panel">
            <h4>Opportunity</h4>
            <div className="kv">
              <span className="k">Stage</span>
              <span className="v">
                <span className="stage-badge">{STAGE_LABELS[opp.stage]}</span>
              </span>
            </div>
            <div className="kv">
              <span className="k">Est. value</span>
              <span className="v">${opp.estimatedValue.toLocaleString()}</span>
            </div>
            <div className="kv">
              <span className="k">Days since contact</span>
              <span className="v">{opp.daysSinceCustomerContact}</span>
            </div>
          </div>

          <div className="panel">
            <h4>Internal resources used</h4>
            <div className="kv"><span className="k">Applications</span><span className="v">{opp.resources.applicationsHoursUsed} h</span></div>
            <div className="kv"><span className="k">Service</span><span className="v">{opp.resources.serviceHoursUsed} h</span></div>
            <div className="kv"><span className="k">Digital</span><span className="v">{opp.resources.digitalHoursUsed} h</span></div>
            <div className="kv"><span className="k">Travel cost</span><span className="v">${opp.resources.travelCost.toLocaleString()}</span></div>
          </div>

          <div className="panel">
            <h4>Discovery coverage</h4>
            {areas.map((a) => {
              const v = coverage[a] ?? 0;
              return (
                <div className="cov-row" key={a}>
                  <div className="cov-label">
                    <span>{DISCOVERY_AREA_LABELS[a]}</span>
                    <span>{Math.round(v * 100)}%</span>
                  </div>
                  <div className="bar"><span style={{ width: `${Math.round(v * 100)}%` }} /></div>
                </div>
              );
            })}
          </div>

          <div className="panel">
            <h4>What you&rsquo;ve uncovered</h4>
            {knownFacts.length === 0 && <div className="known-empty">Nothing substantive yet — start asking.</div>}
            {knownFacts.map((f) => (
              <div className="known-item" key={f.id}>
                <div className="area">{DISCOVERY_AREA_LABELS[f.area]}</div>
                {f.content}
              </div>
            ))}
          </div>

          {opp.flags.length > 0 && (
            <div className="panel">
              <h4>Watch-outs flagged</h4>
              {opp.flags.map((fl) => (
                <span className="flag" key={fl}>{fl.replace(/_/g, " ")}</span>
              ))}
            </div>
          )}
        </div>
      </div>

      {coach && (
        <div className="coach">
          <h3>Commercial Coach — review</h3>
          <section className="worked">
            <h5>What worked</h5>
            <p>{coach.whatWorked}</p>
          </section>
          <section className="missed">
            <h5>What was missed</h5>
            <p>{coach.whatMissed}</p>
          </section>
          <section className="risk">
            <h5>Risk created</h5>
            <p>{coach.riskCreated}</p>
          </section>
          <section>
            <h5>Alternative</h5>
            <p>{coach.alternative}</p>
          </section>
          <section>
            <h5>Commercial principle</h5>
            <p>{coach.principle}</p>
          </section>
          {coach.dimensions?.length > 0 && (
            <section>
              <h5>Dimensions</h5>
              <div className="dims">
                {coach.dimensions.map((d, i) => (
                  <div className="dim" key={i}>
                    <div className="dim-head">
                      <span>{d.name}</span>
                      <span className="score">{d.score}/10</span>
                    </div>
                    <div className="dim-note">{d.note}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
      </>
      )}
    </div>
  );
}

function LastReviewPanel({
  review,
  defaultOpen,
  onRemove,
}: {
  review: LastReview;
  defaultOpen?: boolean;
  onRemove?: () => void;
}) {
  const areas = Object.keys(DISCOVERY_AREA_LABELS) as DiscoveryArea[];
  const when = new Date(review.savedAt).toLocaleString();
  const c = review.coach;
  return (
    <details className="lastreview" open={defaultOpen}>
      <summary>
        <strong>{review.accountName}</strong>
        <span className="sub"> · {review.title} · {review.stageLabel} · saved {when}</span>
        {onRemove && (
          <button
            className="btn ghost review-remove"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onRemove();
            }}
          >
            Remove
          </button>
        )}
      </summary>

      <div className="lastreview-body">
        <div className="panel">
          <h4>Where it ended</h4>
          <div className="kv"><span className="k">Stage</span><span className="v"><span className="stage-badge">{review.stageLabel}</span></span></div>
          <div className="kv"><span className="k">Est. value</span><span className="v">${review.estimatedValue.toLocaleString()}</span></div>
          <div className="kv"><span className="k">Day</span><span className="v">{review.day}</span></div>
          <div className="kv"><span className="k">Days since contact</span><span className="v">{review.daysSinceCustomerContact}</span></div>
          <div className="kv"><span className="k">Applications</span><span className="v">{review.resources.applicationsHoursUsed} h</span></div>
          <div className="kv"><span className="k">Service</span><span className="v">{review.resources.serviceHoursUsed} h</span></div>
          <div className="kv"><span className="k">Digital</span><span className="v">{review.resources.digitalHoursUsed} h</span></div>
          <div className="kv"><span className="k">Travel cost</span><span className="v">${review.resources.travelCost.toLocaleString()}</span></div>
        </div>

        <div className="panel">
          <h4>Discovery coverage</h4>
          {areas.map((a) => {
            const v = review.coverage[a] ?? 0;
            return (
              <div className="cov-row" key={a}>
                <div className="cov-label"><span>{DISCOVERY_AREA_LABELS[a]}</span><span>{Math.round(v * 100)}%</span></div>
                <div className="bar"><span style={{ width: `${Math.round(v * 100)}%` }} /></div>
              </div>
            );
          })}
        </div>

        <div className="panel">
          <h4>What you uncovered</h4>
          {review.known.length === 0 && <div className="known-empty">Nothing substantive.</div>}
          {review.known.map((f, i) => (
            <div className="known-item" key={i}>
              <div className="area">{DISCOVERY_AREA_LABELS[f.area]}</div>
              {f.content}
            </div>
          ))}
        </div>

        {review.flags.length > 0 && (
          <div className="panel">
            <h4>Watch-outs flagged</h4>
            {review.flags.map((fl) => (
              <span className="flag" key={fl}>{fl.replace(/_/g, " ")}</span>
            ))}
          </div>
        )}
      </div>

      {c ? (
        <div className="coach" style={{ marginTop: 14 }}>
          <h3>Commercial Coach — last review</h3>
          <section className="worked"><h5>What worked</h5><p>{c.whatWorked}</p></section>
          <section className="missed"><h5>What was missed</h5><p>{c.whatMissed}</p></section>
          <section className="risk"><h5>Risk created</h5><p>{c.riskCreated}</p></section>
          <section><h5>Alternative</h5><p>{c.alternative}</p></section>
          <section><h5>Commercial principle</h5><p>{c.principle}</p></section>
          {c.dimensions?.length > 0 && (
            <section>
              <h5>Dimensions</h5>
              <div className="dims">
                {c.dimensions.map((d, i) => (
                  <div className="dim" key={i}>
                    <div className="dim-head"><span>{d.name}</span><span className="score">{d.score}/10</span></div>
                    <div className="dim-note">{d.note}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="sub" style={{ marginTop: 12 }}>
          No coach review was captured for this scenario — click &ldquo;Ask the coach to review&rdquo; during a
          scenario to save one here.
        </div>
      )}
    </details>
  );
}
