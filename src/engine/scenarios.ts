import type { Fact, GameState, Opportunity, Stakeholder } from "./types";

// A scenario is a template. buildGame() instantiates a fresh GameState from it.
export interface Scenario {
  id: string;
  name: string;
  family: string; // maps to spec §26 scenario families
  teaches: string[];
  build: () => Opportunity;
}

function baseScores() {
  return {
    customer_need_strength: 55,
    budget_confidence: 20,
    technical_confidence: 25,
    sponsor_strength: 40,
    decision_process_clarity: 15,
    customer_trust: 50,
    competitive_pressure: 20,
    urgency: 45,
  };
}

function emptyResources() {
  return {
    applicationsHoursUsed: 0,
    serviceHoursUsed: 0,
    productHoursUsed: 0,
    digitalHoursUsed: 0,
    travelCost: 0,
  };
}

// ---------------------------------------------------------------------------
// Scenario 1 — Vague Automation Request (spec §26.1)
// "We want to automate this assay."
// ---------------------------------------------------------------------------

const S1_STAKEHOLDERS: Stakeholder[] = [
  {
    id: "s1-lena",
    name: "Dr Lena Marsh",
    role: "QC Laboratory Manager",
    disposition: "neutral",
    known: true,
    persona:
      "Runs the QC lab day-to-day. Enthusiastic about automation in principle, " +
      "under pressure on turnaround times. Tends to talk in terms of throughput and staff workload. " +
      "Does NOT control capital budget and is a little vague when pushed on money and approvals. " +
      "Warms up when the AM shows genuine interest in the lab's actual workflow rather than pitching a product.",
  },
  {
    id: "s1-raj",
    name: "Raj Patel",
    role: "Senior Analyst",
    disposition: "champion",
    known: true,
    persona:
      "The hands-on scientist who runs the ELISA workflow. Keen, detailed, loves the idea of automation. " +
      "Will happily go deep on the assay, sample types and manual pain points. " +
      "Privately he has accepted a role at another company and is leaving in about four months — " +
      "he will only mention this if asked directly about team stability, continuity, or who will own the system.",
  },
  {
    id: "s1-quinn",
    name: "Fiona Quinn",
    role: "QA / Quality Director",
    disposition: "skeptic",
    known: false,
    persona:
      "The real decision-maker and budget holder — but not yet in the conversation. " +
      "Cares about GMP validation, audit-readiness and risk, not throughput for its own sake. " +
      "Skeptical of automation after a previous failed project. Must be discovered and engaged; " +
      "quoting or committing without her involvement is a serious commercial error.",
  },
];

const S1_FACTS: Fact[] = [
  {
    id: "s1-f-workflow",
    area: "workflow",
    importance: 2,
    unlockHint: "Asks the customer to walk through the current ELISA process, samples, volumes or manual steps.",
    content:
      "Currently it's a fully manual ELISA for release testing — plate prep, sample dilutions, wash steps, " +
      "reagent additions, then read on a plate reader. Two analysts, most of a day per run.",
    effects: { technical_confidence: 8, customer_need_strength: 4 },
    revealed: false,
  },
  {
    id: "s1-f-peak",
    area: "workflow",
    importance: 2,
    unlockHint: "Asks specifically about peak throughput, batch sizes, variability or seasonality of demand.",
    content:
      "Volume is spiky — normally ~6 plates a day, but during campaign release it jumps to 20+ for a fortnight. " +
      "That peak is where the team drowns and turnaround slips.",
    effects: { technical_confidence: 6, urgency: 8 },
    revealed: false,
  },
  {
    id: "s1-f-audit",
    area: "regulatory",
    importance: 3,
    unlockHint: "Asks why now / what's driving the timing, or about GMP, audits, validation or compliance deadlines.",
    content:
      "There's a regulatory audit expected in roughly seven months. Manual transcription errors have been flagged " +
      "before — reducing them is quietly the real driver behind the automation push.",
    effects: { urgency: 15, customer_need_strength: 10 },
    revealed: false,
  },
  {
    id: "s1-f-validation",
    area: "regulatory",
    importance: 3,
    unlockHint: "Asks about validation, IQ/OQ/PQ, change control, documentation or GMP requirements of any solution.",
    content:
      "Anything in this lab is GMP and must be fully validated with change control — that's non-negotiable and " +
      "adds significant time and cost that isn't obvious from the instrument price alone.",
    effects: { technical_confidence: 6, budget_confidence: -4 },
    revealed: false,
  },
  {
    id: "s1-f-budget",
    area: "commercial",
    importance: 3,
    unlockHint: "Asks about budget, funding, capital vs operating, or how a purchase like this would be paid for.",
    content:
      "Lena admits she doesn't hold the budget. There's talk of capital being available this financial year, but it " +
      "hasn't been formally approved and the number in people's heads (~$250k) may be optimistic once validation is included.",
    effects: { budget_confidence: 18, decision_process_clarity: 8 },
    revealed: false,
  },
  {
    id: "s1-f-decision",
    area: "stakeholders",
    importance: 3,
    unlockHint: "Asks who decides, who signs off, the approval process, or who else needs to be involved.",
    content:
      "Capital sign-off runs through Fiona Quinn, the QA/Quality Director, and ultimately the site leadership team. " +
      "Lena can recommend but cannot approve. Fiona hasn't been part of any discussion yet.",
    effects: { decision_process_clarity: 20, sponsor_strength: -5 },
    revealed: false,
  },
  {
    id: "s1-f-priorfail",
    area: "stakeholders",
    importance: 2,
    unlockHint: "Asks about previous automation attempts, past experience, or why the lab is still manual.",
    content:
      "They tried to automate a different assay three years ago with another vendor. It over-promised, never " +
      "validated cleanly, and was quietly shelved. Fiona in particular is wary because of it.",
    effects: { customer_trust: -3, competitive_pressure: 5 },
    revealed: false,
  },
  {
    id: "s1-f-lims",
    area: "digital",
    importance: 2,
    unlockHint: "Asks about LIMS, data capture, sample tracking, IT ownership or how results flow.",
    content:
      "Results are hand-keyed into an ageing LIMS. IT is stretched and any integration work would compete with other " +
      "projects — a realistic bottleneck no one has scoped.",
    effects: { technical_confidence: 4, budget_confidence: -3 },
    revealed: false,
  },
  {
    id: "s1-f-space",
    area: "operational",
    importance: 1,
    unlockHint: "Asks about physical lab space, bench footprint, or where a system would actually go.",
    content:
      "Bench space is tight. A full walk-away system would mean reorganising the lab or freeing a fume-hood bay — " +
      "not impossible, but not yet thought through.",
    effects: { technical_confidence: 3 },
    revealed: false,
  },
  {
    id: "s1-f-scientist",
    area: "stakeholders",
    importance: 2,
    unlockHint: "Asks about team stability, staffing, who will own/run the system, or continuity of key people.",
    content:
      "Raj — the analyst championing this and the person who understands the assay best — has actually accepted a " +
      "job elsewhere and leaves in about four months. No one has planned for who inherits the workflow.",
    effects: { sponsor_strength: -8, technical_confidence: -4 },
    revealed: false,
  },
  {
    id: "s1-f-competitor",
    area: "competition",
    importance: 2,
    unlockHint: "Asks whether they're evaluating other vendors, have a preferred supplier, or looked at alternatives.",
    content:
      "The incumbent plate-reader vendor has floated its own liquid-handling add-on and has an existing relationship " +
      "with procurement. Nothing formal yet, but they're in the building.",
    effects: { competitive_pressure: 12 },
    revealed: false,
  },
];

