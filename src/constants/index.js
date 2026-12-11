/**
 * Display labels and colour tones for every enum stored in the database.
 * Prisma enum values cannot contain spaces, so the UI always maps through here.
 *
 * A "tone" is a key of BADGE_TONES in src/components/shared/status-badge.jsx.
 */

/** Turn a { KEY: { label } } map into [{ value, label }] for <Select> options. */
export function toOptions(map) {
  return Object.entries(map).map(([value, meta]) => ({ value, label: meta.label }));
}

/** Safe label lookup that falls back to the raw value. */
export function labelOf(map, value) {
  if (value === null || value === undefined) return "—";
  return map[value]?.label ?? String(value);
}

export const ROLES = {
  ADMIN: { label: "Admin" },
  SALES_REP: { label: "Sales Rep" },
};

/** Lead pipeline in stage order. */
export const LEAD_STATUSES = {
  NEW: { label: "New", tone: "slate" },
  CONTACTED: { label: "Contacted", tone: "blue" },
  INTERESTED: { label: "Interested", tone: "teal" },
  QUALIFIED: { label: "Qualified", tone: "indigo" },
  FOLLOW_UP_REQUIRED: { label: "Follow-up Required", tone: "amber" },
  CONVERTED: { label: "Converted", tone: "green" },
  LOST: { label: "Lost", tone: "red" },
};
export const LEAD_STATUS_ORDER = Object.keys(LEAD_STATUSES);

export const LEAD_SOURCES = {
  WEBSITE: { label: "Website" },
  REFERRAL: { label: "Referral" },
  SOCIAL_MEDIA: { label: "Social Media" },
  COLD_CALL: { label: "Cold Call" },
  EMAIL_CAMPAIGN: { label: "Email Campaign" },
  EVENT: { label: "Event" },
  IMPORT: { label: "Import" },
  OTHER: { label: "Other" },
};

export const READINESS = {
  HIGH: { label: "High", tone: "green", rank: 3 },
  MEDIUM: { label: "Medium", tone: "amber", rank: 2 },
  LOW: { label: "Low", tone: "slate", rank: 1 },
  INSUFFICIENT_INFORMATION: { label: "Insufficient Information", tone: "dashed", rank: 0 },
};

/** The AI returns readiness as display text; map it back to the enum. */
export const READINESS_FROM_TEXT = {
  High: "HIGH",
  Medium: "MEDIUM",
  Low: "LOW",
  "Insufficient Information": "INSUFFICIENT_INFORMATION",
};

export const CALL_DIRECTIONS = {
  OUTBOUND: { label: "Outbound" },
  INBOUND: { label: "Inbound" },
};

export const CALL_LANGUAGES = {
  ENGLISH: { label: "English", sttCode: "en-IN" },
  HINDI: { label: "Hindi", sttCode: "hi-IN" },
  MARATHI: { label: "Marathi", sttCode: "mr-IN" },
  HINDI_ENGLISH: { label: "Hindi-English", sttCode: "hi-IN" },
  MARATHI_ENGLISH: { label: "Marathi-English", sttCode: "mr-IN" },
  UNKNOWN: { label: "Unknown", sttCode: null },
};

export const CALL_OUTCOMES = {
  CONNECTED_INTERESTED: { label: "Connected – Interested", tone: "teal" },
  CONNECTED_NOT_INTERESTED: { label: "Connected – Not Interested", tone: "red" },
  CALLBACK_REQUESTED: { label: "Callback Requested", tone: "blue" },
  FOLLOW_UP_SCHEDULED: { label: "Follow-up Scheduled", tone: "indigo" },
  NO_ANSWER: { label: "No Answer", tone: "slate" },
  VOICEMAIL: { label: "Voicemail", tone: "slate" },
  WRONG_NUMBER: { label: "Wrong Number", tone: "amber" },
  OTHER: { label: "Other", tone: "gray" },
};

export const TRANSCRIPT_STATUSES = {
  NONE: { label: "None", tone: "gray" },
  PENDING: { label: "Pending", tone: "slate" },
  PROCESSING: { label: "Processing", tone: "blue", spinner: true },
  COMPLETED: { label: "Completed", tone: "green" },
  FAILED: { label: "Failed", tone: "red" },
};

