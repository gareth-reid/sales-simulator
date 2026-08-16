"use client";

import { useMemo, useState } from "react";
import {
  CATEGORIES,
  CONCEPT_LABELS,
  WHAT_WOULD_I_DO,
  deriveKnowledge,
  deriveRules,
  searchEvents,
} from "@/engine/training";
import type { LearningEvent } from "@/engine/types";
import type { CheatSheet } from "./api/training/route";

export interface RuleOverride {
  text?: string;
  pinned?: boolean;
  important?: boolean;
  removed?: boolean;
}

export default function TrainingView({
  events,
  ruleOverrides,
  onRuleOverride,
}: {
  events: LearningEvent[];
  ruleOverrides: Record<string, RuleOverride>;
  onRuleOverride: (id: string, patch: RuleOverride) => void;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sheet, setSheet] = useState<CheatSheet | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
