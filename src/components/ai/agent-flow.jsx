"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ClipboardList,
  FileCheck2,
  FileText,
  Gauge,
  Loader2,
  MessageCircleQuestion,
  ShieldAlert,
  ShieldCheck,
  Target,
  Waves,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { READINESS, labelOf } from "@/constants";
import { cn } from "@/lib/utils";

/**
 * Visual "agent pipeline" shown while a conversation is being analyzed.
 *
 * It illustrates the stages of the analysis (context, intent, requirements,
 * objections, engagement, readiness, evidence check, report). The stage timing
 * is a visualization driven by a clock: it advances on its own, holds at the
 * evidence check until the real request returns, then finishes with the real
 * result's numbers. Clicking a node shows what that stage does.
 */

/* ───────────────────────────── graph model ───────────────────────────── */

// Canvas coordinates (viewBox 1000 × 500). Times are milliseconds on the flow clock.
const HOLD = 9600; // the clock waits here until the real result arrives

const NODES = {
  context: {
    kind: "input",
    x: 100,
    y: 250,
    name: "Context Loader",
    role: "Input",
    icon: FileText,
    color: "#475569",
    active: 0,
    done: 1100,
    purpose:
      "Prepares everything the other agents need: the call transcript, call details (language, direction, notes), the lead's profile and the summary of the previous analyzed call.",
    reads: ["Call transcript", "Call details and notes", "Lead profile", "Previous call summary"],
    produces: ["A single, structured conversation context"],
    guardrails: ["Only data from this organization", "Very long transcripts are trimmed and flagged as truncated"],
  },
  hub: {
    kind: "hub",
    x: 400,
    y: 250,
    name: "LeadFlow AI Orchestrator",
    role: "Coordinator",
    icon: Waves,
    color: "#4f46e5",
    active: 1300,
    done: 8000,
    purpose:
      "Plans the analysis, hands each question to a specialist agent, then merges their findings into one structured analysis that follows a strict schema.",
    reads: ["Structured conversation context"],
    produces: ["Tasks for the specialist agents", "One merged, schema-checked analysis"],
    guardrails: ["Output must match the analysis schema", "Invalid output is repaired once, otherwise recorded as failed"],
  },
  intent: {
    kind: "agent",
    x: 255,
    y: 85,
    name: "Intent Agent",
    role: "Specialist",
    icon: Target,
    color: "#7c3aed",
    active: 2700,
    done: 4700,
    purpose: "Works out what the customer is trying to do – for example product inquiry, price comparison, purchase consideration or not interested – and how confident that reading is.",
    reads: ["Customer turns of the conversation"],
    produces: ["Customer intent", "Confidence: high, medium or low"],
    guardrails: ["Chooses from a fixed list of intents", "Says “insufficient information” instead of guessing"],
  },
  needs: {
    kind: "agent",
    x: 545,
    y: 85,
    name: "Needs Agent",
    role: "Specialist",
    icon: ClipboardList,
    color: "#0891b2",
    active: 3000,
    done: 5900,
    purpose: "Extracts concrete requirements the customer mentioned: quantity, budget, timeline, features, integrations and decision process.",
    reads: ["Full conversation"],
    produces: ["Requirements, each with category, detail and a supporting quote"],
    guardrails: ["Every requirement must quote the transcript", "Nothing is inferred that was not said"],
  },
  objection: {
    kind: "agent",
    x: 255,
    y: 415,
    name: "Objection Agent",
    role: "Specialist",
    icon: ShieldAlert,
    color: "#e11d48",
    active: 3300,
    done: 6700,
    purpose: "Finds objections – price, budget, trust, timing, competitor, authority – rates their severity and notes whether they were resolved during the call.",
    reads: ["Full conversation"],
    produces: ["Objections with type, severity, resolved-in-call and a supporting quote"],
    guardrails: ["Every objection must quote the transcript", "Severity is low / medium / high only"],
  },
  engagement: {
    kind: "agent",
    x: 545,
    y: 415,
    name: "Engagement Agent",
    role: "Specialist",
    icon: MessageCircleQuestion,
    color: "#d97706",
    active: 3600,
    done: 5300,
    purpose: "Tracks observable conversation behaviour: questions asked, commitments, requests for a demo or proposal, hesitation and topic changes.",
    reads: ["Turn-taking and wording of the conversation"],
    produces: ["Positive, neutral and negative engagement signals with quotes"],
    guardrails: ["Observable behaviour only", "Never infers emotions or psychology from voice"],
  },
  scorer: {
    kind: "agent",
    x: 735,
    y: 140,
    name: "Readiness Scorer",
    role: "Decision",
    icon: Gauge,
    color: "#059669",
    active: 8200,
    done: 9200,
    purpose: "Combines intent, requirements, objections and engagement into a lead-readiness level and a 0–100 heuristic score, explains why, and proposes the next best action.",
    reads: ["Merged findings of all specialist agents"],
    produces: ["Readiness level and score", "Reasons", "Suggested next action and timing"],
    guardrails: ["A heuristic estimate – not a conversion probability", "Never changes lead status or contacts the customer"],
  },
  verifier: {
    kind: "agent",
    x: 735,
    y: 360,
    name: "Evidence Verifier",
    role: "Quality check",
    icon: ShieldCheck,
    color: "#2563eb",
    active: 9400,
    done: HOLD + 500,
    purpose: "Checks every quote the agents used against the original transcript, marks quotes it cannot find as unverified, and flags the analysis for human review when needed.",
    reads: ["All quotes in the analysis", "Original transcript"],
    produces: ["Verified / unverified flag per quote", "Human-review flag"],
    guardrails: ["Short or uncertain conversations always need human review"],
  },
  report: {
    kind: "output",
    x: 895,
    y: 250,
    name: "Analysis Report",
    role: "Output",
    icon: FileCheck2,
    color: "#16a34a",
    active: HOLD + 500,
    done: HOLD + 1000,
    purpose: "The finished analysis: summary, intent, requirements, objections, engagement, readiness, next action and evidence – saved to the call and the lead.",
    reads: ["Verified analysis"],
    produces: ["Saved report on the call", "Updated lead insights"],
    guardrails: ["A person decides what to do next – nothing changes automatically"],
  },
};