function buildScenario1(): Opportunity {
  return {
    id: "OPP-S1",
    accountName: "Corveline Biologics",
    accountType: "Biopharmaceutical manufacturer — GMP QC",
    location: "Melbourne, VIC",
    title: "Automate release-testing ELISA workflow",
    stage: "initial_engagement",
    estimatedValue: 250000,
    scores: baseScores(),
    resources: emptyResources(),
    daysSinceCustomerContact: 0,
    daysInStage: 0,
    stakeholders: S1_STAKEHOLDERS.map((s) => ({ ...s })),
    facts: S1_FACTS.map((f) => ({ ...f })),
    openingSituation:
      "A first exploratory call, arranged after an inbound enquiry. On the line are Dr Lena Marsh (QC Lab " +
      "Manager) and Raj Patel (Senior Analyst).\n\nLena opens: \"Thanks for making time. Look, we want to " +
      "automate this assay — the manual ELISA is eating our team alive and we keep hearing automation is the " +
      "answer. Can you help us with something?\"",
    flags: [],
  };
}

// ---------------------------------------------------------------------------
// Scenario 2 — Customer Requests a Specific Instrument (spec §26.2)
// The customer already believes they know what they need.
// ---------------------------------------------------------------------------

const S2_STAKEHOLDERS: Stakeholder[] = [
  {
    id: "s2-david",
    name: "David Okoro",
    role: "Operations Manager, Core Lab",
    disposition: "neutral",
    known: true,
    persona:
      "Runs a high-volume pathology core lab. Pragmatic, time-poor, results-driven. He has decided he wants a " +
      "specific liquid handler — the 'BenchMate 480' — because a sister site has one and he's heard it's good. " +
      "He will push to just order it. He respects an AM who understands throughput realities, and pushes back " +
      "if he feels he's being upsold, but is genuinely open to a better answer if it's framed around his real problem.",
  },
  {
    id: "s2-hana",
    name: "Dr Hana Ito",
    role: "Senior Scientist",
    disposition: "champion",
    known: true,
    persona:
      "Technical lead who will actually run the platform. Quietly skeptical that the BenchMate 480 can handle their " +
      "peak load and sample mix, but hasn't wanted to contradict David. Opens up to an AM who asks about sample " +
      "types, deck layout and real throughput. A strong potential champion for the right solution.",
  },
  {
    id: "s2-proc",
    name: "Meredith Shaw",
    role: "Procurement Lead",
    disposition: "neutral",
    known: false,
    persona:
      "Controls how anything is actually bought. Works to a preferred-supplier framework and standard terms. " +
      "Not yet involved. Cares about total cost, terms and consolidation — not the instrument's specs. Must be " +
      "discovered; her framework materially shapes what's competitive.",
  },
];

