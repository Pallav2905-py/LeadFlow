import {
  ArrowRightLeft,
  CalendarCheck2,
  CalendarPlus,
  FileAudio,
  FileText,
  FilePen,
  PhoneCall,
  Sparkles,
  StickyNote,
  Upload,
  UserPen,
  UserPlus,
} from "lucide-react";

/**
 * Icon and tint per activity type. Kept in a plain module (not "use client")
 * so both Server and Client Components can import it.
 */
export const ACTIVITY_STYLE = {
  LEAD_CREATED: { icon: UserPlus, tint: "bg-primary-soft text-primary" },
  LEAD_IMPORTED: { icon: Upload, tint: "bg-primary-soft text-primary" },
  LEAD_UPDATED: { icon: UserPen, tint: "bg-slate-100 text-slate-600" },
  STATUS_CHANGED: { icon: ArrowRightLeft, tint: "bg-amber-50 text-amber-600" },
  CALL_LOGGED: { icon: PhoneCall, tint: "bg-teal-soft text-teal" },
  RECORDING_UPLOADED: { icon: FileAudio, tint: "bg-teal-soft text-teal" },
  TRANSCRIPT_ADDED: { icon: FileText, tint: "bg-slate-100 text-slate-600" },
  TRANSCRIPT_EDITED: { icon: FilePen, tint: "bg-slate-100 text-slate-600" },
  AI_ANALYSIS: { icon: Sparkles, tint: "bg-ai-soft text-ai" },
  FOLLOW_UP_CREATED: { icon: CalendarPlus, tint: "bg-primary-soft text-primary" },
  FOLLOW_UP_COMPLETED: { icon: CalendarCheck2, tint: "bg-green-50 text-green-600" },
  NOTE_ADDED: { icon: StickyNote, tint: "bg-amber-50 text-amber-600" },
};
