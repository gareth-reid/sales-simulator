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
