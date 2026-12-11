"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Interactive RA-CMF architecture (plain SVG + React). Clicking a node opens
 * a panel describing it; clicking a pipeline step highlights its nodes.
 * This is the planned design, not a running model.
 */

const NODES = {
  audioIn: { x: 20, y: 40, w: 150, h: 52, label: "Audio input", group: "input", detail: "Call recording (mono, resampled to 16 kHz). Only recordings with documented customer consent are used." },
  textIn: { x: 20, y: 150, w: 150, h: 52, label: "Transcript", group: "input", detail: "ASR output or a corrected transcript in English, Hindi, Marathi or code-switched speech (Devanagari and/or Latin script)." },
  ctxIn: { x: 20, y: 260, w: 150, h: 52, label: "Conversation context", group: "input", detail: "Turn structure, call history with the lead and metadata such as call length and speaker coverage." },
  audioEnc: {
    x: 215, y: 40, w: 170, h: 52, label: "Audio encoder", group: "encoder",
    detail: "A pretrained speech encoder (e.g. a wav2vec 2.0 / Whisper-style model covering Indic languages) produces audio features A. The exact model is chosen by experiment.",
  },
  textEnc: {
    x: 215, y: 150, w: 170, h: 52, label: "Multilingual text encoder", group: "encoder",
    detail: "A multilingual transformer that handles Hindi, Marathi, English and code-mixed text (e.g. an IndicBERT / MuRIL-style model) produces text features T.",
  },
  ctxEnc: {
    x: 215, y: 260, w: 170, h: 52, label: "Context encoder", group: "encoder",
    detail: "Encodes conversation-level context C: earlier turns, previous calls and conversation coverage, so a single utterance is not judged in isolation.",
  },
  relSignals: {
    x: 215, y: 370, w: 170, h: 52, label: "Reliability signals", group: "reliability",
    detail: "Measurable quality indicators R: audio quality / signal-to-noise ratio, ASR confidence, transcript completeness, language-identification confidence, context coverage.",
  },
  relEst: {
    x: 450, y: 340, w: 170, h: 56, label: "Reliability estimation", group: "reliability",
    detail: "Estimates how trustworthy each modality is for this call from R and the encoded features. Low-quality audio or an incomplete transcript should receive less weight.",
  },
  fusion: {
    x: 660, y: 150, w: 150, h: 60, label: "Adaptive fusion", group: "fusion",
    detail: "Projects A, T and C into a common space and combines them with weights α = softmax(g(A, T, C, R)). The weights change per call depending on estimated reliability and context.",
  },
  headIntent: { x: 850, y: 40, w: 150, h: 40, label: "Intent", group: "head", detail: "Customer intent class (e.g. product inquiry, price comparison, purchase consideration, not interested)." },
  headObj: { x: 850, y: 100, w: 150, h: 40, label: "Objections", group: "head", detail: "Multi-label objection types: price, budget, trust, feature, timing, competitor, authority." },
  headEng: { x: 850, y: 160, w: 150, h: 40, label: "Engagement cues", group: "head", detail: "Observable conversational behaviour only (questions asked, commitments, interruptions) – never psychological or emotional inference from voice." },
  headReady: { x: 850, y: 220, w: 150, h: 40, label: "Readiness", group: "head", detail: "Lead readiness class. Real conversion prediction requires genuine outcome-labelled data; simulated conversations cannot establish it." },
  headUnc: { x: 850, y: 280, w: 150, h: 52, label: "Uncertainty / review", group: "head", detail: "Calibrated uncertainty. When confidence is low the call is flagged for human review instead of acting on the prediction." },
};

const EDGES = [
  ["audioIn", "audioEnc"],
  ["textIn", "textEnc"],
  ["ctxIn", "ctxEnc"],
  ["audioEnc", "relEst"],
  ["textEnc", "relEst"],
  ["ctxEnc", "relEst"],
  ["relSignals", "relEst"],
  ["audioEnc", "fusion"],
  ["textEnc", "fusion"],
  ["ctxEnc", "fusion"],
  ["relEst", "fusion"],
  ["fusion", "headIntent"],
  ["fusion", "headObj"],
  ["fusion", "headEng"],
  ["fusion", "headReady"],
  ["fusion", "headUnc"],
];

export const PIPELINE = [
  { label: "Input", nodes: ["audioIn", "textIn", "ctxIn"] },
  { label: "Speech processing & language ID", nodes: ["audioIn", "textIn", "relSignals"] },
  { label: "Audio encoding", nodes: ["audioEnc"] },
  { label: "Text encoding", nodes: ["textEnc"] },
  { label: "Context encoding", nodes: ["ctxEnc"] },
  { label: "Reliability estimation", nodes: ["relSignals", "relEst"] },
  { label: "Adaptive fusion", nodes: ["fusion"] },
  { label: "Prediction", nodes: ["headIntent", "headObj", "headEng", "headReady"] },
  { label: "Uncertainty handling", nodes: ["headUnc"] },
];