const S2_FACTS: Fact[] = [
  {
    id: "s2-f-driver",
    area: "workflow",
    importance: 3,
    unlockHint: "Asks what problem they're actually trying to solve, or why automation now — beyond 'we want the BenchMate'.",
    content:
      "The real driver isn't the instrument at all — they've lost two experienced staff and can't recruit. They need " +
      "to protect turnaround with fewer hands. 'The BenchMate' is just the solution David has latched onto.",
    effects: { customer_need_strength: 12, urgency: 8 },
    revealed: false,
  },
  {
    id: "s2-f-throughput",
    area: "automation",
    importance: 3,
    unlockHint: "Asks about required throughput, peak load, or whether the chosen instrument can actually meet demand.",
    content:
      "At peak they run ~450 samples/day. Hana quietly notes the BenchMate 480's realistic walk-away throughput on " +
      "their protocol tops out well below that — it would become a new bottleneck, not a fix.",
    effects: { technical_confidence: 10, competitive_pressure: -4 },
    revealed: false,
  },
  {
    id: "s2-f-samples",
    area: "automation",
    importance: 2,
    unlockHint: "Asks about sample types, tube/plate formats, or deck/labware compatibility.",
    content:
      "Their sample mix includes primary tubes of several formats. The BenchMate 480's standard deck can't cope with " +
      "all of them without manual pre-sorting — undermining the whole point.",
    effects: { technical_confidence: 8 },
    revealed: false,
  },
  {
    id: "s2-f-sister",
    area: "competition",
    importance: 2,
    unlockHint: "Asks about the sister site's experience, or why they believe the BenchMate is the right choice.",
    content:
      "The sister site's BenchMate install is actually semi-shelved — it didn't scale and staff route round it. David " +
      "doesn't know this; he only heard 'they got one'. A dangerous reference if left unchecked.",
    effects: { competitive_pressure: -6, customer_need_strength: 4 },
    revealed: false,
  },
  {
    id: "s2-f-budget",
    area: "commercial",
    importance: 3,
    unlockHint: "Asks about budget, funding or what's approved — rather than assuming price sensitivity.",
    content:
      "Budget is actually approved and healthy — leadership backed automation after the staffing crisis. There's more " +
      "room than the customer lets on. Discounting reflexively here would leave money and goodwill on the table.",
    effects: { budget_confidence: 25 },
    revealed: false,
  },
  {
    id: "s2-f-procure",
    area: "stakeholders",
    importance: 3,
    unlockHint: "Asks how the purchase would be made, who signs off, or about procurement / preferred suppliers.",
    content:
      "All capital goes through Meredith Shaw in procurement, under a preferred-supplier framework with standard terms. " +
      "She hasn't been engaged. Ignoring her risks a late-stage procurement wall.",
    effects: { decision_process_clarity: 22 },
    revealed: false,
  },
  {
    id: "s2-f-service",
    area: "operational",
    importance: 2,
    unlockHint: "Asks about uptime needs, support expectations, maintenance or what happens when it breaks.",
    content:
      "As a core lab they can't tolerate downtime — they'd need strong service cover / SLA, which is both a real " +
      "requirement and a genuine value/expansion opportunity beyond the instrument.",
    effects: { customer_need_strength: 5 },
    revealed: false,
  },
  {
    id: "s2-f-lims",
    area: "digital",
    importance: 1,
    unlockHint: "Asks about LIS/LIMS, connectivity, or how results are reported.",
    content:
      "Their LIS is modern and already has a supported interface — informatics is, unusually, not a blocker here.",
    effects: { technical_confidence: 5 },
    revealed: false,
  },
  {
    id: "s2-f-champion",
    area: "stakeholders",
    importance: 2,
    unlockHint: "Asks who will run the platform day-to-day, or engages the scientist rather than only the manager.",
    content:
      "Hana would own the platform and is willing to champion a properly-scoped solution internally — if the AM earns " +
      "her confidence by taking the throughput and sample realities seriously.",
    effects: { sponsor_strength: 12 },
    revealed: false,
  },
];

function buildScenario2(): Opportunity {
  return {
    id: "OPP-S2",
    accountName: "Meridian Pathology Network",
    accountType: "Pathology network — core laboratory",
    location: "Sydney, NSW",
    title: "Liquid-handling automation for core lab",
    stage: "initial_engagement",
    estimatedValue: 220000,
    scores: { ...baseScores(), customer_need_strength: 60, urgency: 55 },
    resources: emptyResources(),
    daysSinceCustomerContact: 0,
    daysInStage: 0,
    stakeholders: S2_STAKEHOLDERS.map((s) => ({ ...s })),
    facts: S2_FACTS.map((f) => ({ ...f })),
    openingSituation:
      "A follow-up call after David Okoro (Operations Manager) reached out. Dr Hana Ito (Senior Scientist) is " +
      "also on the call but quiet.\n\nDavid gets straight to it: \"I'll keep this simple. We want to buy a " +
      "BenchMate 480 — the Northgate site has one and it sounds like exactly what we need. Can you get me a " +
      "price and a lead time? I'd like to move quickly.\"",
    flags: [],
  };
}

