"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CATEGORIES,
  CONCEPT_LABELS,
  WHAT_WOULD_I_DO,
  deriveKnowledge,
  deriveRules,
  searchEvents,
} from "@/engine/training";
import { SCENARIOS } from "@/engine/scenarios";
import type { LearningEvent } from "@/engine/types";
import type { CheatSheet } from "./api/training/route";
import type { TrainingReport } from "./api/report/route";
import { loadStore, saveKey } from "@/lib/clientStore";

export interface RuleOverride {
  text?: string;
  pinned?: boolean;
  important?: boolean;
  removed?: boolean;
}

const REPORT_KEY = "cps-report-v1";
const SHEET_KEY = "cps-cheatsheet-v1";

export default function TrainingView({
  events,
  ruleOverrides,
  onRuleOverride,
  onStartScenario,
}: {
  events: LearningEvent[];
  ruleOverrides: Record<string, RuleOverride>;
  onRuleOverride: (id: string, patch: RuleOverride) => void;
  onStartScenario?: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sheet, setSheet] = useState<CheatSheet | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<TrainingReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Reload the last-generated report and cheat sheet from the server store so
  // they survive leaving the Training area (they cost an API call to regenerate).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await loadStore();
      if (cancelled) return;
      const pickLocal = (k: string): unknown => {
        try {
          const raw = localStorage.getItem(k);
          return raw ? JSON.parse(raw) : undefined;
        } catch {
          return undefined;
        }
      };
      const resolve = (k: string): unknown => {
        if (data[k] !== undefined) return data[k];
        const local = pickLocal(k);
        if (local !== undefined) {
          saveKey(k, local);
          try { localStorage.removeItem(k); } catch { /* ignore */ }
        }
        return local;
      };
      const r = resolve(REPORT_KEY);
      if (r) setReport(r as TrainingReport);
      const s = resolve(SHEET_KEY);
      if (s) setSheet(s as CheatSheet);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const knowledge = useMemo(() => deriveKnowledge(events), [events]);
  const rules = useMemo(() => {
    return deriveRules(events)
      .map((r) => ({ ...r, ...(ruleOverrides[r.id] ?? {}) }))
      .filter((r) => !r.removed)
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || Number(!!b.important) - Number(!!a.important));
  }, [events, ruleOverrides]);

  const grouped = useMemo(
    () => CATEGORIES.map((cat) => ({ cat, items: events.filter((e) => e.category === cat) })).filter((g) => g.items.length),
    [events]
  );

  const searchHits = useMemo(() => (query.trim() ? searchEvents(events, query) : []), [events, query]);
  const wwidHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return WHAT_WOULD_I_DO.filter((r) => (r.situation + " " + r.instinct).toLowerCase().includes(q));
  }, [query]);

  const strong = events.filter((e) => e.assessment === "strong").length;
  const weak = events.filter((e) => e.assessment === "weak").length;
  const scenarios = new Set(events.map((e) => e.scenarioId)).size;

  async function generateReport() {
    if (reportLoading) return;
    setReportLoading(true);
    setReportError(null);
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setReport(data.report as TrainingReport);
      saveKey(REPORT_KEY, data.report);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setReportLoading(false);
    }
  }

  async function generateSheet() {
    if (sheetLoading) return;
    setSheetLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setSheet(data.sheet as CheatSheet);
      saveKey(SHEET_KEY, data.sheet);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSheetLoading(false);
    }
  }

  if (events.length === 0) {
    return (
      <div className="panel">
        <h4>Training — your commercial playbook</h4>
        <p className="sub">
          Nothing captured yet. Play a scenario and make some moves — quoting, involving Applications, discounting,
          uncovering budget or the real decision-maker — and lessons will be logged here automatically. Ask the coach
          to review for even richer records. Everything you learn accumulates across scenarios.
        </p>
      </div>
    );
  }

  const assessBadge = (a: LearningEvent["assessment"]) => (
    <span className={`abadge ${a}`}>{a}</span>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* At a glance */}
      <div className="panel">
        <h4>At a glance</h4>
        <div className="glance">
          <div className="stat"><div className="n">{events.length}</div><div className="l">records</div></div>
          <div className="stat"><div className="n" style={{ color: "var(--good)" }}>{strong}</div><div className="l">strong</div></div>
          <div className="stat"><div className="n" style={{ color: "var(--bad)" }}>{weak}</div><div className="l">to improve</div></div>
          <div className="stat"><div className="n">{scenarios}</div><div className="l">scenarios</div></div>
          <div className="stat"><div className="n">{rules.length}</div><div className="l">rules</div></div>
        </div>
      </div>

      {/* Keyword search */}
      <div className="panel">
        <h4>Search your learning (plain language)</h4>
        <input
          className="search"
          placeholder="e.g. quote, discount, sponsor leaves, when do I use Applications?"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query.trim() && (
          <div style={{ marginTop: 10 }}>
            {wwidHits.map((r, i) => (
              <div className="known-item" key={"w" + i}>
                <div className="area">First instinct</div>
                <strong>{r.situation}</strong> — {r.instinct}
              </div>
            ))}
            {searchHits.length === 0 && wwidHits.length === 0 && (
              <div className="known-empty">No matches yet — try a broader term.</div>
            )}
            {searchHits.map((e) => (
              <div className="known-item" key={e.id}>
                <div className="area">{e.category} · {CONCEPT_LABELS[e.concept] ?? e.concept} {assessBadge(e.assessment)}</div>
                {e.situation}
                <div className="sub" style={{ marginTop: 3 }}>
                  {e.principles[0]} · <em>maps to:</em> {e.interviewTopics.join(", ")}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* KNOW / RECOGNISE / PRACTISE */}
      <div className="panel">
        <h4>Where you stand</h4>
        <div className="krp">
          <div>
            <div className="krp-head good">KNOW</div>
            {knowledge.know.length ? knowledge.know.map((k) => <div className="krp-item" key={k}>{k}</div>) : <div className="known-empty">—</div>}
          </div>
          <div>
            <div className="krp-head warn">RECOGNISE</div>
            {knowledge.recognise.length ? knowledge.recognise.map((k) => <div className="krp-item" key={k}>{k}</div>) : <div className="known-empty">—</div>}
          </div>
          <div>
            <div className="krp-head bad">NEED TO PRACTISE</div>
            {knowledge.practise.length ? knowledge.practise.map((k) => <div className="krp-item" key={k}>{k}</div>) : <div className="known-empty">—</div>}
          </div>
        </div>
      </div>

      {/* Learned rules */}
      {rules.length > 0 && (
        <div className="panel">
          <h4>My learned rules</h4>
          {rules.map((r) => (
            <div className="rule" key={r.id}>
              {editing === r.id ? (
                <div style={{ flex: 1 }}>
                  <input className="search" value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <div style={{ marginTop: 6, display: "flex", gap: 6 }}>
                    <button className="btn" onClick={() => { onRuleOverride(r.id, { text: draft }); setEditing(null); }}>Save</button>
                    <button className="btn ghost" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ flex: 1 }}>
                    {r.important && <span className="flag" style={{ color: "var(--accent)", borderColor: "#2f5f88", background: "#1c3448" }}>interview-critical</span>}
                    {r.pinned && <span className="pin">📌</span>} {r.text}
                    <div className="sub" style={{ marginTop: 2 }}>seen {r.occurrences}×</div>
                  </div>
                  <div className="rule-controls">
                    <button className="btn ghost" title="Pin" onClick={() => onRuleOverride(r.id, { pinned: !r.pinned })}>{r.pinned ? "Unpin" : "Pin"}</button>
                    <button className="btn ghost" title="Mark for interview" onClick={() => onRuleOverride(r.id, { important: !r.important })}>★</button>
                    <button className="btn ghost" onClick={() => { setEditing(r.id); setDraft(r.text); }}>Edit</button>
                    <button className="btn ghost" onClick={() => onRuleOverride(r.id, { removed: true })}>Remove</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Category groups */}
      <div className="panel">
        <h4>By commercial category</h4>
        {grouped.map((g) => (
          <details className="catgroup" key={g.cat}>
            <summary>{g.cat} <span className="sub">({g.items.length})</span></summary>
            {g.items.slice(-8).reverse().map((e) => (
              <div className="known-item" key={e.id}>
                <div className="area">{CONCEPT_LABELS[e.concept] ?? e.concept} {assessBadge(e.assessment)}</div>
                {e.situation}
                <div className="sub" style={{ marginTop: 3 }}>{e.principles[0]}</div>
              </div>
            ))}
          </details>
        ))}
      </div>

      {/* Training report */}
      <div className="panel">
        <h4>Training report</h4>
        <p className="sub" style={{ marginTop: 0 }}>A deeper longitudinal read — what commercial judgement you&rsquo;ve shown, the patterns emerging over time, and what to practise next.</p>
        <button className="btn primary" onClick={generateReport} disabled={reportLoading}>
          {reportLoading ? "Analysing your history…" : report ? "Regenerate report" : "Generate training report"}
        </button>
        {reportError && <div className="error">{reportError}</div>}
        {report && <ReportView report={report} onStartScenario={onStartScenario} />}
      </div>

      {/* Cheat sheet */}
      <div className="panel">
        <h4>Interview cheat sheet</h4>
        <p className="sub" style={{ marginTop: 0 }}>A compressed 1–2 page summary built from your training — for review right before the interview.</p>
        <button className="btn primary" onClick={generateSheet} disabled={sheetLoading}>
          {sheetLoading ? "Generating…" : sheet ? "Regenerate cheat sheet" : "Generate interview cheat sheet"}
        </button>
        {error && <div className="error">{error}</div>}
        {sheet && <CheatSheetView sheet={sheet} />}
      </div>
    </div>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="cs-section">
      <h5>{title}</h5>
      <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
}

function Chips({ items }: { items: string[] }) {
  if (!items?.length) return <div className="known-empty">—</div>;
  return <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{items.map((x, i) => <li key={i} style={{ fontSize: 13, marginBottom: 3 }}>{x}</li>)}</ul>;
}

function ReportView({ report, onStartScenario }: { report: TrainingReport; onStartScenario?: (id: string) => void }) {
  const trendMark = (t: string) => {
    const l = t.toLowerCase();
    if (l.includes("improv")) return "↗";
    if (l.includes("slip") || l.includes("declin")) return "↘";
    return "→";
  };
  return (
    <div className="report">
      <div className="rp-readiness">
        <div className="rp-verdict">{report.readiness}</div>
      </div>

      <div className="rp-grid3">
        <div className="cs-section"><h5>Strongest areas</h5><Chips items={report.strongest} /></div>
        <div className="cs-section"><h5>Developing areas</h5><Chips items={report.developing} /></div>
        <div className="cs-section"><h5>Interview priorities</h5><Chips items={report.interviewPriorities} /></div>
      </div>

      {report.behaviourPatterns?.length > 0 && (
        <div className="cs-section">
          <h5>Behaviour patterns over time</h5>
          {report.behaviourPatterns.map((p, i) => (
            <div key={i} className="rp-pattern">
              <span className={`abadge ${p.kind === "risk" ? "weak" : p.kind === "positive" ? "strong" : "neutral"}`}>
                {p.kind === "improving" ? "improving" : p.kind}
              </span>{" "}
              {p.text}
            </div>
          ))}
        </div>
      )}

      {report.skillMatrix?.length > 0 && (
        <div className="cs-section">
          <h5>Skill matrix</h5>
          <div className="dims">
            {report.skillMatrix.map((s, i) => (
              <div className="dim" key={i}>
                <div className="dim-head">
                  <span>{s.skill}</span>
                  <span className="score">{trendMark(s.trend)} {s.level}</span>
                </div>
                <div className="dim-note"><strong>Evidence:</strong> {s.evidence}</div>
                <div className="dim-note"><strong>Common mistake:</strong> {s.commonMistake}</div>
                <div className="dim-note"><strong>Next:</strong> {s.nextScenario}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {report.decisionHistory?.length > 0 && (
        <div className="cs-section" style={{ gridColumn: "1 / -1" }}>
          <h5>Decision history</h5>
          <div style={{ overflowX: "auto" }}>
            <table className="rp-table">
              <thead><tr><th>Scenario</th><th>Decision</th><th>Outcome</th><th>Lesson</th></tr></thead>
              <tbody>
                {report.decisionHistory.map((d, i) => (
                  <tr key={i}><td>{d.scenario}</td><td>{d.decision}</td><td>{d.outcome}</td><td>{d.lesson}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {report.mistakeLibrary?.length > 0 && (
        <div className="cs-section">
          <h5>Mistake library</h5>
          {report.mistakeLibrary.map((m, i) => (
            <div key={i} className="rp-card">
              <strong>{m.title}</strong>
              <div className="sub">{m.whatHappened}</div>
              <div className="sub"><em>Consequence:</em> {m.consequence}</div>
              <div className="sub"><em>Lesson:</em> {m.lesson}</div>
              <div className="sub"><em>Maps to:</em> {m.interviewRelevance.join(", ")}</div>
            </div>
          ))}
        </div>
      )}

      {report.experienceLibrary?.length > 0 && (
        <div className="cs-section">
          <h5>Experience library <span className="sub">(preparation, not real history)</span></h5>
          {report.experienceLibrary.map((x, i) => (
            <div key={i} className="rp-card">
              <strong>{x.situation}</strong>
              <div className="sub"><em>Approach:</em> {x.decision}</div>
              <div className="sub"><em>Outcome:</em> {x.outcome}</div>
              <div className="sub"><em>Principle:</em> {x.principle}</div>
              <div className="sub"><em>Useful for:</em> {x.usefulFor.join(", ")}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rp-grid3">
        <div className="cs-section"><h5 style={{ color: "var(--good)" }}>Comfortable with</h5><Chips items={report.interviewReadiness.comfortable} /></div>
        <div className="cs-section"><h5 style={{ color: "var(--warn)" }}>Likely to expose me</h5><Chips items={report.interviewReadiness.likelyToExpose} /></div>
        <div className="cs-section"><h5 style={{ color: "var(--accent)" }}>Worth practising again</h5><Chips items={report.interviewReadiness.practiseAgain} /></div>
      </div>

      {report.rapidAnswers?.length > 0 && (
        <div className="cs-section">
          <h5>Rapid interview answers (memory triggers)</h5>
          {report.rapidAnswers.map((r, i) => (
            <div key={i} className="rp-card"><strong>{r.situation}</strong><div className="sub">Think: {r.think}</div></div>
          ))}
        </div>
      )}

      {report.vocabulary?.length > 0 && (
        <div className="cs-section">
          <h5>Commercial vocabulary</h5>
          {report.vocabulary.map((v, i) => (
            <div key={i} className="rp-card">
              <strong>{v.term}</strong> — {v.meaning}
              <div className="sub"><em>Why it matters:</em> {v.whyItMatters}</div>
              {v.exampleFromSim && <div className="sub"><em>From my sim:</em> {v.exampleFromSim}</div>}
            </div>
          ))}
        </div>
      )}

      {report.recommendations?.length > 0 && (
        <div className="cs-section" style={{ gridColumn: "1 / -1" }}>
          <h5>Recommended next</h5>
          <ol style={{ margin: "0 0 8px", paddingLeft: 18 }}>
            {report.recommendations.map((r, i) => (
              <li key={i} style={{ marginBottom: 5, fontSize: 13 }}><strong>{r.title}</strong> — <span className="sub">{r.why}</span></li>
            ))}
          </ol>
          {onStartScenario && (
            <div>
              <div className="sub" style={{ marginBottom: 6 }}>Practise now:</div>
              <div className="actions-row" style={{ marginTop: 0 }}>
                {SCENARIOS.map((s) => (
                  <button key={s.id} className="btn" onClick={() => onStartScenario(s.id)}>{s.name}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CheatSheetView({ sheet }: { sheet: CheatSheet }) {
  return (
    <div className="cheatsheet">
      <Section title="Sales pipeline" items={sheet.pipeline} />
      <Section title="Discovery — questions worth remembering" items={sheet.discovery} />
      <div className="cs-section">
        <h5>Who do I involve?</h5>
        <ul>{sheet.whoToInvolve.map((w, i) => <li key={i}><strong>{w.role}</strong> — {w.when}</li>)}</ul>
      </div>
      <Section title="Before I quote" items={sheet.beforeQuote} />
      <div className="cs-section">
        <h5>When things go wrong</h5>
        <ul>{sheet.whenThingsGoWrong.map((w, i) => <li key={i}><strong>{w.situation}</strong> → {w.instinct}</li>)}</ul>
      </div>
      <div className="cs-section">
        <h5>Commercial language</h5>
        <ul>{sheet.language.map((t, i) => <li key={i}><strong>{t.term}</strong> — {t.meaning}</li>)}</ul>
      </div>
      <Section title="My five lessons" items={sheet.myFiveLessons} />
      <Section title="My five memorable scenarios" items={sheet.myFiveScenarios} />
      <Section title="Questions I still need to ask the employer" items={sheet.questionsForThermo} />
    </div>
  );
}
