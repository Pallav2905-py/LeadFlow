import "server-only";
import {
  differenceInCalendarDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  endOfDay,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import { prisma } from "@/lib/prisma";
import { isAdmin, leadRelationScope, leadScope } from "@/lib/permissions";
import {
  CALL_LANGUAGES,
  CALL_OUTCOMES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LEAD_STATUS_ORDER,
  READINESS,
  labelOf,
} from "@/constants";

/* ───────────────────────────── helpers ───────────────────────────── */

const countOf = (row) => row?._count?._all ?? 0;

/** Turn groupBy rows into { key: count }. */
function toCountMap(rows, field) {
  return Object.fromEntries(rows.map((r) => [r[field], countOf(r)]));
}

/** Percentage change, or null when there is no previous value to compare. */
function percentChange(current, previous) {
  if (!previous) return current ? null : 0;
  return Math.round(((current - previous) / previous) * 100);
}

/** Keep only the latest analysis per call (re-analyses must not double count). */
function latestPerCall(analyses) {
  const seen = new Set();
  const result = [];
  for (const a of analyses) {
    if (seen.has(a.callId)) continue;
    seen.add(a.callId);
    result.push(a);
  }
  return result;
}

/** Monthly buckets for the last `months` months (including the current one). */
function monthBuckets(months, now = new Date()) {
  return eachMonthOfInterval({ start: startOfMonth(subMonths(now, months - 1)), end: now }).map((d) => ({
    key: format(d, "yyyy-MM"),
    label: format(d, "MMM yyyy"),
    short: format(d, "MMM"),
  }));
}

/* ───────────────────────────── dashboard ───────────────────────────── */

export async function getDashboardData(user) {
  const now = new Date();
  const d30 = subDays(now, 30);
  const d60 = subDays(now, 60);
  const sixMonthsAgo = startOfMonth(subMonths(now, 5));
  const leadWhere = leadScope(user);
  const relWhere = leadRelationScope(user);

  const [
    totalLeads,
    newLeads30,
    newLeadsPrev,
    calls30,
    callsPrev,
    analyses60,
    interestedQualified,
    followUpsDue,
    overdueCount,
    statusRows,
    outcomeRows,
    leadDates,
    callDates,
    analysisDates,
    completedFollowUps,
    totalCalls,
    transcriptCount,
    analysisCount,
    followUpCount,
  ] = await Promise.all([
    prisma.lead.count({ where: leadWhere }),
    prisma.lead.count({ where: { ...leadWhere, createdAt: { gte: d30 } } }),
    prisma.lead.count({ where: { ...leadWhere, createdAt: { gte: d60, lt: d30 } } }),
    prisma.call.count({ where: { ...relWhere, callDate: { gte: d30, lte: now } } }),
    prisma.call.count({ where: { ...relWhere, callDate: { gte: d60, lt: d30 } } }),
    prisma.aIAnalysis.findMany({
      where: { ...relWhere, status: "COMPLETED", createdAt: { gte: d60 } },
      select: { callId: true, createdAt: true },
    }),
    prisma.lead.count({ where: { ...leadWhere, status: { in: ["INTERESTED", "QUALIFIED"] } } }),
    prisma.followUp.count({ where: { ...relWhere, status: "PENDING", dueAt: { lte: endOfDay(now) } } }),
    prisma.followUp.count({ where: { ...relWhere, status: "PENDING", dueAt: { lt: now } } }),
    prisma.lead.groupBy({ by: ["status"], where: leadWhere, _count: { _all: true } }),
    prisma.call.groupBy({ by: ["outcome"], where: relWhere, _count: { _all: true } }),
    prisma.lead.findMany({ where: { ...leadWhere, createdAt: { gte: sixMonthsAgo } }, select: { createdAt: true } }),
    prisma.call.findMany({ where: { ...relWhere, callDate: { gte: sixMonthsAgo, lte: now } }, select: { callDate: true } }),
    prisma.aIAnalysis.findMany({
      where: { ...relWhere, status: "COMPLETED", createdAt: { gte: sixMonthsAgo } },
      select: { createdAt: true },
    }),
    prisma.followUp.findMany({
      where: { ...relWhere, status: "COMPLETED", completedAt: { gte: sixMonthsAgo } },
      select: { completedAt: true },
    }),
    prisma.call.count({ where: relWhere }),
    prisma.transcript.count({ where: { organizationId: user.organizationId, call: { is: relWhere } } }),
    prisma.aIAnalysis.count({ where: { ...relWhere, status: "COMPLETED" } }),
    prisma.followUp.count({ where: relWhere }),
  ]);

  const analyzed30 = new Set(analyses60.filter((a) => a.createdAt >= d30).map((a) => a.callId)).size;
  const analyzedPrev = new Set(analyses60.filter((a) => a.createdAt < d30).map((a) => a.callId)).size;

  const statusCounts = toCountMap(statusRows, "status");
  const pipeline = LEAD_STATUS_ORDER.map((status) => ({
    key: status,
    label: labelOf(LEAD_STATUSES, status),
    value: statusCounts[status] ?? 0,
  }));

  const months = monthBuckets(6, now);
  const bucket = (dates) => {
    const map = Object.fromEntries(months.map((m) => [m.key, 0]));
    for (const d of dates) {
      const key = format(d, "yyyy-MM");
      if (key in map) map[key] += 1;
    }
    return map;
  };
  const leadsByMonth = bucket(leadDates.map((l) => l.createdAt));
  const callsByMonth = bucket(callDates.map((c) => c.callDate));
  const analysesByMonth = bucket(analysisDates.map((a) => a.createdAt));
  const followUpsByMonth = bucket(completedFollowUps.map((f) => f.completedAt));

  const outcomeCounts = toCountMap(outcomeRows, "outcome");

  return {
    kpis: {
      totalLeads,
      newLeads: { value: newLeads30, change: percentChange(newLeads30, newLeadsPrev) },
      calls: { value: calls30, change: percentChange(calls30, callsPrev) },
      analyzed: { value: analyzed30, change: percentChange(analyzed30, analyzedPrev) },
      interestedQualified,
      followUpsDue: { value: followUpsDue, overdue: overdueCount },
    },
    pipeline,
    leadsOverTime: months.map((m) => ({ label: m.short, fullLabel: m.label, leads: leadsByMonth[m.key] })),
    callOutcomes: Object.keys(CALL_OUTCOMES)
      .map((key) => ({ key, label: labelOf(CALL_OUTCOMES, key), value: outcomeCounts[key] ?? 0 }))
      .filter((r) => r.value > 0),
    monthlyActivity: months.map((m) => ({
      label: m.short,
      fullLabel: m.label,
      calls: callsByMonth[m.key],
      analyses: analysesByMonth[m.key],
      followUps: followUpsByMonth[m.key],
    })),
    checklist: {
      hasLead: totalLeads > 0,
      hasCall: totalCalls > 0,
      hasTranscript: transcriptCount > 0,
      hasAnalysis: analysisCount > 0,
      hasFollowUp: followUpCount > 0,
    },
    isEmpty: totalLeads === 0,
  };
}

/* ───────────────────────────── analytics page ───────────────────────────── */

/** Resolve the date-range filter into concrete dates. */
export function resolveRange({ range = "30d", from, to }, now = new Date()) {
  if (range === "custom" && from && to) {
    const start = startOfDay(new Date(`${from}T00:00:00`));
    const end = endOfDay(new Date(`${to}T00:00:00`));
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start <= end) {
      return { start, end, range };
    }
  }
  const days = { "7d": 7, "30d": 30, "90d": 90, "12m": 365 }[range] ?? 30;
  return { start: startOfDay(subDays(now, days - 1)), end: endOfDay(now), range: range in { "7d": 1, "30d": 1, "90d": 1, "12m": 1 } ? range : "30d" };
}