// ---------------------------------------------------------------------------
// Scenario 3 — Discovery Visit: Find the Whitespace (opportunity origination)
// The customer is NOT asking for anything. You must inspect the lab, identify
// automatable gaps, and judge which is a *commercially* credible entry point.
// ---------------------------------------------------------------------------

const S3_STAKEHOLDERS: Stakeholder[] = [
  {
    id: "s3-mara",
    name: "Dr Mara Nguyen",
    role: "Genomics Laboratory Manager",
    disposition: "neutral",
    known: true,
    persona:
      "Gracious host showing the AM around after meeting them at a symposium. Proud of the lab and the science, " +
      "happy to talk about what the team does — but frames workflow pain as 'just how it is', not a problem she's " +
      "shopping to solve. Explicitly NOT in buying mode and will say so. Warms to genuine curiosity about the " +
      "workflow rather than a pitch. Can describe the bottlenecks when asked, but does not hold budget and won't " +
      "volunteer that anything is fundable.",
  },
  {
    id: "s3-tom",
    name: "Tom Fischer",
    role: "Senior Scientist",
    disposition: "skeptic",
    known: true,
    persona:
      "On the walkthrough. Owns the nightly manual normalisation/QC step and is quietly proud and protective of it — " +
      "distrusts automation of HIS process and will bristle if the AM targets it. BUT he is genuinely sick of failed " +
      "manual library preps, and would become a real champion for prep automation if engaged on that pain rather than " +
      "on replacing his nightly ritual. Blunt, practical, allergic to being sold to.",
  },
  {
    id: "s3-priya",
    name: "Dr Priya Anand",
    role: "Laboratory Director",
    disposition: "unknown",
    known: false,
    persona:
      "The real economic buyer — not on the walkthrough. Entirely focused on delivering a newly-won population-cohort " +
      "sequencing contract on time; will fund only what protects that. Must be discovered and engaged; proposing spend " +
      "without her is a dead end.",
  },
];

const S3_FACTS: Fact[] = [
  {
    id: "s3-f-prep",
    area: "workflow",
    importance: 3,
    unlockHint: "Asks to be walked through the actual bench workflow, or about the manual/repetitive/error-prone steps — especially library or sample prep.",
    content:
      "Watching the bench: NGS library prep is entirely manual — multi-step pipetting, hours of hands-on time per batch, " +
      "and they re-run when a prep slips. It's clearly the rate-limiting, error-prone step.",
    effects: { technical_confidence: 8, customer_need_strength: 8 },
    learningTrigger: "whitespace_analysis",
    revealed: false,
  },
  {
    id: "s3-f-driver",
    area: "commercial",
    importance: 3,
    unlockHint: "Asks what's changing for the lab, what's driving volume, or what happens if the bottleneck isn't fixed (cost of doing nothing).",
    content:
      "They've just won a large population-cohort sequencing contract. Library-prep throughput is exactly what threatens " +
      "on-time delivery — and missing milestones carries financial penalties. That business consequence is what makes " +
      "prep automation matter.",
    effects: { urgency: 18, customer_need_strength: 12, budget_confidence: 6 },
    learningTrigger: "whitespace_analysis",
    revealed: false,
  },
  {
    id: "s3-f-budget",
    area: "commercial",
    importance: 3,
    unlockHint: "Asks how something like this would be funded, whether there's budget, or how capital gets approved here.",
    content:
      "There's no loose 'automation budget'. Capital is being freed specifically to protect the cohort contract and a " +
      "clinical-accreditation push — anything you propose has to attach to that driver, or it simply won't be funded.",
    effects: { budget_confidence: 18, decision_process_clarity: 10 },
    revealed: false,
  },
  {
    id: "s3-f-buyer",
    area: "stakeholders",
    importance: 3,
    unlockHint: "Asks who actually owns the budget, who decides, or who's accountable for the cohort contract.",
    content:
      "Spend decisions sit with Dr Priya Anand, the Laboratory Director — and her whole focus right now is delivering " +
      "that cohort contract on time. Mara can advocate but not approve, and Priya isn't on today's walkthrough.",
    effects: { decision_process_clarity: 20, sponsor_strength: -3 },
    revealed: false,
  },
  {
    id: "s3-f-champion",
    area: "stakeholders",
    importance: 2,
    unlockHint: "Asks who feels the prep pain most, who would back a change, or engages the scientists on their frustrations.",
    content:
      "The senior scientists are sick of re-running failed preps. Handled right, one of them would happily make the " +
      "internal case for prep automation — they just haven't had anyone frame it commercially.",
    effects: { sponsor_strength: 12 },
    revealed: false,
  },
  {
    id: "s3-f-nightqc",
    area: "automation",
    importance: 2,
    unlockHint: "Asks about the nightly/after-hours manual steps, or notices the hand-done normalisation/QC step.",
    content:
      "Tom stays back most nights hand-normalising concentrations. It COULD be automated — but it's low-throughput, he's " +
      "proud of it and distrusts automation, and there's no budget lever behind it. Pushing to automate it would cost " +
      "you Tom without moving anything that matters.",
    effects: { technical_confidence: 2 },
    revealed: false,
  },
  {
    id: "s3-f-accession",
    area: "operational",
    importance: 1,
    unlockHint: "Asks about sample intake, accessioning, or logging at reception.",
    content:
      "Reception logs samples by hand. You could automate it — but it's minutes a day and nobody's bothered by it. " +
      "Automating it would solve nothing the lab actually cares about.",
    effects: {},
    revealed: false,
  },
  {
    id: "s3-f-lims",
    area: "digital",
    importance: 1,
    unlockHint: "Asks about LIMS, sample tracking, data systems or IT constraints.",
    content:
      "Their LIMS is current and well-run; sample tracking and data flow wouldn't be the obstacle here.",
    effects: { technical_confidence: 5 },
    revealed: false,
  },
  {
    id: "s3-f-reference",
    area: "competition",
    importance: 1,
    unlockHint: "Asks whether they've looked at automation before, know others doing it, or about references.",
    content:
      "A sister genomics facility interstate automated library prep last year and it went well — Mara's aware of it, " +
      "which quietly lowers the 'is this even feasible' barrier.",
    effects: { customer_trust: 4, competitive_pressure: -3 },
    revealed: false,
  },
  {
    id: "s3-f-expand",
    area: "operational",
    importance: 2,
    unlockHint: "Asks what else is coming, about other sites, future workflows, or where this could grow.",
    content:
      "If prep automation works here, there's a second site standing up next year and a methylation workflow they'd want " +
      "to automate next — a genuine land-and-expand path.",
    effects: { customer_need_strength: 4 },
    revealed: false,
  },
];