const ORDER = ["context", "hub", "intent", "needs", "objection", "engagement", "scorer", "verifier", "report"];
const AGENT_COUNT = ORDER.length;

// out: [start, end] of the forward flow; back: [start, end] of a return flow.
const EDGES = [
  { from: "context", to: "hub", out: [900, 1500] },
  { from: "hub", to: "intent", out: [2200, 2800], back: [4700, 5300] },
  { from: "hub", to: "needs", out: [2500, 3100], back: [5900, 6500] },
  { from: "hub", to: "objection", out: [2800, 3400], back: [6700, 7300] },
  { from: "hub", to: "engagement", out: [3100, 3700], back: [5300, 5900] },
  { from: "hub", to: "scorer", out: [7800, 8400] },
  { from: "scorer", to: "verifier", out: [9000, 9600] },
  { from: "verifier", to: "report", out: [HOLD + 200, HOLD + 700] },
];

const FINISH_AT = HOLD + 1900;

function edgePath(a, b) {
  const mx = (a.x + b.x) / 2;
  if (Math.abs(a.x - b.x) < 40) {
    // Vertical edge: bow it outwards so it does not run through labels.
    return `M ${a.x} ${a.y} C ${a.x + 70} ${a.y}, ${b.x + 70} ${b.y}, ${b.x} ${b.y}`;
  }
  return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
}

function nodeState(node, clock, failed) {
  if (clock < node.active) return "idle";
  if (clock < node.done) return failed ? "error" : "active";
  return "done";
}