/** Time buckets sized to the range: days (≤31), weeks (≤120) or months. */
function timeBuckets(start, end) {
  const days = differenceInCalendarDays(end, start) + 1;
  if (days <= 31) {
    return {
      unit: "day",
      keyOf: (d) => format(d, "yyyy-MM-dd"),
      buckets: eachDayOfInterval({ start, end }).map((d) => ({ key: format(d, "yyyy-MM-dd"), label: format(d, "d MMM") })),
    };
  }
  if (days <= 120) {
    return {
      unit: "week",
      keyOf: (d) => format(startOfWeek(d, { weekStartsOn: 1 }), "yyyy-MM-dd"),
      buckets: eachWeekOfInterval({ start, end }, { weekStartsOn: 1 }).map((d) => ({
        key: format(d, "yyyy-MM-dd"),
        label: `Wk of ${format(d, "d MMM")}`,
      })),
    };
  }
  return {
    unit: "month",
    keyOf: (d) => format(d, "yyyy-MM"),
    buckets: eachMonthOfInterval({ start, end }).map((d) => ({ key: format(d, "yyyy-MM"), label: format(d, "MMM yyyy") })),
  };
}

/** Funnel rank of a status; LOST / FOLLOW_UP_REQUIRED do not imply later stages. */
const FUNNEL_RANK = { NEW: 0, CONTACTED: 1, FOLLOW_UP_REQUIRED: 1, INTERESTED: 2, QUALIFIED: 3, CONVERTED: 4, LOST: 0 };
const FUNNEL_STAGES = ["NEW", "CONTACTED", "INTERESTED", "QUALIFIED", "CONVERTED"];