function buildScenario3(): Opportunity {
  return {
    id: "OPP-S3",
    accountName: "Helix Genomics",
    accountType: "Genomics laboratory",
    location: "Melbourne, VIC",
    title: "Whitespace: identify an automation entry point",
    stage: "initial_engagement",
    estimatedValue: 300000,
    scores: { ...baseScores(), customer_need_strength: 35, urgency: 20, sponsor_strength: 35, customer_trust: 55 },
    resources: emptyResources(),
    daysSinceCustomerContact: 0,
    daysInStage: 0,
    stakeholders: S3_STAKEHOLDERS.map((s) => ({ ...s })),
    facts: S3_FACTS.map((f) => ({ ...f })),
    openingSituation:
      "An exploratory site visit, set up after you met Dr Mara Nguyen at a genomics symposium. There is no live " +
      "enquiry — she simply offered to show you around. On the walk are Dr Mara Nguyen (Genomics Lab Manager) and " +
      "Tom Fischer (Senior Scientist).\n\nMara, cheerfully, as you pass the benches: \"Honestly, we're not shopping " +
      "for anything — but you said you work in lab automation, so I thought you'd find our setup interesting. Have a " +
      "look around. What do you make of it?\"",
    flags: [],
  };
}

// ---------------------------------------------------------------------------
// Scenario 4 — Add a NovaSeq to an installed platform (EASIER: expansion /
// integrating a third-party instrument onto an existing TFS automation platform)
// ---------------------------------------------------------------------------

const S4_STAKEHOLDERS: Stakeholder[] = [
  {
    id: "s4-owen",
    name: "Dr Owen Blake",
    role: "Automation Lead",
    disposition: "champion",
    known: true,
    persona:
      "Owns the customer's installed automated sample-prep platform and has a three-year relationship with the AM. " +
      "Pragmatic, trusts the AM, keen to expand — but wants a straight answer on whether the platform can take a " +
      "third-party instrument. Not interested in being over-sold; values honesty about integration scope.",
  },
  {
    id: "s4-sana",
    name: "Dr Sana Rahim",
    role: "Genomics Lead",
    disposition: "neutral",
    known: true,
    persona:
      "Driving the NovaSeq purchase for a new sequencing service line. Wants the automated prep line to feed the " +
      "sequencer rather than hand-carrying plates. Focused on standing the service up on time; less interested in " +
      "the automation plumbing than in not being the bottleneck.",
  },
  {
    id: "s4-marcus",
    name: "Marcus Feld",
    role: "IT / Informatics Lead",
    disposition: "skeptic",
    known: true,
    persona:
      "Responsible for data and IT. Quietly worried about the NovaSeq's very large data output and whether the current " +
      "pipeline/LIMS can cope. Will raise data-volume, storage and integration concerns if asked — a real informatics " +
      "scope item that the others are glossing over.",
  },
];