export const ANALYSIS_STATUSES = {
  NOT_ANALYZED: { label: "Not analyzed", tone: "gray" },
  ANALYZING: { label: "Analyzing", tone: "blue", spinner: true },
  COMPLETED: { label: "Completed", tone: "green" },
  FAILED: { label: "Failed", tone: "red" },
  NEEDS_REVIEW: { label: "Needs review", tone: "amber" },
};

export const TRANSCRIPT_SOURCES = {
  MANUAL: { label: "Manual" },
  AUTOMATIC: { label: "Automatic" },
  STT_GEMINI: { label: "Automatic" },
  STT_SARVAM: { label: "Automatic" },
  STT_GROQ: { label: "Automatic" },
};

export const FOLLOW_UP_TYPES = {
  CALL: { label: "Call" },
  EMAIL: { label: "Email" },
  MEETING: { label: "Meeting" },
  WHATSAPP: { label: "WhatsApp" },
  OTHER: { label: "Other" },
};

export const PRIORITIES = {
  LOW: { label: "Low", tone: "slate" },
  MEDIUM: { label: "Medium", tone: "amber" },
  HIGH: { label: "High", tone: "red" },
};

export const ACTIVITY_TYPES = {
  LEAD_CREATED: { label: "Lead created" },
  LEAD_UPDATED: { label: "Lead updated" },
  STATUS_CHANGED: { label: "Status changed" },
  CALL_LOGGED: { label: "Call logged" },
  RECORDING_UPLOADED: { label: "Recording uploaded" },
  TRANSCRIPT_ADDED: { label: "Transcript added" },
  TRANSCRIPT_EDITED: { label: "Transcript edited" },
  AI_ANALYSIS: { label: "AI analysis" },
  FOLLOW_UP_CREATED: { label: "Follow-up created" },
  FOLLOW_UP_COMPLETED: { label: "Follow-up completed" },
  NOTE_ADDED: { label: "Note added" },
  LEAD_IMPORTED: { label: "Lead imported" },
};

/** Values the AI may return for customer intent (kept in English). */
export const CUSTOMER_INTENTS = [
  "Product Inquiry",
  "Interested",
  "Price Comparison",
  "Purchase Consideration",
  "Not Interested",
  "Requires More Information",
  "Unclear",
];

export const NEXT_ACTIONS = [
  "Schedule another call",
  "Send product details",
  "Share pricing",
  "Arrange demo",
  "Contact after a period",
  "Mark for manual review",
  "Other",
];

export const OBJECTION_TYPES = [
  "price",
  "budget",
  "trust",
  "feature",
  "timing",
  "competitor",
  "authority",
  "other",
];

export const REQUIREMENT_CATEGORIES = [
  "product",
  "feature",
  "budget",
  "timeline",
  "quantity",
  "location",
  "other",
];

export const EXPERIMENT_KINDS = {
  BASELINE: { label: "Baseline", tone: "slate" },
  PROPOSED: { label: "Proposed", tone: "indigo" },
  ABLATION: { label: "Ablation", tone: "amber" },
  ROBUSTNESS: { label: "Robustness", tone: "teal" },
};

export const EXPERIMENT_STATUSES = {
  PLANNED: { label: "Planned", tone: "gray" },
  RUNNING: { label: "Running", tone: "blue" },
  DONE: { label: "Done", tone: "green" },
};

/**
 * Chart palette: the six design-system colours, ordered so that blue and
 * indigo are never adjacent (they are hard to tell apart, even with full
 * colour vision). Slate comes last and is used for "Other".
 */
export const CHART_COLORS = ["#2563EB", "#0D9488", "#F59E0B", "#6366F1", "#EC4899", "#64748B"];

/** Colours used when a chart shows lead statuses. */
export const STATUS_CHART_COLORS = {
  NEW: "#64748B",
  CONTACTED: "#2563EB",
  INTERESTED: "#0D9488",
  QUALIFIED: "#6366F1",
  FOLLOW_UP_REQUIRED: "#F59E0B",
  CONVERTED: "#16A34A",
  LOST: "#EF4444",
};

export const READINESS_CHART_COLORS = {
  HIGH: "#16A34A",
  MEDIUM: "#F59E0B",
  LOW: "#64748B",
  INSUFFICIENT_INFORMATION: "#CBD5E1",
};

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
export const DEFAULT_PAGE_SIZE = 20;

/** Format a call number as the short display ID. */
export function formatCallId(callNumber) {
  return `CL-${callNumber}`;
}