function edgeState(edge, clock) {
  const [o1, o2] = edge.out;
  if (clock < o1) return "idle";
  if (clock < o2) return "out";
  if (edge.back) {
    const [b1, b2] = edge.back;
    if (clock >= b1 && clock < b2) return "back";
  }
  return "done";
}

function hubStatus(clock) {
  if (clock < 2200) return "Planning";
  if (clock < 6900) return "Coordinating 4 agents";
  if (clock < 8000) return "Merging findings";
  return "Done";
}

const STATE_TEXT = { idle: "Waiting", active: "Working", done: "Done", error: "Stopped" };

/* ───────────────────────────── activity log ───────────────────────────── */

function buildLog({ words, language }) {
  return [
    { at: 0, node: "context", text: `Loading the transcript · ${words.toLocaleString("en-IN")} words${language ? ` · ${language}` : ""}` },
    { at: 600, node: "context", text: "Attaching call details, lead profile and the previous call summary" },
    { at: 1300, node: "hub", text: "Planning the analysis and splitting it into 4 specialist tasks" },
    { at: 2200, node: "hub", text: "Dispatched tasks to the Intent, Needs, Objection and Engagement agents" },
    { at: 2700, node: "intent", text: "Classifying the customer's intent" },
    { at: 3000, node: "needs", text: "Extracting requirements: quantity, budget, timeline, features" },
    { at: 3300, node: "objection", text: "Scanning for price, trust, timing and competitor objections" },
    { at: 3600, node: "engagement", text: "Tracking questions, commitments and hesitation" },
    { at: 4700, node: "intent", text: "Intent classified – findings sent to the orchestrator" },
    { at: 5300, node: "engagement", text: "Engagement signals collected" },
    { at: 5900, node: "needs", text: "Requirements extracted with supporting quotes" },
    { at: 6700, node: "objection", text: "Objections mapped with severity" },
    { at: 6900, node: "hub", text: "Merging all findings into one structured analysis" },
    { at: 8200, node: "scorer", text: "Weighing budget, timeline, objections and engagement into a readiness estimate" },
    { at: 9400, node: "verifier", text: "Checking every quote against the original transcript" },
  ];
}

function quoteStats(analysis) {
  const lists = [analysis?.requirements, analysis?.objections, analysis?.engagementIndicators, analysis?.evidence];
  const quotes = lists.flatMap((l) => (Array.isArray(l) ? l : []));
  const unverified = quotes.filter((q) => q && q.verified === false).length;
  return { total: quotes.length, unverified };
}

function finaleLog(result) {
  const analysis = result?.analysis;
  if (!analysis) return [];
  if (result.cached) {
    return [{ at: HOLD + 300, node: "report", text: "The transcript has not changed – loaded the existing report" }];
  }
  const { total, unverified } = quoteStats(analysis);
  const count = (v) => (Array.isArray(v) ? v.length : 0);
  const readiness = analysis.leadReadiness ? labelOf(READINESS, analysis.leadReadiness) : "n/a";
  return [
    {
      at: HOLD + 300,
      node: "verifier",
      text: `${total - unverified} of ${total} quotes verified${unverified ? ` · ${unverified} flagged` : ""}${analysis.requiresHumanReview ? " · human review recommended" : ""}`,
    },
    {
      at: HOLD + 1000,
      node: "report",
      text: `Report ready · readiness ${readiness}${analysis.readinessScore != null ? ` (${analysis.readinessScore})` : ""} · ${count(analysis.requirements)} requirements · ${count(analysis.objections)} objections`,
    },
  ];
}

/** Log entries visible at this point of the flow (stable keys; times are stamped when they first appear). */
function visibleEntries(baseLog, { clock, elapsed, holdStart }, result) {
  const entries = baseLog.filter((e) => e.at <= clock).map((e) => ({ ...e, key: `${e.at}-${e.node}` }));
  if (holdStart !== null) {
    const waited = elapsed - holdStart;
    if (waited > 3000) entries.push({ node: "verifier", text: "Waiting for the final structured analysis to come back…", key: "w1" });
    if (waited > 15000) entries.push({ node: "verifier", text: "Still working – long conversations take a little longer", key: "w2" });
  }
  for (const e of finaleLog(result)) if (e.at <= clock) entries.push({ ...e, key: `f-${e.at}` });
  return entries;
}