const S4_FACTS: Fact[] = [
  {
    id: "s4-f-installedbase",
    area: "commercial",
    importance: 2,
    unlockHint: "Acknowledges/asks about the existing platform, the relationship, or treats this as growing an installed account.",
    content:
      "This is an existing, happy platform customer of three years — the installed base and the trust are the real wedge. " +
      "Expansions here move far faster than a new-logo sale, provided the integration scope is honest.",
    effects: { customer_need_strength: 5, customer_trust: 4 },
    learningTrigger: "account_expansion",
    revealed: false,
  },
  {
    id: "s4-f-driver",
    area: "commercial",
    importance: 3,
    unlockHint: "Asks why the NovaSeq now, what it's for, or what happens if it isn't fed by the automated line.",
    content:
      "They're launching a new sequencing service line and have bought the NovaSeq direct from the vendor. If it isn't fed " +
      "by the existing automated prep line, they're back to manual hand-off — which negates the platform and threatens " +
      "the service launch timeline.",
    effects: { urgency: 12, customer_need_strength: 8 },
    revealed: false,
  },
  {
    id: "s4-f-integration",
    area: "automation",
    importance: 3,
    unlockHint: "Asks how the third-party instrument would actually connect to the platform, about the scheduler/driver work, or feasibility of integrating it.",
    content:
      "The installed Momentum-scheduled platform is a few years old. Taking a third-party NovaSeq means an integration " +
      "assessment — interface/driver work, a likely scheduler/software upgrade, and a clearly-defined liability boundary " +
      "with the instrument's own vendor. (Exactly what to scope with Applications/Product, not to solve on the spot.)",
    effects: { technical_confidence: 6 },
    revealed: false,
  },
  {
    id: "s4-f-data",
    area: "digital",
    importance: 3,
    unlockHint: "Asks about data volumes, storage, LIMS/pipeline impact, or how sequencer output would be handled.",
    content:
      "The NovaSeq produces very large data volumes; the current data pipeline and LIMS won't cope without work. That's a " +
      "real informatics scope item — and a genuine automation-by-data opportunity in its own right, not just a hardware job.",
    effects: { technical_confidence: 4, budget_confidence: -3 },
    learningTrigger: "automation_by_data",
    revealed: false,
  },
  {
    id: "s4-f-buyer",
    area: "stakeholders",
    importance: 2,
    unlockHint: "Asks who signs off the integration spend or who owns the new service line.",
    content:
      "Integration spend is signed off by Dr Elaine Cho, the R&D Director, whose focus is launching the sequencing " +
      "service on schedule. Tie the proposal to that outcome and it moves; leave her out and it stalls.",
    effects: { decision_process_clarity: 16 },
    revealed: false,
  },
  {
    id: "s4-f-liability",
    area: "operational",
    importance: 2,
    unlockHint: "Asks about warranty, uptime risk, or who owns the risk when a third-party instrument is bolted onto the platform.",
    content:
      "Bolting a third-party instrument onto the platform raises warranty and liability questions — if integration affects " +
      "platform uptime or the vendor's own warranty, who owns it? A Service/Contracts conversation to have early, not to " +
      "hand-wave.",
    effects: { customer_trust: 2 },
    revealed: false,
  },
  {
    id: "s4-f-sla",
    area: "operational",
    importance: 2,
    unlockHint: "Asks about support cover, or whether the existing service agreement should extend to the expanded system.",
    content:
      "They'll want the platform SLA extended to cover the expanded system — a natural, healthy expansion of recurring " +
      "service revenue alongside the integration project.",
    effects: { customer_need_strength: 3 },
    revealed: false,
  },
  {
    id: "s4-f-rightsizing",
    area: "automation",
    importance: 1,
    unlockHint: "Asks what actually needs re-validating, or probes whether the whole platform must be revisited.",
    content:
      "Only the integration point needs re-validation — not the entire installed platform. Over-scoping this into a full " +
      "platform re-validation would stall the project and the service launch.",
    effects: { technical_confidence: 3 },
    revealed: false,
  },
  {
    id: "s4-f-secondsite",
    area: "operational",
    importance: 1,
    unlockHint: "Asks what else is coming, about other sites, or where this could grow.",
    content:
      "A sister site is watching this closely — if the integration goes well, they'd replicate it, so a clean delivery " +
      "here seeds the next expansion.",
    effects: { customer_need_strength: 3 },
    revealed: false,
  },
];

function buildScenario4(): Opportunity {
  return {
    id: "OPP-S4",
    accountName: "Kinsley Bioscience",
    accountType: "Existing automation customer — biopharma R&D",
    location: "Sydney, NSW",
    title: "Integrate a third-party NovaSeq onto the installed platform",
    stage: "qualification",
    estimatedValue: 420000,
    scores: {
      ...baseScores(),
      customer_need_strength: 60,
      budget_confidence: 45,
      customer_trust: 68,
      decision_process_clarity: 30,
      urgency: 45,
      technical_confidence: 30,
    },
    resources: emptyResources(),
    daysSinceCustomerContact: 0,
    daysInStage: 0,
    stakeholders: S4_STAKEHOLDERS.map((s) => ({ ...s })),
    facts: S4_FACTS.map((f) => ({ ...f })),
    openingSituation:
      "A call with an existing customer whose automated sample-prep platform you've supported for three years. On the " +
      "line are Dr Owen Blake (Automation Lead) and Dr Sana Rahim (Genomics Lead).\n\nOwen: \"You've kept our prep line " +
      "running beautifully for three years — so you're the first call. We're standing up a sequencing service and we've " +
      "bought a NovaSeq X direct from the vendor. We want it fed off the automated line, not hand-carried. Straight " +
      "question: can your platform take it?\"",
    flags: [],
  };
}

// ---------------------------------------------------------------------------
// Scenario 5 — After asking around, you find a manual ELISA potency assay
// (HARDER: origination → integrated solution; low throughput but the value is
// in error reduction, data integrity and the informatics/QC layer)
// ---------------------------------------------------------------------------

