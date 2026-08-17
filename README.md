# Commercial Pipeline Simulator

An agent-based interview-training environment for a technical/scientific professional
moving into a commercial account-management role (ANZ scientific / laboratory-automation).

You play a **Senior Account Manager**. The simulator hands you incomplete information;
you investigate, make commercial decisions, see realistic consequences, and get
coaching **afterwards** — never while you're deciding.

## Architecture

A deterministic TypeScript engine owns all the numbers (stages, scores, hidden
information, resources, time). Claude only voices dialogue and coaching and proposes
structured actions that the engine then executes — so the "world" stays consistent and
the model can't quietly rewrite the state.

```
Browser (Next.js UI, holds game state in localStorage)
   │
   ├─ POST /api/turn   → Claude interprets your move → engine applies it deterministically
   └─ POST /api/coach  → Claude reviews the decision log + engine state
   │
src/engine/  ← deterministic core (types, scenarios, engine, seeded RNG)
```

## Setup

1. Install dependencies (already done if you're reading this after the build):

   ```bash
   npm install
   ```

2. Add your Anthropic API key. Copy the example and fill it in:

   ```bash
   cp .env.local.example .env.local
   ```

   Then edit `.env.local` and set `ANTHROPIC_API_KEY`. Get a key at
   <https://console.anthropic.com/settings/keys>. The key is used **server-side only**
   and never reaches the browser.

   The model defaults to `claude-opus-5`. To cut cost, set `ANTHROPIC_MODEL=claude-sonnet-5`.

3. Run it:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>.

## How to use it

- Pick a scenario. You get a Monday-morning-style opening from the customer.
- Type what you'd actually do in plain language: ask discovery questions, bring in a
  specialist, push for a quote, offer a discount, book a site visit, let time pass.
- The sidebar tracks what you've **uncovered**, your discovery coverage by area, the
  internal hours you've burned, and any watch-outs the engine has flagged.
- Hit **Ask the coach to review** at any point for a What Worked / What Was Missed /
  Risk Created / Alternative / Principle write-up.
- Hit **Interview me on this** to switch into **Interview Drill mode**: an experienced
  commercial peer questions you on the opportunity you just worked — pressing on the
  deal-critical facts you missed, the flags you raised, and your key decisions. Each
  answer gets private coaching (strong / weak + 1–10 dimensions) and a sharper follow-up.
- Hit **Training** (available any time) to open your **commercial playbook** — a
  persistent, keyword-searchable learning history that accumulates across every scenario
  and session.

## Training Intelligence

As you play, the engine automatically captures **structured learning records** (per the
addendum §5) whenever something instructive happens — quoting early, using Applications
before qualifying, discounting reflexively, going quiet, or uncovering a deal-critical
fact. Asking the coach to review adds richer, reflective records. From those records the
Training area builds:

- **At-a-glance** counts (records, strong, to-improve, scenarios, rules).
- **Plain-language keyword search** — type `discount`, `sponsor leaves`, `when do I use
  Applications?` and get back the relevant principles, the situations you worked, and the
  interview topics they map to.
- **KNOW / RECOGNISE / NEED TO PRACTISE** — evidence-based, not arbitrary percentages.
- **Auto-learned rules** that emerge from your repeated mistakes; pin, edit, remove, or
  flag them as interview-critical.
- **By-category** browsing across the nine commercial categories.
- **Generate Interview Cheat Sheet** — a compressed 1–2 page summary built from *your*
  history (pipeline, discovery questions, who-to-involve, before-I-quote checklist,
  when-things-go-wrong, commercial language, your five lessons, your five memorable
  scenarios, and the process questions you still need to ask the employer).

## Data & persistence

All your state — the training playbook, scenario-review history, generated report/cheat
sheet, and the in-progress scenario — is stored **server-side as JSON files** under a
local `data/` directory (one file per key, e.g. `data/cps-reviews-v1.json`), served via
`/api/store`. This means:

- It **survives clearing your browser** (it's on disk, not in `localStorage`).
- It's **shared across any browser** that hits the same dev server — so your phone, a
  normal window, and an incognito window all see the same data (no per-browser siloing).
- It lives on **whatever machine runs `npm run dev`**. The `data/` directory is
  git-ignored (it's your personal training data). Back it up by copying that folder.

On first run after upgrading, any existing `localStorage` data is automatically migrated
into the file store. (If you ever want a database instead, the storage layer in
`src/lib/store.ts` is a thin swap to SQLite.)

Hidden information is only revealed when you genuinely ask the right kind of question.
Shallow questions surface nothing — that's by design. You can quote too early, waste
Applications time, or miss the real decision-maker, and the consequences will bite.

## Scenarios in V1

1. **Vague Automation Request** — *"We want to automate this assay."* Tests discovery,
   qualification, and not jumping to a solution.
2. **Customer Requests a Specific Instrument** — *"Just get me a price for the BenchMate."*
   Tests listening, solution-vs-product-taking, and respectfully challenging assumptions.

## Integrity constraint

This produces **synthetic commercial preparation**, not real experience. When turning a
scenario into an interview answer, phrase it as a hypothetical approach ("My approach
would be…"), never as real employment history.

## Roadmap (next)

- More scenario families (§26): complex integrated workflow, price-too-high, resource-hungry
  opportunity, restructure, competitor entry, implementation problem, successful handover.
- Territory mode (Mode B): 8–12 accounts evolving in parallel with a time engine.
