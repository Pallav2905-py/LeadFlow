/**
 * Turn an AI "suggested next action" into follow-up form defaults.
 * The user always reviews and confirms; nothing is created automatically.
 */
const ACTION_TO_TYPE = {
  "Schedule another call": "CALL",
  "Send product details": "EMAIL",
  "Share pricing": "EMAIL",
  "Arrange demo": "MEETING",
  "Contact after a period": "CALL",
  "Mark for manual review": "OTHER",
  Other: "OTHER",
};

/** Best-effort reading of timing hints such as "tomorrow", "in 3 days", "next week". */
export function dueFromTiming(timing, now = new Date()) {
  const due = new Date(now);
  due.setHours(10, 0, 0, 0);
  const text = String(timing ?? "").toLowerCase();
  let days = 1;
  const inDays = text.match(/(\d+)\s*(day|days|din)/);
  const inWeeks = text.match(/(\d+)\s*(week|weeks)/);
  if (/today|same day/.test(text)) days = 0;
  else if (inDays) days = Number(inDays[1]);
  else if (inWeeks) days = Number(inWeeks[1]) * 7;
  else if (/next week|a week|one week/.test(text)) days = 7;
  else if (/next month|a month|one month/.test(text)) days = 30;
  due.setDate(due.getDate() + Math.min(days, 90));
  if (due < now) due.setTime(now.getTime() + 60 * 60 * 1000);
  return due;
}

export function followUpPrefillFromAnalysis(analysis) {
  const next = analysis?.suggestedNextAction ?? {};
  const notes = [next.action, next.detail].filter(Boolean).join(": ");
  return {
    fromAi: true,
    type: ACTION_TO_TYPE[next.action] ?? "CALL",
    priority: analysis?.leadReadiness === "HIGH" ? "HIGH" : "MEDIUM",
    dueAt: dueFromTiming(next.suggested_timing),
    notes: [notes, next.suggested_timing ? `Suggested timing: ${next.suggested_timing}` : null].filter(Boolean).join("\n"),
    callId: analysis?.callId ?? "",
  };
}
