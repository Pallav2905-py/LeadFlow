import { Building2, Calendar, Clock, Mail, MapPin, Package, Phone, Tag, UserRound } from "lucide-react";
import { RelativeTime } from "@/components/shared/relative-time";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/shared/copy-button";
import { SectionTitle } from "@/components/shared/page-header";
import { formatDate } from "@/lib/format";
import { LEAD_SOURCES, labelOf } from "@/constants";

function Row({ icon: Icon, label, value, copy }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm text-foreground">{value || "—"}</p>
      </div>
      {copy && value && <CopyButton text={value} ariaLabel={`Copy ${label.toLowerCase()}`} />}
    </div>
  );
}

/** Contact details and metadata (click-to-copy for email and phone). */
export function LeadInfoCard({ lead }) {
  return (
    <Card className="gap-2 px-5 py-5">
      <SectionTitle title="Lead information" />
      <div className="divide-y">
        <Row icon={Phone} label="Phone" value={lead.phone} copy />
        <Row icon={Mail} label="Email" value={lead.email} copy />
        <Row icon={Building2} label="Company" value={lead.company} />
        <Row icon={Package} label="Product interest" value={lead.productInterest} />
        <Row icon={Tag} label="Source" value={labelOf(LEAD_SOURCES, lead.source)} />
        <Row icon={MapPin} label="Location" value={lead.location} />
        <Row icon={UserRound} label="Assigned rep" value={lead.assignedTo?.name ?? "Unassigned"} />
        <Row icon={Calendar} label="Created" value={`${formatDate(lead.createdAt)}${lead.createdBy ? ` by ${lead.createdBy.name}` : ""}`} />
        <Row icon={Clock} label="Last contacted" value={lead.lastContactedAt ? <RelativeTime value={lead.lastContactedAt} suffix={` (${formatDate(lead.lastContactedAt)})`} /> : "Never"} />
      </div>
      {lead.notes && (
        <div className="mt-2 rounded-lg bg-subtle px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">Notes</p>
          <p className="mt-0.5 text-sm whitespace-pre-wrap text-slate-700">{lead.notes}</p>
        </div>
      )}
    </Card>
  );
}