/**
 * Everything on /analytics. All numbers are computed from the database.
 * @param {{ start: Date, end: Date }} period
 * @param {string|undefined} repId  ADMIN-only rep filter
 */
export async function getAnalytics(user, { start, end }, repId) {
  const rep = isAdmin(user) ? repId : undefined;
  const leadWhere = { ...leadScope(user), createdAt: { gte: start, lte: end }, ...(rep ? { assignedToId: rep } : {}) };
  const callWhere = { ...leadRelationScope(user), callDate: { gte: start, lte: end }, ...(rep ? { createdById: rep } : {}) };
  const analysisWhere = {
    ...leadRelationScope(user),
    status: "COMPLETED",
    createdAt: { gte: start, lte: end },
    ...(rep ? { call: { is: { createdById: rep } } } : {}),
  };
  const followUpWhere = { ...leadRelationScope(user), dueAt: { gte: start, lte: end }, ...(rep ? { assignedToId: rep } : {}) };

  const [leads, statusRows, sourceRows, outcomeRows, languageRows, analyses, followUps, calls, statusActivities, users] =
    await Promise.all([
      prisma.lead.findMany({ where: leadWhere, select: { id: true, createdAt: true, status: true } }),
      prisma.lead.groupBy({ by: ["status"], where: leadWhere, _count: { _all: true } }),
      prisma.lead.groupBy({ by: ["source"], where: leadWhere, _count: { _all: true } }),
      prisma.call.groupBy({ by: ["outcome"], where: callWhere, _count: { _all: true } }),
      prisma.call.groupBy({ by: ["language"], where: callWhere, _count: { _all: true } }),
      prisma.aIAnalysis.findMany({
        where: analysisWhere,
        orderBy: { createdAt: "desc" },
        select: { callId: true, customerIntent: true, leadReadiness: true, objections: true },
      }),
      prisma.followUp.findMany({
        where: followUpWhere,
        select: { status: true, dueAt: true, completedAt: true, assignedToId: true },
      }),
      prisma.call.findMany({ where: callWhere, select: { createdById: true } }),
      prisma.activity.findMany({
        where: {
          ...leadRelationScope(user),
          type: "STATUS_CHANGED",
          createdAt: { gte: start, lte: end },
          ...(rep ? { userId: rep } : {}),
        },
        select: { userId: true, leadId: true, metadata: true },
      }),
      prisma.user.findMany({
        where: { organizationId: user.organizationId, ...(isAdmin(user) ? {} : { id: user.id }) },
        select: { id: true, name: true, isActive: true },
        orderBy: { name: "asc" },
      }),
    ]);

  // 1. Lead growth: new leads per bucket plus the running total within the range.
  const { buckets, keyOf, unit } = timeBuckets(start, end);
  const perBucket = Object.fromEntries(buckets.map((b) => [b.key, 0]));
  for (const l of leads) {
    const key = keyOf(l.createdAt);
    if (key in perBucket) perBucket[key] += 1;
  }
  let running = 0;
  const leadGrowth = buckets.map((b) => {
    running += perBucket[b.key];
    return { label: b.label, newLeads: perBucket[b.key], cumulative: running };
  });

  // 2–4, 9. Simple distributions.
  const statusCounts = toCountMap(statusRows, "status");
  const sourceCounts = toCountMap(sourceRows, "source");
  const outcomeCounts = toCountMap(outcomeRows, "outcome");
  const languageCounts = toCountMap(languageRows, "language");
  const dist = (map, counts) =>
    Object.keys(map)
      .map((key) => ({ key, label: labelOf(map, key), value: counts[key] ?? 0 }))
      .filter((r) => r.value > 0);

  // 5–7. AI analysis aggregates (latest analysis per call only).
  const latest = latestPerCall(analyses);
  const objectionCounts = {};
  const intentCounts = {};
  const readinessCounts = {};
  for (const a of latest) {
    for (const o of Array.isArray(a.objections) ? a.objections : []) {
      const type = o?.type ?? "other";
      objectionCounts[type] = (objectionCounts[type] ?? 0) + 1;
    }
    if (a.customerIntent) intentCounts[a.customerIntent] = (intentCounts[a.customerIntent] ?? 0) + 1;
    if (a.leadReadiness) readinessCounts[a.leadReadiness] = (readinessCounts[a.leadReadiness] ?? 0) + 1;
  }
  const objections = Object.entries(objectionCounts)
    .map(([key, value]) => ({ key, label: key.charAt(0).toUpperCase() + key.slice(1), value }))
    .sort((a, b) => b.value - a.value);
  const intents = Object.entries(intentCounts)
    .map(([key, value]) => ({ key, label: key, value }))
    .sort((a, b) => b.value - a.value);
  const readiness = Object.keys(READINESS)
    .map((key) => ({ key, label: labelOf(READINESS, key), value: readinessCounts[key] ?? 0 }))
    .filter((r) => r.value > 0);

  // 8. Follow-up completion.
  const now = new Date();
  const completion = { onTime: 0, late: 0, overdue: 0, pending: 0 };
  for (const f of followUps) {
    if (f.status === "COMPLETED") {
      if (f.completedAt && f.completedAt <= f.dueAt) completion.onTime += 1;
      else completion.late += 1;
    } else if (f.dueAt < now) completion.overdue += 1;
    else completion.pending += 1;
  }
  const followUpCompletion = [
    { key: "onTime", label: "Completed on time", value: completion.onTime },
    { key: "late", label: "Completed late", value: completion.late },
    { key: "overdue", label: "Overdue", value: completion.overdue },
    { key: "pending", label: "Not yet due", value: completion.pending },
  ];

  // 10. Rep activity.
  const repStats = Object.fromEntries(users.map((u) => [u.id, { calls: 0, followUpsCompleted: 0, converted: 0 }]));
  for (const c of calls) if (repStats[c.createdById]) repStats[c.createdById].calls += 1;
  for (const f of followUps) {
    if (f.status === "COMPLETED" && repStats[f.assignedToId]) repStats[f.assignedToId].followUpsCompleted += 1;
  }
  for (const a of statusActivities) {
    if (a.metadata?.to === "CONVERTED" && repStats[a.userId]) repStats[a.userId].converted += 1;
  }
  const repActivity = users
    .filter((u) => !rep || u.id === rep)
    .map((u) => ({ id: u.id, label: u.name, ...repStats[u.id] }))
    .filter((r) => r.calls + r.followUpsCompleted + r.converted > 0)
    .sort((a, b) => b.calls + b.followUpsCompleted - (a.calls + a.followUpsCompleted));

  // 11. Conversion funnel: highest stage each lead has ever reached
  //     (current status + status history from the activity log).
  const leadIds = new Set(leads.map((l) => l.id));
  const history = leadIds.size
    ? await prisma.activity.findMany({
        where: { organizationId: user.organizationId, type: "STATUS_CHANGED", leadId: { in: [...leadIds] } },
        select: { leadId: true, metadata: true },
      })
    : [];
  const maxRank = Object.fromEntries(leads.map((l) => [l.id, FUNNEL_RANK[l.status] ?? 0]));
  for (const h of history) {
    for (const s of [h.metadata?.from, h.metadata?.to]) {
      if (s && FUNNEL_RANK[s] !== undefined) maxRank[h.leadId] = Math.max(maxRank[h.leadId], FUNNEL_RANK[s]);
    }
  }
  const funnel = FUNNEL_STAGES.map((stage, index) => ({
    key: stage,
    label: labelOf(LEAD_STATUSES, stage),
    value: Object.values(maxRank).filter((r) => r >= index).length,
  }));

  return {
    unit,
    totals: {
      leads: leads.length,
      calls: calls.length,
      analyses: latest.length,
      followUps: followUps.length,
    },
    leadGrowth,
    statusDistribution: LEAD_STATUS_ORDER.map((key) => ({
      key,
      label: labelOf(LEAD_STATUSES, key),
      value: statusCounts[key] ?? 0,
    })).filter((r) => r.value > 0),
    sources: dist(LEAD_SOURCES, sourceCounts).sort((a, b) => b.value - a.value),
    callOutcomes: dist(CALL_OUTCOMES, outcomeCounts),
    objections,
    intents,
    readiness,
    followUpCompletion,
    languages: dist(CALL_LANGUAGES, languageCounts),
    repActivity,
    funnel,
  };
}

/** Flatten the analytics result into CSV rows: section, category, value(s). */
export function analyticsToCsvRows(data) {
  const rows = [];
  const push = (section, list, valueKey = "value") =>
    list.forEach((item) => rows.push({ section, category: item.label, value: item[valueKey] }));
  push("Lead growth (new leads)", data.leadGrowth, "newLeads");
  push("Lead status distribution", data.statusDistribution);
  push("Lead sources", data.sources);
  push("Call outcomes", data.callOutcomes);
  push("Objections (AI)", data.objections);
  push("Customer intent (AI)", data.intents);
  push("Readiness (AI)", data.readiness);
  push("Follow-up completion", data.followUpCompletion);
  push("Call languages", data.languages);
  data.repActivity.forEach((r) => {
    rows.push({ section: "Rep activity – calls", category: r.label, value: r.calls });
    rows.push({ section: "Rep activity – follow-ups completed", category: r.label, value: r.followUpsCompleted });
    rows.push({ section: "Rep activity – leads converted", category: r.label, value: r.converted });
  });
  push("Conversion funnel", data.funnel);
  return rows;
}