const formatClock = (ms) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${(Math.floor(ms / 100) / 10 % 60).toFixed(1).padStart(4, "0")}`;

/* ───────────────────────────── node visuals ───────────────────────────── */

function StatusDot({ state }) {
  if (state === "done")
    return (
      <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-green-500 text-white ring-2 ring-white">
        <Check className="size-3" strokeWidth={3} />
      </span>
    );
  if (state === "error")
    return (
      <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-red-500 text-white ring-2 ring-white">
        <X className="size-3" strokeWidth={3} />
      </span>
    );
  return null;
}

function AgentNode({ id, node, state, selected, onSelect, reducedMotion }) {
  const Icon = node.icon;
  const active = state === "active";
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-pressed={selected}
      aria-label={`${node.name} – ${STATE_TEXT[state]}. Show details`}
      className="group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 rounded-full outline-none"
      style={{ left: `${node.x / 10}%`, top: `${node.y / 5}%` }}
    >
      <span
        className={cn(
          "relative flex size-[76px] items-center justify-center rounded-full bg-white/70 ring-1 backdrop-blur transition-all duration-500",
          selected ? "ring-2 ring-indigo-400" : "ring-slate-200",
          "shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-indigo-500"
        )}
      >
        {active && !reducedMotion && <span className="absolute inset-0 animate-ping rounded-full opacity-30" style={{ background: node.color }} />}
        {active && (
          <span
            className={cn("absolute inset-[3px] rounded-full border-2 border-transparent", !reducedMotion && "animate-spin")}
            style={{ borderTopColor: node.color, animationDuration: "1.1s" }}
          />
        )}
        <span
          className={cn(
            "relative flex size-[56px] items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-slate-100 transition-colors duration-500",
            state === "idle" && "opacity-60"
          )}
        >
          <Icon className="size-6 transition-colors duration-500" style={{ color: state === "idle" ? "#94a3b8" : node.color }} aria-hidden="true" />
        </span>
        <StatusDot state={state} />
      </span>
      <span className="pointer-events-none flex flex-col items-center leading-tight">
        <span className={cn("text-[12.5px] font-semibold whitespace-nowrap", state === "idle" ? "text-slate-500" : "text-slate-800")}>{node.name}</span>
        <span className={cn("text-[11px]", active ? "font-medium text-indigo-600" : state === "error" ? "text-red-600" : "text-slate-400")}>
          {STATE_TEXT[state]}
        </span>
      </span>
    </button>
  );
}

function HubNode({ node, state, clock, selected, onSelect, reducedMotion }) {
  const active = state === "active";
  return (
    <button
      type="button"
      onClick={() => onSelect("hub")}
      aria-pressed={selected}
      aria-label={`${node.name} – ${active ? hubStatus(clock) : STATE_TEXT[state]}. Show details`}
      className="group absolute -translate-x-1/2 -translate-y-1/2 rounded-3xl outline-none"
      style={{ left: `${node.x / 10}%`, top: `${node.y / 5}%` }}
    >
      <span
        className={cn(
          "absolute -inset-6 -z-10 rounded-[2.5rem] bg-indigo-400/25 blur-2xl transition-opacity duration-700",
          active ? "opacity-100" : "opacity-40",
          active && !reducedMotion && "animate-pulse"
        )}
      />
      <span
        className={cn(
          "relative flex h-[132px] w-[148px] flex-col items-center justify-center gap-2 rounded-3xl bg-white ring-1 transition-transform duration-300",
          selected ? "ring-2 ring-indigo-400" : "ring-slate-200",
          "shadow-[0_18px_40px_-14px_rgba(79,70,229,0.45)] group-hover:scale-[1.03] group-focus-visible:ring-2 group-focus-visible:ring-indigo-500"
        )}
      >
        {[
          "left-2.5 top-2.5",
          "right-2.5 top-2.5",
          "left-2.5 bottom-2.5",
          "right-2.5 bottom-2.5",
        ].map((pos) => (
          <span key={pos} className={cn("absolute size-1.5 rounded-full bg-slate-200", pos)} />
        ))}
        <span className="relative flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md">
          <Waves className={cn("size-6", active && !reducedMotion && "animate-pulse")} strokeWidth={2.25} aria-hidden="true" />
        </span>
        <span className="text-center leading-tight">
          <span className="block text-[14px] font-semibold tracking-tight text-slate-900">LeadFlow AI</span>
          <span className={cn("block text-[11px]", active ? "font-medium text-indigo-600" : "text-slate-400")}>
            {state === "idle" ? "Waiting" : active ? hubStatus(clock) : state === "error" ? "Stopped" : "Done"}
          </span>
        </span>
        <StatusDot state={state} />
      </span>
    </button>
  );
}

function ContextCard({ node, state, stats, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect("context")}
      aria-pressed={selected}
      aria-label={`${node.name} – ${STATE_TEXT[state]}. Show details`}
      className="group absolute w-[168px] -translate-x-1/2 -translate-y-1/2 text-left outline-none"
      style={{ left: `${node.x / 10}%`, top: `${node.y / 5}%` }}
    >
      <span
        className={cn(
          "relative block rounded-xl bg-white p-2.5 shadow-[0_10px_30px_-12px_rgba(79,70,229,0.35)] ring-1 transition-transform duration-300 group-hover:scale-[1.03]",
          selected || state === "active" ? "ring-2 ring-indigo-300" : "ring-indigo-200",
          "group-focus-visible:ring-2 group-focus-visible:ring-indigo-500"
        )}
      >
        <span className="flex items-center gap-1.5 border-b border-slate-100 pb-1.5">
          <span className="flex size-5 items-center justify-center rounded-md bg-indigo-50 text-indigo-600">
            <FileText className="size-3" aria-hidden="true" />
          </span>
          <span className="text-[12px] font-semibold text-slate-800">Call transcript</span>
          {state === "active" && <Loader2 className="ml-auto size-3 animate-spin text-indigo-500" aria-hidden="true" />}
          {state === "done" && <Check className="ml-auto size-3.5 text-green-600" strokeWidth={3} aria-hidden="true" />}
        </span>
        <span className="mt-2 block space-y-1.5" aria-hidden="true">
          <span className="block h-1.5 w-full rounded-full bg-slate-100" />
          <span className="block h-1.5 w-4/5 rounded-full bg-slate-100" />
          <span className="block h-1.5 w-3/5 rounded-full bg-slate-100" />
        </span>
        <span className="mt-2 block text-[11px] text-slate-500">
          {stats.words.toLocaleString("en-IN")} words{stats.language ? ` · ${stats.language}` : ""}
        </span>
      </span>
      <span className="mt-1.5 block text-center text-[11px] text-slate-400">Context Loader · {STATE_TEXT[state]}</span>
    </button>
  );
}

function ReportCard({ node, state, selected, onSelect, reducedMotion }) {
  const ready = state === "done";
  return (
    <button
      type="button"
      onClick={() => onSelect("report")}
      aria-pressed={selected}
      aria-label={`${node.name} – ${ready ? "Ready" : STATE_TEXT[state]}. Show details`}
      className="group absolute w-[150px] -translate-x-1/2 -translate-y-1/2 text-left outline-none"
      style={{ left: `${node.x / 10}%`, top: `${node.y / 5}%` }}
    >
      <span
        className={cn(
          "relative block rounded-xl bg-white p-2.5 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.25)] ring-1 transition-all duration-500 group-hover:scale-[1.03]",
          ready ? "ring-2 ring-green-300" : selected ? "ring-2 ring-indigo-300" : "ring-slate-200",
          "group-focus-visible:ring-2 group-focus-visible:ring-indigo-500"
        )}
      >
        <span className="flex items-center gap-1.5 border-b border-slate-100 pb-1.5">
          <span className={cn("flex size-5 items-center justify-center rounded-md", ready ? "bg-green-50 text-green-600" : "bg-slate-100 text-slate-500")}>
            <FileCheck2 className="size-3" aria-hidden="true" />
          </span>
          <span className="text-[12px] font-semibold text-slate-800">Analysis report</span>
        </span>
        <span className="mt-2 block space-y-1.5" aria-hidden="true">
          {["w-full", "w-2/3", "w-5/6"].map((w) => (
            <span
              key={w}
              className={cn("block h-1.5 rounded-full transition-colors duration-700", w, ready ? "bg-green-100" : "bg-slate-100", !ready && !reducedMotion && "animate-pulse")}
            />
          ))}
        </span>
      </span>
      <span
        className={cn(
          "absolute -right-3 -bottom-3 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium shadow-md transition-all duration-500",
          ready ? "scale-100 bg-slate-800 text-white opacity-100" : "scale-90 bg-white text-slate-400 opacity-90 ring-1 ring-slate-200"
        )}
      >
        {ready ? <Check className="size-3" strokeWidth={3} /> : <Loader2 className={cn("size-3", !reducedMotion && "animate-spin")} />}
        {ready ? "Report ready" : "Pending"}
      </span>
    </button>
  );
}

function Edges({ clock, reducedMotion, failed }) {
  return (
    <svg viewBox="0 0 1000 500" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <linearGradient id="flow-active" x1="0" x2="1">
          <stop offset="0%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
      {EDGES.map((edge) => {
        const a = NODES[edge.from];
        const b = NODES[edge.to];
        const d = edgePath(a, b);
        const state = failed ? (edgeState(edge, clock) === "idle" ? "idle" : "done") : edgeState(edge, clock);
        const flowing = state === "out" || state === "back";
        return (
          <g key={`${edge.from}-${edge.to}`}>
            <path
              d={d}
              fill="none"
              stroke={flowing ? "url(#flow-active)" : state === "done" ? "#c7d2fe" : "#cbd5e1"}
              strokeWidth={flowing ? 2.5 : 1.75}
              strokeDasharray={state === "idle" ? "4 6" : flowing ? "8 6" : undefined}
              className={flowing && !reducedMotion ? (state === "back" ? "agent-flow-dash-back" : "agent-flow-dash") : undefined}
            />
            {flowing && !reducedMotion && (
              <>
                {[0, 0.45].map((delay) => (
                  <circle key={delay} r="5" fill="#4f46e5" stroke="#fff" strokeWidth="2">
                    <animateMotion
                      dur="0.9s"
                      begin={`${delay}s`}
                      repeatCount="indefinite"
                      path={d}
                      {...(state === "back" ? { keyPoints: "1;0", keyTimes: "0;1", calcMode: "linear" } : {})}
                    />
                  </circle>
                ))}
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ───────────────────────────── details panel ───────────────────────────── */

function AgentDetails({ id, state, clock, following, onFollow }) {
  const node = NODES[id];
  const Icon = node.icon;
  const statusText = id === "hub" && state === "active" ? hubStatus(clock) : STATE_TEXT[state];
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl ring-1 ring-slate-200" style={{ background: `${node.color}14` }}>
            <Icon className="size-5" style={{ color: node.color }} aria-hidden="true" />
          </span>
          <div>
            <p className="font-semibold text-slate-900">{node.name}</p>
            <p className="text-xs text-muted-foreground">{node.role} agent</p>
          </div>
        </div>
        <span
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1",
            state === "active" && "bg-indigo-50 text-indigo-700 ring-indigo-200",
            state === "done" && "bg-green-50 text-green-700 ring-green-200",
            state === "idle" && "bg-slate-50 text-slate-600 ring-slate-200",
            state === "error" && "bg-red-50 text-red-700 ring-red-200"
          )}
        >
          {state === "active" && <span className="size-1.5 animate-pulse rounded-full bg-indigo-500" />}
          {statusText}
        </span>
      </div>
      <p className="text-sm leading-relaxed text-slate-700">{node.purpose}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Reads", node.reads],
          ["Produces", node.produces],
          ["Guardrails", node.guardrails],
        ].map(([title, items]) => (
          <div key={title}>
            <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{title}</p>
            <ul className="space-y-0.5 text-[13px] text-slate-700">
              {items.map((item) => (
                <li key={item} className="flex gap-1.5">
                  <span className="mt-[7px] size-1 shrink-0 rounded-full bg-slate-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {!following && (
        <Button variant="ghost" size="sm" onClick={onFollow} className="-ml-2">
          Follow the live agent
        </Button>
      )}
    </div>
  );
}

/* ───────────────────────────── main component ───────────────────────────── */

/**
 * @param {{ transcript: { words: number, language?: string|null },
 *           result: { analysis: object, cached: boolean } | null,
 *           error: { message: string } | null,
 *           onFinished: () => void }} props
 */
export function AgentFlow({ transcript, result, error, onFinished }) {
  // One time-driven state, advanced on every animation frame.
  const [sim, setSim] = useState({ clock: 0, elapsed: 0, holdStart: null, stamps: {} });
  const [pinned, setPinned] = useState(null);
  const [reducedMotion] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const speedRef = useRef(null);
  const onFinishedRef = useRef(onFinished);
  const logEndRef = useRef(null);
  const { clock, elapsed } = sim;
  const failed = Boolean(error);
  const finished = failed || clock >= FINISH_AT;
  const baseLog = useMemo(() => buildLog(transcript), [transcript]);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  // The flow clock: real time; holds at HOLD until the real result arrives, then fast-forwards and finishes.
  useEffect(() => {
    if (finished) return undefined;
    let last = performance.now();
    let frame;
    const tick = (now) => {
      const dt = Math.min(now - last, 250); // a backgrounded tab should not jump ahead
      last = now;
      setSim((prev) => {
        let clock = prev.clock;
        if (clock < HOLD) {
          if (result) speedRef.current ??= Math.max(1, (HOLD - clock) / 1200);
          clock = Math.min(HOLD, clock + dt * (result ? speedRef.current : 1));
        } else if (result) {
          clock = Math.min(FINISH_AT, clock + dt);
        }
        const elapsed = prev.elapsed + dt;
        const holdStart = prev.holdStart ?? (clock >= HOLD && !result ? elapsed : null);
        const next = { clock, elapsed, holdStart, stamps: prev.stamps };
        const fresh = visibleEntries(baseLog, next, result).filter((e) => prev.stamps[e.key] === undefined);
        if (fresh.length) next.stamps = { ...prev.stamps, ...Object.fromEntries(fresh.map((e) => [e.key, elapsed])) };
        return next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [result, finished, baseLog]);

  // Leave the finished graph (or the stop reason) on screen briefly, then hand back.
  useEffect(() => {
    if (!finished) return undefined;
    const timer = setTimeout(() => onFinishedRef.current?.(), failed ? 2200 : 1400);
    return () => clearTimeout(timer);
  }, [finished, failed]);

  const log = visibleEntries(baseLog, sim, result).map((e) => ({ ...e, time: sim.stamps[e.key] ?? elapsed }));
  if (failed) log.push({ node: "hub", text: `Stopped: ${error.message}`, error: true, key: "err", time: elapsed });

  useEffect(() => {
    const list = logEndRef.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
  }, [log.length]);

  const states = Object.fromEntries(ORDER.map((id) => [id, nodeState(NODES[id], clock, failed)]));
  const completed = ORDER.filter((id) => states[id] === "done").length;
  const liveId = [...ORDER].reverse().find((id) => states[id] === "active" || states[id] === "error") ?? (clock >= NODES.report.done ? "report" : "context");
  const shownId = pinned ?? liveId;
  const ready = states.report === "done";

  return (
    <Card className="gap-0 overflow-hidden border-indigo-100 py-0" role="status" aria-live="polite" aria-label="AI analysis in progress">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-white px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Waves className="size-[18px]" strokeWidth={2.25} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[15px] font-semibold text-slate-900">
              {failed ? "Analysis stopped" : ready ? "Analysis report is ready" : "LeadFlow AI agents are analyzing this conversation"}
            </p>
            <p className="text-xs text-muted-foreground">Click any agent to see what it does.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="tabular-nums text-slate-500">
            {completed} / {AGENT_COUNT} agents done
          </span>
          <span className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
            <span
              className={cn("block h-full rounded-full transition-[width] duration-500", failed ? "bg-red-400" : ready ? "bg-green-500" : "bg-indigo-500")}
              style={{ width: `${(completed / AGENT_COUNT) * 100}%` }}
            />
          </span>
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium ring-1",
              failed ? "bg-red-50 text-red-700 ring-red-200" : ready ? "bg-green-50 text-green-700 ring-green-200" : "bg-indigo-50 text-indigo-700 ring-indigo-200"
            )}
          >
            {!failed && !ready && <span className="size-1.5 animate-pulse rounded-full bg-indigo-500" />}
            {failed ? "Stopped" : ready ? "Complete" : "Running"}
            <span className="tabular-nums opacity-70">{(elapsed / 1000).toFixed(1)}s</span>
          </span>
        </div>
      </div>

      <div className="overflow-x-auto bg-slate-50/70 px-6 py-2 bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.2px)] [background-size:20px_20px]">
        <div className="relative mx-auto aspect-[2/1] w-full max-w-[1000px] min-w-[740px]">
          <Edges clock={clock} reducedMotion={reducedMotion} failed={failed} />
          <ContextCard node={NODES.context} state={states.context} stats={transcript} selected={shownId === "context"} onSelect={setPinned} />
          <HubNode node={NODES.hub} state={states.hub} clock={clock} selected={shownId === "hub"} onSelect={setPinned} reducedMotion={reducedMotion} />
          {["intent", "needs", "objection", "engagement", "scorer", "verifier"].map((id) => (
            <AgentNode key={id} id={id} node={NODES[id]} state={states[id]} selected={shownId === id} onSelect={setPinned} reducedMotion={reducedMotion} />
          ))}
          <ReportCard node={NODES.report} state={states.report} selected={shownId === "report"} onSelect={setPinned} reducedMotion={reducedMotion} />
        </div>
      </div>

      <div className="grid border-t bg-white lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="border-b px-5 py-4 lg:border-r lg:border-b-0">
          <AgentDetails id={shownId} state={states[shownId]} clock={clock} following={pinned === null} onFollow={() => setPinned(null)} />
        </div>
        <div className="px-5 py-4">
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Live activity</p>
          <ol className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-[13px]">
            {log.map((entry) => (
              <li key={entry.key ?? `${entry.at}-${entry.node}`} className="flex items-start gap-2">
                <span className="mt-0.5 w-12 shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">{formatClock(entry.time)}</span>
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full" style={{ background: entry.error ? "#dc2626" : NODES[entry.node].color }} />
                <span className={entry.error ? "text-red-700" : "text-slate-700"}>
                  <span className="font-medium text-slate-900">{NODES[entry.node].name}:</span> {entry.text}
                </span>
              </li>
            ))}
            {failed && (
              <li className="flex items-center gap-2 pt-1 text-xs text-red-700">
                <AlertTriangle className="size-3.5" aria-hidden="true" /> Returning to the analysis tab…
              </li>
            )}
            <li ref={logEndRef} aria-hidden="true" />
          </ol>
        </div>
      </div>
    </Card>
  );
}