const S5_STAKEHOLDERS: Stakeholder[] = [
  {
    id: "s5-ivy",
    name: "Dr Ivy Sørensen",
    role: "Assay Scientist",
    disposition: "champion",
    known: true,
    persona:
      "Runs the manual ELISA potency assay and feels every bit of the pain — failed plates, long days babysitting runs, " +
      "and hours dragging data through Excel. Would become a strong champion if the AM engages her on quality and getting " +
      "her skilled time back, rather than pitching kit. Candid, a little worn down.",
  },
  {
    id: "s5-raoul",
    name: "Raoul Mendez",
    role: "QC / QA Manager",
    disposition: "neutral",
    known: true,
    persona:
      "Cares about data integrity, assay variability and validation/compliance — this assay feeds clinical release. Sees " +
      "the value in reducing manual error and audit risk, not in raw throughput. Will stress that anything must be " +
      "validated with change control.",
  },
  {
    id: "s5-priyanka",
    name: "Dr Priyanka Rao",
    role: "Head of Development",
    disposition: "unknown",
    known: false,
    persona:
      "The economic buyer — not in the room. Focused on de-risking the lead clinical candidate and keeping the program on " +
      "schedule; funds what protects the program, not lab convenience. Must be discovered and engaged; the value case has " +
      "to be framed as program risk and quality.",
  },
];

const S5_FACTS: Fact[] = [
  {
    id: "s5-f-assay",
    area: "workflow",
    importance: 3,
    unlockHint: "Asks Ivy to walk through the actual potency assay, or probes the manual steps after hearing her complain.",
    content:
      "The potency ELISA is entirely manual — coating, blocking, serial dilutions, washes, reagent additions, incubations, " +
      "then read. It's only ~100 samples/day, so on volume alone it looks like a poor automation candidate.",
    effects: { customer_need_strength: 6, technical_confidence: 6 },
    learningTrigger: "whitespace_analysis",
    revealed: false,
  },
  {
    id: "s5-f-error",
    area: "workflow",
    importance: 3,
    unlockHint: "Asks about failed runs, error rate, assay variability/CV, or re-runs — the quality of the result, not the volume.",
    content:
      "Here's the real story: it's highly error-prone and variable. Manual pipetting over long runs means failed plates, " +
      "constant re-runs, and assay variability (CV) that QA keeps flagging. The problem was never throughput — it's " +
      "quality and reliability.",
    effects: { customer_need_strength: 12, urgency: 10 },
    learningTrigger: "value_beyond_throughput",
    revealed: false,
  },
  {
    id: "s5-f-longrun",
    area: "operational",
    importance: 2,
    unlockHint: "Asks how long runs take, about scientists babysitting them, or the impact on skilled staff time.",
    content:
      "Runs are long — hours, spanning shifts — and skilled scientists babysit them, losing days they should spend on " +
      "development. Walk-away automation would hand that time back, which is a big part of the value.",
    effects: { customer_need_strength: 6 },
    learningTrigger: "value_beyond_throughput",
    revealed: false,
  },
  {
    id: "s5-f-data",
    area: "digital",
    importance: 3,
    unlockHint: "Asks how results/data are handled, about curve-fitting, QC of the data, ELN/Excel/informatics, or transcription.",
    content:
      "The data is heavy — curve fitting, QC checks, results stitched by hand across an ELN, Excel and a bit of informatics. " +
      "Manual transcription is an integrity and audit risk. A proper analysis-software + QC-pipeline layer is a whole " +
      "opportunity in its own right, not an add-on.",
    effects: { technical_confidence: 5, customer_need_strength: 4 },
    learningTrigger: "automation_by_data",
    revealed: false,
  },
  {
    id: "s5-f-driver",
    area: "commercial",
    importance: 3,
    unlockHint: "Asks why this matters to the business, what the assay gates, or what happens to the program if it keeps failing.",
    content:
      "The potency assay gates release of their lead clinical candidate. Variability and failed runs delay batches and the " +
      "program itself — and that program pressure is the fundable driver, far more than lab efficiency.",
    effects: { urgency: 14, customer_need_strength: 10, budget_confidence: 8 },
    revealed: false,
  },
  {
    id: "s5-f-buyer",
    area: "stakeholders",
    importance: 3,
    unlockHint: "Asks who would fund this, who owns the program, or who signs off spend of this size.",
    content:
      "Funding sits with Dr Priyanka Rao, Head of Development, whose focus is de-risking the clinical program. Frame the " +
      "value as program risk and data quality — not labour saving on 100 samples — or it won't land with her.",
    effects: { decision_process_clarity: 18, budget_confidence: 4 },
    revealed: false,
  },
  {
    id: "s5-f-solution",
    area: "automation",
    importance: 2,
    unlockHint: "Asks what a solution might look like, or moves toward shaping an automated workflow / involving Applications.",
    content:
      "A fit-for-purpose automated cell would be a scheduler (Momentum) orchestrating a liquid handler (Hamilton or Tecan), " +
      "plate washer, absorbance reader, plate handler (Spinnaker) and on-platform storage, plus consumables/reagents and " +
      "an SLA. Whether the assay transfers cleanly to automation is an Applications question to validate — a next step, " +
      "not something to promise today.",
    effects: { technical_confidence: 6 },
    revealed: false,
  },
  {
    id: "s5-f-rightsizing",
    area: "automation",
    importance: 2,
    unlockHint: "Asks what scale is actually needed, or probes whether a full lights-out line is warranted at this volume.",
    content:
      "At ~100 samples/day, a full lights-out mega-line would be badly over-scoped. The win is a right-sized walk-away cell " +
      "plus the data/QC layer. Over-engineering would blow the business case on volume the numbers can't carry.",
    effects: { technical_confidence: 3 },
    revealed: false,
  },
  {
    id: "s5-f-validation",
    area: "regulatory",
    importance: 2,
    unlockHint: "Asks about validation, GMP/clinical release requirements, change control, or auditability of the solution and its software.",
    content:
      "This QC feeds clinical release, so the solution — and its analysis software and QC pipeline — must be validated with " +
      "change control. That's real scope and cost, and a reason to bring Applications and Service in early rather than " +
      "quoting around it.",
    effects: { technical_confidence: 4, budget_confidence: -4 },
    revealed: false,
  },
  {
    id: "s5-f-champion",
    area: "stakeholders",
    importance: 2,
    unlockHint: "Asks who feels the pain most or engages Ivy/QA on their frustrations rather than only the solution.",
    content:
      "Ivy and QA would champion this internally — if it's framed as quality, data integrity and getting scientists off " +
      "babysitting runs. Engaged well, they'll build the internal case you can't build from outside.",
    effects: { sponsor_strength: 12 },
    revealed: false,
  },
];

