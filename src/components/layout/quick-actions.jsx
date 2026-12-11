"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LeadFormDialog } from "@/components/leads/lead-form-dialog";
import { LogCallDialog } from "@/components/calls/log-call-dialog";
import { FollowUpFormDialog } from "@/components/follow-ups/follow-up-form-dialog";

const QuickActionsContext = createContext(null);

/**
 * Hosts the Add lead / Log call / Follow-up dialogs once for the whole app.
 * Any client component can open them with useQuickActions().
 */
export function QuickActionsProvider({ children, maxRecordingMb }) {
  const router = useRouter();
  const [leadDialog, setLeadDialog] = useState({ open: false, lead: null });
  const [callDialog, setCallDialog] = useState({ open: false, lead: null, call: null });
  const [followUpDialog, setFollowUpDialog] = useState({ open: false, lead: null, followUp: null, prefill: null });

  const openAddLead = useCallback(() => setLeadDialog({ open: true, lead: null }), []);
  const openEditLead = useCallback((lead) => setLeadDialog({ open: true, lead }), []);
  const openLogCall = useCallback((lead = null) => setCallDialog({ open: true, lead, call: null }), []);
  const openEditCall = useCallback((call) => setCallDialog({ open: true, lead: null, call }), []);
  const openFollowUp = useCallback(
    ({ lead = null, followUp = null, prefill = null } = {}) => setFollowUpDialog({ open: true, lead, followUp, prefill }),
    []
  );

  const value = useMemo(
    () => ({ openAddLead, openEditLead, openLogCall, openEditCall, openFollowUp }),
    [openAddLead, openEditLead, openLogCall, openEditCall, openFollowUp]
  );

  return (
    <QuickActionsContext.Provider value={value}>
      {children}
      <LeadFormDialog
        open={leadDialog.open}
        lead={leadDialog.lead}
        onOpenChange={(open) => setLeadDialog((s) => ({ ...s, open }))}
        onSaved={(lead) => {
          if (!leadDialog.lead) router.push(`/leads/${lead.id}`);
          else router.refresh();
        }}
      />
      <LogCallDialog
        open={callDialog.open}
        lead={callDialog.lead}
        call={callDialog.call}
        maxRecordingMb={maxRecordingMb}
        onOpenChange={(open) => setCallDialog((s) => ({ ...s, open }))}
      />
      <FollowUpFormDialog
        open={followUpDialog.open}
        lead={followUpDialog.lead}
        followUp={followUpDialog.followUp}
        prefill={followUpDialog.prefill}
        onOpenChange={(open) => setFollowUpDialog((s) => ({ ...s, open }))}
      />
    </QuickActionsContext.Provider>
  );
}

export function useQuickActions() {
  const context = useContext(QuickActionsContext);
  if (!context) throw new Error("useQuickActions must be used inside QuickActionsProvider");
  return context;
}