const GROUP_STYLE = {
  input: { fill: "#F8FAFC", stroke: "#94A3B8", text: "#334155" },
  encoder: { fill: "#EFF6FF", stroke: "#2563EB", text: "#1E3A8A" },
  reliability: { fill: "#FFFBEB", stroke: "#D97706", text: "#78350F" },
  fusion: { fill: "#EEF2FF", stroke: "#6366F1", text: "#312E81" },
  head: { fill: "#F0FDFA", stroke: "#0D9488", text: "#134E4A" },
};

function anchor(node, side) {
  return side === "right" ? [node.x + node.w, node.y + node.h / 2] : [node.x, node.y + node.h / 2];
}

export function ArchitectureDiagram() {
  const [selected, setSelected] = useState(null);
  const [step, setStep] = useState(null);
  const highlighted = new Set(step !== null ? PIPELINE[step].nodes : selected ? [selected] : []);
  const node = selected ? NODES[selected] : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="overflow-x-auto rounded-xl border bg-white p-3">
          <svg viewBox="0 0 1010 440" className="w-full min-w-[720px]" role="group" aria-label="RA-CMF architecture diagram">
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#94A3B8" />
              </marker>
            </defs>
            {EDGES.map(([from, to]) => {
              const a = NODES[from];
              const b = NODES[to];
              const [x1, y1] = anchor(a, "right");
              // Reliability estimation feeds the fusion block from below.
              const toBottom = from === "relEst" && to === "fusion";
              const [x2, y2] = toBottom ? [b.x + b.w / 2, b.y + b.h] : anchor(b, "left");
              const mid = (x1 + x2) / 2;
              const d = toBottom
                ? `M ${x1} ${y1} C ${x2} ${y1}, ${x2} ${y1}, ${x2} ${y2 + 4}`
                : `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2 - 2} ${y2}`;
              const active = highlighted.has(from) || highlighted.has(to);
              return (
                <path
                  key={`${from}-${to}`}
                  d={d}
                  fill="none"
                  stroke={active ? "#6366F1" : "#CBD5E1"}
                  strokeWidth={active ? 2 : 1.5}
                  strokeDasharray={from === "relSignals" || to === "relEst" || from === "relEst" ? "5 4" : undefined}
                  markerEnd="url(#arrow)"
                />
              );
            })}
            {Object.entries(NODES).map(([id, n]) => {
              const style = GROUP_STYLE[n.group];
              const active = highlighted.has(id);
              return (
                <g
                  key={id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${n.label}: show details`}
                  aria-pressed={selected === id}
                  onClick={() => {
                    setSelected(id);
                    setStep(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(id);
                      setStep(null);
                    }
                  }}
                  className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-[3px]"
                >
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={n.h}
                    rx={10}
                    fill={style.fill}
                    stroke={active ? "#4F46E5" : style.stroke}
                    strokeWidth={active ? 2.5 : 1.25}
                  />
                  <text x={n.x + n.w / 2} y={n.y + n.h / 2 + 4.5} textAnchor="middle" fill={style.text} style={{ fontSize: 13, fontWeight: 600 }}>
                    {n.label}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground">
            {[
              ["input", "Inputs"],
              ["encoder", "Encoders"],
              ["reliability", "Reliability"],
              ["fusion", "Fusion"],
              ["head", "Prediction heads"],
            ].map(([group, label]) => (
              <span key={group} className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm border" style={{ background: GROUP_STYLE[group].fill, borderColor: GROUP_STYLE[group].stroke }} />
                {label}
              </span>
            ))}
            <span className="flex items-center gap-1.5">
              <span className="w-5 border-t-2 border-dashed border-slate-400" /> Reliability information
            </span>
          </div>
        </div>
        <aside className="rounded-xl border bg-white p-4" aria-live="polite">
          {node ? (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold">{node.label}</h4>
                <Button variant="ghost" size="icon-xs" aria-label="Close details" onClick={() => setSelected(null)}>
                  <X />
                </Button>
              </div>
              <p className="text-sm leading-relaxed text-slate-700">{node.detail}</p>
            </div>
          ) : step !== null ? (
            <div className="space-y-2">
              <h4 className="font-semibold">
                Step {step + 1}: {PIPELINE[step].label}
              </h4>
              <p className="text-sm text-slate-700">Highlighted: {PIPELINE[step].nodes.map((id) => NODES[id].label).join(", ")}.</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Click a block in the diagram or a pipeline step to see what it does.</p>
          )}
        </aside>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium">Processing pipeline</p>
        <ol className="flex flex-wrap gap-2">
          {PIPELINE.map((s, i) => (
            <li key={s.label}>
              <button
                type="button"
                aria-pressed={step === i}
                onClick={() => {
                  setStep(step === i ? null : i);
                  setSelected(null);
                }}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
                  step === i ? "border-indigo-300 bg-ai-soft text-indigo-900" : "bg-white text-slate-700 hover:bg-subtle"
                )}
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">{i + 1}</span>
                {s.label}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