function buildScenario5(): Opportunity {
  return {
    id: "OPP-S5",
    accountName: "Calder Vaccines",
    accountType: "Vaccine / biologics developer — potency QC",
    location: "Melbourne, VIC",
    title: "Manual ELISA potency assay — shape an integrated solution",
    stage: "initial_engagement",
    estimatedValue: 650000,
    scores: {
      ...baseScores(),
      customer_need_strength: 40,
      urgency: 30,
      sponsor_strength: 35,
      customer_trust: 52,
      technical_confidence: 20,
      budget_confidence: 15,
    },
    resources: emptyResources(),
    daysSinceCustomerContact: 0,
    daysInStage: 0,
    stakeholders: S5_STAKEHOLDERS.map((s) => ({ ...s })),
    facts: S5_FACTS.map((f) => ({ ...f })),
    openingSituation:
      "You're on-site at Calder Vaccines following up a loose referral, and while you're chatting through the QC bench, " +
      "Dr Ivy Sørensen (Assay Scientist) sighs about her week. Raoul Mendez (QC/QA Manager) is nearby.\n\nIvy: " +
      "\"Honestly? It's the potency ELISA that's killing us. It's not even high volume — maybe a hundred samples a day — " +
      "but it's all by hand, it takes forever, and we're re-running failed plates constantly. Then I spend half my life " +
      "dragging the data through Excel. Anyway — you probably don't want to hear me complain.\"",
    flags: [],
  };
}

export const SCENARIOS: Scenario[] = [
  {
    id: "vague-automation",
    name: "\"We want to automate this assay\"",
    family: "1 — Vague Automation Request",
    teaches: ["Discovery", "Qualification", "Avoiding premature solution selection"],
    build: buildScenario1,
  },
  {
    id: "specific-instrument",
    name: "\"Just get me a price for the BenchMate\"",
    family: "2 — Customer Requests a Specific Instrument",
    teaches: ["Customer listening", "Solution vs product-taking", "Challenging assumptions respectfully"],
    build: buildScenario2,
  },
  {
    id: "whitespace-discovery",
    name: "\"We're not shopping — but have a look around\"",
    family: "Opportunity Origination — Whitespace / Gap Analysis",
    teaches: ["Opportunity origination", "Whitespace / gap analysis", "Automatable vs commercially worthwhile"],
    build: buildScenario3,
  },
  {
    id: "novaseq-expansion",
    name: "\"Can your platform take our new NovaSeq?\"",
    family: "Expansion — Integrate a Third-Party Instrument",
    teaches: ["Account expansion / land-and-expand", "Integration scoping", "Automation by data", "Involving the right specialists"],
    build: buildScenario4,
  },
  {
    id: "elisa-potency",
    name: "\"After asking around, you find a manual ELISA assay\"",
    family: "Origination → Integrated Solution",
    teaches: ["Value beyond throughput", "Automation by data", "Integrated solution shaping", "Right-sizing vs over-scoping"],
    build: buildScenario5,
  },
];

export function getScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

export function buildGame(scenarioId: string, seed: number): GameState {
  const scenario = getScenario(scenarioId) ?? SCENARIOS[0];
  const opportunity = scenario.build();
  return {
    scenarioId: scenario.id,
    seed,
    day: 0,
    opportunity,
    log: [
      {
        day: 0,
        kind: "system",
        text: opportunity.openingSituation,
      },
    ],
    quoteIssued: false,
    quotePremature: false,
    outcome: "open",
    learningEvents: [],
  };
}
