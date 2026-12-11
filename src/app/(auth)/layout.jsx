import { CalendarClock, Languages, ShieldCheck, Sparkles } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { Badge, LeadStatusBadge, ReadinessBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";

const FEATURES = [
  {
    icon: Languages,
    title: "Multilingual conversation insights",
    text: "Analyze English, Hindi, Marathi and code-switched sales calls.",
  },
  {
    icon: ShieldCheck,
    title: "Honest, explainable AI",
    text: "Every insight links to evidence, and unreliable input is flagged for review.",
  },
  {
    icon: CalendarClock,
    title: "Never miss a follow-up",
    text: "Pipelines, reminders and timelines built from your real data.",
  },
];

/** Split layout: form card on the left, value proposition on the right. */
export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
        <p className="text-xs text-muted-foreground">LeadFlow · Intelligent CRM and sales conversation intelligence</p>
      </div>

      <div className="hidden border-l bg-primary-soft lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
        <div className="max-w-lg space-y-8">
          <div className="space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight text-foreground">
              Know which leads are ready, and why.
            </h2>
            <p className="text-[15px] text-slate-600">
              LeadFlow combines a clean CRM with AI conversation analysis, so your team spends time on the right
              conversations.
            </p>
          </div>

          <ul className="space-y-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-primary shadow-card ring-1 ring-blue-100">
                  <f.icon className="size-[18px]" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-foreground">{f.title}</span>
                  <span className="block text-sm text-slate-600">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>

          {/* Illustrative preview built from real UI components (example values). */}
          <div aria-hidden="true" className="rounded-xl border bg-white p-4 shadow-card-hover">
            <div className="flex items-center gap-3">
              <UserAvatar name="Example Lead" size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Example Lead</p>
                <p className="text-xs text-muted-foreground">Example Company · Pune</p>
              </div>
              <LeadStatusBadge status="QUALIFIED" />
            </div>
            <div className="mt-4 space-y-2 rounded-lg bg-ai-soft/60 p-3 ring-1 ring-indigo-100">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-indigo-700">
                  <Sparkles className="size-3.5" /> AI lead insight
                </span>
                <ReadinessBadge readiness="HIGH" />
              </div>
              <p className="text-xs text-slate-600">Asked about delivery timelines twice and requested a pricing sheet.</p>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="indigo">Purchase Consideration</Badge>
                <Badge tone="amber">Objection: budget</Badge>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">Preview – example values</p>
          </div>
        </div>
      </div>
    </div>
  );
}
