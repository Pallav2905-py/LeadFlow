/**
 * LeadFlow sample data.
 *
 *   npm run seed        create (or re-create) the demo organization with sample data
 *   npm run seed:clear  remove all sample data and the demo organization
 *
 * Every sample record is marked isSample = true and lead names start with
 * "[Sample]". The seed creates NO AI analyses and NO research results: those
 * only come from real Gemini calls and real uploads.
 *
 * Demo accounts (local demo only – change or delete before real use):
 *   admin@leadflow.demo / LeadFlowDemo#2026   (Admin)
 *   rep@leadflow.demo   / LeadFlowDemo#2026   (Sales rep)
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

// Load .env when present (Node ≥ 20.12); existing environment variables win.
try {
  process.loadEnvFile(".env");
} catch {
  /* no .env file – rely on the environment */
}

const prisma = new PrismaClient();

const DEMO_ORG = "[Sample] LeadFlow Demo";
const DEMO_PASSWORD = "LeadFlowDemo#2026";
const DEMO_USERS = [
  { email: "admin@leadflow.demo", name: "Asha Kulkarni", role: "ADMIN" },
  { email: "rep@leadflow.demo", name: "Rohan Mehta", role: "SALES_REP" },
];

/* ───────────── helpers ───────────── */

const DAY = 86_400_000;
const now = Date.now();
const daysAgo = (d, hour = 11, minute = 0) => {
  const date = new Date(now - d * DAY);
  date.setHours(hour, minute, 0, 0);
  return date;
};
const daysAhead = (d, hour = 11) => {
  const date = new Date(now + d * DAY);
  date.setHours(hour, 0, 0, 0);
  return date;
};
const normalizePhone = (phone) => {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return local.length === 10 ? `+91${local}` : null;
};

/* ───────────── sample content ───────────── */

// [name, company, source, status, assignee (admin|rep|null), daysAgoCreated, productInterest, location, phone, email]
const LEADS = [
  ["Priya Sharma", "Sharma Textiles", "REFERRAL", "INTERESTED", "rep", 170, "CRM for 15 sales users", "Surat", "98200 11001", "priya.sharma@example.com"],
  ["Rahul Deshmukh", "Deshmukh Agro Exports", "WEBSITE", "QUALIFIED", "admin", 160, "Inventory + CRM bundle", "Pune", "98200 11002", "rahul.d@example.com"],
  ["Anita Joshi", "Joshi Dental Clinic", "SOCIAL_MEDIA", "CONTACTED", "rep", 150, "Appointment reminders", "Nashik", "98200 11003", null],
  ["Vikram Singh", "Singh Logistics", "COLD_CALL", "LOST", "admin", 140, "Fleet tracking", "Jaipur", "98200 11004", "vikram@example.com"],
  ["Meera Iyer", "Iyer & Co. Chartered Accountants", "EVENT", "CONVERTED", "rep", 132, "Client follow-up automation", "Mumbai", "98200 11005", "meera.iyer@example.com"],
  ["Sanjay Patil", "Patil Hardware", "REFERRAL", "FOLLOW_UP_REQUIRED", "rep", 120, "Billing + CRM", "Kolhapur", "98200 11006", null],
  ["Fatima Shaikh", "Shaikh Fashion House", "WEBSITE", "INTERESTED", null, 110, "WhatsApp follow-ups", "Aurangabad", "98200 11007", "fatima@example.com"],
  ["Arjun Nair", "Nair Software Labs", "EMAIL_CAMPAIGN", "QUALIFIED", "admin", 100, "CRM API integration", "Bengaluru", "98200 11008", "arjun.nair@example.com"],
  ["Kavita Pawar", "Pawar Dairy", "COLD_CALL", "NEW", null, 92, "Distributor management", "Satara", "98200 11009", null],
  ["Deepak Gupta", "Gupta Electronics", "WEBSITE", "CONTACTED", "rep", 85, "Lead tracking for 5 stores", "Delhi", "98200 11010", "deepak.g@example.com"],
  ["Sneha Kulkarni", "Kulkarni Classes", "SOCIAL_MEDIA", "INTERESTED", "rep", 78, "Student enquiry tracking", "Pune", "98200 11011", "sneha.k@example.com"],
  ["Imran Khan", "Khan Travels", "REFERRAL", "CONVERTED", "admin", 70, "Booking enquiries CRM", "Lucknow", "98200 11012", "imran@example.com"],
  ["Pooja Reddy", "Reddy Interiors", "EVENT", "FOLLOW_UP_REQUIRED", null, 64, "Project pipeline", "Hyderabad", "98200 11013", "pooja.reddy@example.com"],
  ["Manoj Jadhav", "Jadhav Builders", "COLD_CALL", "LOST", "rep", 58, "Site visit scheduling", "Thane", "98200 11014", null],
  ["Neha Agarwal", "Agarwal Jewellers", "WEBSITE", "QUALIFIED", "admin", 50, "Customer loyalty follow-ups", "Kolkata", "98200 11015", "neha@example.com"],
  ["Suresh Bhosale", "Bhosale Engineering", "EMAIL_CAMPAIGN", "CONTACTED", "rep", 44, "Quotation tracking", "Nagpur", "98200 11016", "suresh.b@example.com"],
  ["Lakshmi Menon", "Menon Ayurveda", "SOCIAL_MEDIA", "NEW", null, 38, "Online enquiry capture", "Kochi", "98200 11017", "lakshmi@example.com"],
  ["Rakesh Verma", "Verma Pharma Distributors", "REFERRAL", "INTERESTED", "admin", 31, "Field sales CRM", "Indore", "98200 11018", "rakesh.verma@example.com"],
  ["Shruti Gokhale", "Gokhale Events", "EVENT", "CONTACTED", "rep", 25, "Event lead management", "Pune", "98200 11019", null],
  ["Amit Chavan", "Chavan Motors", "WEBSITE", "NEW", "rep", 19, "Test-drive follow-ups", "Sangli", "98200 11020", "amit.chavan@example.com"],
  ["Divya Rao", "Rao Diagnostics", "EMAIL_CAMPAIGN", "INTERESTED", null, 14, "Patient callback tracking", "Mangaluru", "98200 11021", "divya.rao@example.com"],
  ["Ganesh More", "More Farm Equipment", "COLD_CALL", "NEW", null, 9, "Dealer network CRM", "Ahmednagar", "98200 11022", null],
  ["Ritu Malhotra", "Malhotra Boutique", "SOCIAL_MEDIA", "CONTACTED", "admin", 6, "Instagram enquiry tracking", "Chandigarh", "98200 11023", "ritu@example.com"],
  ["Nikhil Shinde", "Shinde Packaging", "WEBSITE", "NEW", "rep", 3, "Order follow-ups", "Pimpri", "98200 11024", "nikhil.shinde@example.com"],
  ["Zoya Ahmed", "Ahmed Perfumes", "REFERRAL", "NEW", null, 1, "Repeat-customer reminders", "Hyderabad", "98200 11025", "zoya@example.com"],
];

const TRANSCRIPTS = {
  ENGLISH_1: `Agent: Good morning, this is Rohan from LeadFlow. Am I speaking with Ms. Iyer?
Customer: Yes, speaking. I filled your form at the CA conference last week.
Agent: Thank you for visiting our stall. You mentioned client follow-ups are a challenge?
Customer: Yes. We have around 400 clients and reminders for GST filings are all on Excel right now. Things slip.
Agent: LeadFlow can schedule follow-ups and show overdue ones every morning. How many people on your team would use it?
Customer: Six people. What does it cost for six users?
Agent: The standard plan is 600 rupees per user per month, billed yearly.
Customer: That is within our budget. Can you show a demo to my partners on Friday?
Agent: Sure, Friday at 4 pm works. I will send an invite.
Customer: Please also send a sample of the reminder report on email.`,
  ENGLISH_2: `Agent: Hello Mr. Singh, this is Asha from LeadFlow, following up on the fleet tracking enquiry.
Customer: Yes, I remember. Honestly we have already signed with another vendor last week.
Agent: I understand. May I ask what made you choose them?
Customer: They were cheaper and they already integrate with our GPS devices.
Agent: That makes sense. Would it be okay if I check back in six months?
Customer: You can, but I don't think we will change soon.
Agent: Thank you for your time, Mr. Singh.`,
  HINDI_1: `Agent: नमस्ते, मैं LeadFlow से रोहन बोल रहा हूँ। क्या मेरी बात दीपक जी से हो रही है?
Customer: हाँ, बोलिए।
Agent: आपने हमारी वेबसाइट पर फॉर्म भरा था, पाँच दुकानों के लिए लीड ट्रैकिंग के बारे में।
Customer: हाँ, हमारी पाँच दुकानें हैं और ग्राहकों का फॉलो-अप ठीक से नहीं होता।
Agent: क्या आप अभी कोई सॉफ्टवेयर इस्तेमाल कर रहे हैं?
Customer: नहीं, सब रजिस्टर में लिखते हैं। लेकिन कीमत कितनी होगी? बजट थोड़ा कम है।
Agent: पाँच यूज़र के लिए लगभग तीन हज़ार रुपये महीना होगा।
Customer: थोड़ा ज़्यादा है। मुझे अपने भाई से बात करनी पड़ेगी, वो भी पार्टनर हैं।
Agent: ठीक है, मैं अगले हफ़्ते फिर कॉल करूँ?
Customer: हाँ, सोमवार को कॉल कर लीजिए।`,
  HINDI_2: `Agent: नमस्ते राकेश जी, मैं आशा बोल रही हूँ LeadFlow से।
Customer: हाँ आशा जी, नमस्ते।
Agent: पिछली बार आपने फ़ील्ड सेल्स टीम के लिए CRM के बारे में पूछा था।
Customer: हाँ, हमारे बीस मेडिकल रिप्रेज़ेंटेटिव हैं। उनकी डेली विज़िट रिपोर्ट चाहिए।
Agent: LeadFlow में हर कॉल और फॉलो-अप का रिकॉर्ड रहता है।
Customer: क्या यह मोबाइल पर चलेगा? हमारे लोग ज़्यादातर फ़ील्ड में रहते हैं।
Agent: हाँ, यह मोबाइल ब्राउज़र में चलता है।
Customer: ठीक है। डेमो दिखा दीजिए, फिर हम तय करेंगे।`,
  MARATHI_1: `Agent: नमस्कार, मी LeadFlow कडून रोहन बोलतोय. संजय पाटील बोलताय का?
Customer: हो, बोला.
Agent: तुम्हाला बिलिंग आणि CRM बद्दल माहिती हवी होती.
Customer: हो. आमच्या दुकानात रोज खूप ग्राहक येतात, पण उधारीचा पाठपुरावा होत नाही.
Agent: LeadFlow मध्ये प्रत्येक ग्राहकासाठी फॉलो-अप लावता येतो.
Customer: पण आमचे कर्मचारी जास्त शिकलेले नाहीत, वापरायला सोपं आहे का?
Agent: हो, आणि आम्ही प्रशिक्षण पण देतो.
Customer: ठीक आहे, पुढच्या आठवड्यात दुकानात येऊन दाखवा.`,
  MARATHI_2: `Agent: नमस्कार स्नेहा ताई, मी LeadFlow मधून आशा बोलतेय.
Customer: नमस्कार, बोला.
Agent: तुमच्या क्लासेससाठी विद्यार्थ्यांच्या चौकशी ट्रॅक करायच्या होत्या ना?
Customer: हो, ॲडमिशनच्या वेळी रोज पन्नास साठ फोन येतात.
Agent: प्रत्येक चौकशी LeadFlow मध्ये नोंदवता येईल आणि आठवण पण येईल.
Customer: किंमत किती आहे? आणि मराठीत रिपोर्ट मिळेल का?
Agent: तीन युजरसाठी अठराशे रुपये महिना. रिपोर्ट सध्या इंग्रजीत आहेत.
Customer: ठीक आहे, मला कोटेशन ईमेल करा.`,
  HINDI_ENGLISH_1: `Agent: Hello Priya ji, main Rohan bol raha hoon LeadFlow se.
Customer: Haan Rohan, boliye.
Agent: Aapne referral ke through enquiry ki thi, 15 sales users ke liye CRM.
Customer: Haan, actually humari team abhi WhatsApp pe hi leads track karti hai, bahut confusion hota hai.
Agent: LeadFlow mein har lead ka status aur follow-up date clearly dikhta hai.
Customer: Achha. Pricing kya hai? Zoho wale ne humein discount offer kiya hai.
Agent: 15 users ke liye yearly plan pe hum 10 percent discount de sakte hain.
Customer: Okay, that sounds reasonable. Lekin mujhe demo chahiye apni team ke saath.
Agent: Thursday ko demo rakh lete hain?
Customer: Thursday works. Please send details on email.`,
  HINDI_ENGLISH_2: `Agent: Hi Rahul ji, Asha here from LeadFlow. Kal aapne quotation maanga tha.
Customer: Haan Asha, quotation mil gaya. Inventory aur CRM bundle ka price theek hai.
Agent: Great. Koi aur question hai?
Customer: Haan, data migration ka kya hoga? Humare paas 3000 customers ka Excel data hai.
Agent: Excel import ho jaata hai, hum help bhi karenge.
Customer: Perfect. Main director se approval leke next week confirm karta hoon.
Agent: Sure, main Tuesday ko follow up karti hoon.`,
};

// [leadIndex, daysAgo, durationSec, direction, language, outcome, notes, transcriptKey?, by]
const CALLS = [
  [0, 160, 420, "OUTBOUND", "HINDI_ENGLISH", "CONNECTED_INTERESTED", "Referral from Mehta & Sons. Wants demo.", "HINDI_ENGLISH_1", "rep"],
  [0, 150, 180, "OUTBOUND", "HINDI_ENGLISH", "CALLBACK_REQUESTED", "Busy, asked to call next week.", null, "rep"],
  [1, 155, 360, "OUTBOUND", "HINDI_ENGLISH", "CONNECTED_INTERESTED", "Sent quotation for bundle.", "HINDI_ENGLISH_2", "admin"],
  [1, 120, 240, "INBOUND", "ENGLISH", "CONNECTED_INTERESTED", "Asked about data migration again.", null, "admin"],
  [2, 145, 60, "OUTBOUND", "MARATHI", "NO_ANSWER", null, null, "rep"],
  [2, 140, 200, "OUTBOUND", "MARATHI", "CALLBACK_REQUESTED", "Clinic hours – call after 7 pm.", null, "rep"],
  [3, 135, 150, "OUTBOUND", "ENGLISH", "CONNECTED_NOT_INTERESTED", "Signed with competitor.", "ENGLISH_2", "admin"],
  [4, 128, 480, "OUTBOUND", "ENGLISH", "CONNECTED_INTERESTED", "Met at CA conference. Demo Friday.", "ENGLISH_1", "rep"],
  [4, 120, 300, "OUTBOUND", "ENGLISH", "CONNECTED_INTERESTED", "Demo done with partners.", null, "rep"],
  [5, 115, 330, "OUTBOUND", "MARATHI", "CONNECTED_INTERESTED", "Wants in-store demo.", "MARATHI_1", "rep"],
  [6, 105, 0, "OUTBOUND", "HINDI", "WRONG_NUMBER", "Number belongs to someone else; email sent.", null, "admin"],
  [7, 95, 540, "INBOUND", "ENGLISH", "CONNECTED_INTERESTED", "Technical questions about API.", null, "admin"],
  [9, 80, 390, "OUTBOUND", "HINDI", "CALLBACK_REQUESTED", "Needs to talk to brother (partner).", "HINDI_1", "rep"],
  [10, 72, 300, "OUTBOUND", "MARATHI", "CONNECTED_INTERESTED", "Wants quotation by email.", "MARATHI_2", "rep"],
  [11, 66, 420, "OUTBOUND", "HINDI", "CONNECTED_INTERESTED", "Agreed to annual plan.", null, "admin"],
  [12, 60, 90, "OUTBOUND", "ENGLISH", "VOICEMAIL", "Left voicemail.", null, "rep"],
  [13, 55, 210, "OUTBOUND", "MARATHI", "CONNECTED_NOT_INTERESTED", "Budget frozen this year.", null, "rep"],
  [14, 45, 360, "OUTBOUND", "HINDI_ENGLISH", "CONNECTED_INTERESTED", "Loyalty follow-ups for 2 showrooms.", null, "admin"],
  [15, 40, 120, "OUTBOUND", "MARATHI_ENGLISH", "CALLBACK_REQUESTED", "Call back after month-end.", null, "rep"],
  [17, 28, 450, "OUTBOUND", "HINDI", "CONNECTED_INTERESTED", "20 field reps; needs mobile access.", "HINDI_2", "admin"],
  [18, 22, 150, "INBOUND", "MARATHI_ENGLISH", "CONNECTED_INTERESTED", "Event season enquiry.", null, "rep"],
  [20, 12, 270, "OUTBOUND", "ENGLISH", "CONNECTED_INTERESTED", "Interested in callback tracking.", null, "admin"],
  [22, 5, 60, "OUTBOUND", "HINDI_ENGLISH", "NO_ANSWER", null, null, "admin"],
  [22, 4, 240, "OUTBOUND", "HINDI_ENGLISH", "CONNECTED_INTERESTED", "Instagram enquiries, 2 staff.", null, "admin"],
];

// [leadIndex, dueInDays (negative = past), type, priority, notes, completed: null | "onTime" | "late", by]
const FOLLOW_UPS = [
  [0, 1, "MEETING", "HIGH", "Demo with Priya's sales team", null, "rep"],
  [1, 2, "CALL", "HIGH", "Confirm director approval", null, "admin"],
  [2, -3, "CALL", "MEDIUM", "Call after 7 pm", null, "rep"],
  [5, 0, "MEETING", "MEDIUM", "In-store demo at Patil Hardware", null, "rep"],
  [6, 4, "EMAIL", "LOW", "Send product brochure", null, "admin"],
  [7, -10, "EMAIL", "HIGH", "Send API documentation", "late", "admin"],
  [9, -1, "CALL", "MEDIUM", "Follow up after partner discussion", null, "rep"],
  [10, 0, "EMAIL", "MEDIUM", "Send quotation for 3 users", null, "rep"],
  [12, -5, "WHATSAPP", "LOW", "Share case study", null, "rep"],
  [14, 6, "CALL", "MEDIUM", "Discuss showroom rollout", null, "admin"],
  [15, 9, "CALL", "LOW", "Call after month-end", null, "rep"],
  [17, 3, "MEETING", "HIGH", "Demo for field sales head", null, "admin"],
  [18, 12, "CALL", "LOW", "Check event calendar", null, "rep"],
  [20, 1, "EMAIL", "MEDIUM", "Send pricing for diagnostics", null, "admin"],
  [4, -118, "MEETING", "HIGH", "Partner demo", "onTime", "rep"],
  [11, -62, "CALL", "HIGH", "Close annual plan", "onTime", "admin"],
  [1, -110, "EMAIL", "MEDIUM", "Send quotation", "onTime", "admin"],
  [3, -130, "CALL", "LOW", "Check decision", "late", "admin"],
  [13, -50, "CALL", "LOW", "Budget check", "onTime", "rep"],
  [16, -2, "CALL", "MEDIUM", "First call to new lead", null, "admin"],
];

// Status history so the conversion funnel reflects real transitions.
const STATUS_PATH = {
  NEW: [],
  CONTACTED: ["CONTACTED"],
  INTERESTED: ["CONTACTED", "INTERESTED"],
  QUALIFIED: ["CONTACTED", "INTERESTED", "QUALIFIED"],
  FOLLOW_UP_REQUIRED: ["CONTACTED", "INTERESTED", "FOLLOW_UP_REQUIRED"],
  CONVERTED: ["CONTACTED", "INTERESTED", "QUALIFIED", "CONVERTED"],
  LOST: ["CONTACTED", "LOST"],
};

/* ───────────── clear ───────────── */

async function clearSampleData() {
  const sampleOrgs = await prisma.organization.findMany({ where: { isSample: true }, select: { id: true } });
  const orgIds = sampleOrgs.map((o) => o.id);
  const sampleLeads = await prisma.lead.findMany({ where: { OR: [{ isSample: true }, { organizationId: { in: orgIds } }] }, select: { id: true } });
  const leadIds = sampleLeads.map((l) => l.id);
  const calls = await prisma.call.findMany({ where: { leadId: { in: leadIds } }, select: { id: true } });
  const callIds = calls.map((c) => c.id);

  await prisma.activity.deleteMany({ where: { OR: [{ leadId: { in: leadIds } }, { organizationId: { in: orgIds } }] } });
  await prisma.followUp.deleteMany({ where: { OR: [{ leadId: { in: leadIds } }, { organizationId: { in: orgIds } }] } });
  await prisma.leadScore.deleteMany({ where: { OR: [{ leadId: { in: leadIds } }, { organizationId: { in: orgIds } }] } });
  await prisma.aIAnalysis.deleteMany({ where: { OR: [{ leadId: { in: leadIds } }, { organizationId: { in: orgIds } }] } });
  await prisma.transcript.deleteMany({ where: { OR: [{ callId: { in: callIds } }, { organizationId: { in: orgIds } }] } });
  await prisma.call.deleteMany({ where: { OR: [{ id: { in: callIds } }, { organizationId: { in: orgIds } }] } });
  await prisma.lead.deleteMany({ where: { id: { in: leadIds } } });
  await prisma.researchResult.deleteMany({ where: { organizationId: { in: orgIds } } });
  await prisma.researchExperiment.deleteMany({ where: { organizationId: { in: orgIds } } });
  await prisma.user.deleteMany({ where: { organizationId: { in: orgIds } } });
  await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  return { organizations: orgIds.length, leads: leadIds.length, calls: callIds.length };
}

/* ───────────── seed ───────────── */

async function seed() {
  const taken = await prisma.user.findMany({
    where: { email: { in: DEMO_USERS.map((u) => u.email) } },
    select: { email: true, organization: { select: { isSample: true } } },
  });
  const foreign = taken.filter((u) => !u.organization?.isSample);
  if (foreign.length) {
    throw new Error(`The demo email ${foreign[0].email} belongs to a real organization. Nothing was changed.`);
  }
  await clearSampleData();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const org = await prisma.organization.create({ data: { name: DEMO_ORG, isSample: true } });
  const users = {};
  for (const u of DEMO_USERS) {
    const created = await prisma.user.create({
      data: { organizationId: org.id, name: u.name, email: u.email, role: u.role, passwordHash, createdAt: daysAgo(180) },
    });
    users[u.role === "ADMIN" ? "admin" : "rep"] = created;
  }
  const activities = [];
  const activity = (leadId, userKey, type, description, createdAt, metadata) =>
    activities.push({ organizationId: org.id, leadId, userId: users[userKey].id, type, description, createdAt, ...(metadata ? { metadata } : {}) });

  // Leads + creation and status-history activities.
  const leads = [];
  for (const [name, company, source, status, assignee, created, productInterest, location, phone, email] of LEADS) {
    const createdAt = daysAgo(created, 10);
    const creator = assignee ?? "admin";
    const lead = await prisma.lead.create({
      data: {
        organizationId: org.id,
        name: `[Sample] ${name}`,
        company,
        source,
        status,
        assignedToId: assignee ? users[assignee].id : null,
        productInterest,
        location,
        phone: `+91 ${phone}`,
        phoneNormalized: normalizePhone(phone),
        email,
        createdById: users[creator].id,
        isSample: true,
        createdAt,
      },
    });
    leads.push(lead);
    activity(lead.id, creator, "LEAD_CREATED", `Lead created by ${users[creator].name}`, createdAt);
    let previous = "NEW";
    const path = STATUS_PATH[status];
    path.forEach((next, i) => {
      const at = new Date(createdAt.getTime() + ((i + 1) * Math.max(1, created - 1) * DAY) / (path.length + 1));
      activity(lead.id, creator, "STATUS_CHANGED", `Status changed from ${previous} to ${next}`, at, { from: previous, to: next });
      previous = next;
    });
  }

  // Calls (+ transcripts for some). No recordings: audio files are not generated.
  let callNumber = 1000;
  const lastContact = {};
  for (const [leadIndex, ago, duration, direction, language, outcome, notes, transcriptKey, by] of CALLS) {
    const lead = leads[leadIndex];
    callNumber += 1;
    const callDate = daysAgo(ago, 12, 30);
    const call = await prisma.call.create({
      data: {
        organizationId: org.id,
        leadId: lead.id,
        callNumber,
        createdById: users[by].id,
        callDate,
        durationSeconds: duration || null,
        direction,
        language,
        outcome,
        notes,
        participants: [],
        consentObtained: Boolean(transcriptKey),
        consentNote: transcriptKey ? "Verbal consent at the start of the call (sample data)." : null,
        consentConfirmedById: transcriptKey ? users[by].id : null,
        consentConfirmedAt: transcriptKey ? callDate : null,
        transcriptStatus: transcriptKey ? "COMPLETED" : "NONE",
        analysisStatus: "NOT_ANALYZED",
        isSample: true,
        createdAt: callDate,
      },
    });
    activity(lead.id, by, "CALL_LOGGED", `CL-${callNumber} logged · ${outcome.replaceAll("_", " ").toLowerCase()}`, callDate, { callId: call.id });
    if (transcriptKey) {
      const languageLabel = { ENGLISH: "English", HINDI: "Hindi", MARATHI: "Marathi", HINDI_ENGLISH: "Hindi-English" }[transcriptKey.replace(/_\d$/, "")];
      await prisma.transcript.create({
        data: { callId: call.id, organizationId: org.id, text: TRANSCRIPTS[transcriptKey], language: languageLabel, source: "MANUAL", warnings: [], createdAt: callDate },
      });
      activity(lead.id, by, "TRANSCRIPT_ADDED", `Transcript added to CL-${callNumber}`, new Date(callDate.getTime() + 600_000), { callId: call.id });
    }
    if (!lastContact[lead.id] || lastContact[lead.id] < callDate) lastContact[lead.id] = callDate;
  }
  await prisma.organization.update({ where: { id: org.id }, data: { callCounter: callNumber } });
  for (const [leadId, date] of Object.entries(lastContact)) {
    await prisma.lead.update({ where: { id: leadId }, data: { lastContactedAt: date } });
  }

  // Follow-ups.
  for (const [leadIndex, due, type, priority, notes, completed, by] of FOLLOW_UPS) {
    const lead = leads[leadIndex];
    const dueAt = due >= 0 ? daysAhead(due, due === 0 ? 18 : 11) : daysAgo(-due, 11);
    const completedAt = completed === "onTime" ? new Date(dueAt.getTime() - 3_600_000) : completed === "late" ? new Date(dueAt.getTime() + 2 * DAY) : null;
    const createdAt = new Date(Math.min(dueAt.getTime(), now) - 2 * DAY);
    await prisma.followUp.create({
      data: {
        organizationId: org.id,
        leadId: lead.id,
        assignedToId: users[by].id,
        createdById: users[by].id,
        dueAt,
        type,
        priority,
        notes,
        status: completed ? "COMPLETED" : "PENDING",
        completedAt,
        completionNote: completed ? "Done (sample data)." : null,
        isSample: true,
        createdAt,
      },
    });
    activity(lead.id, by, "FOLLOW_UP_CREATED", `${type.toLowerCase()} follow-up scheduled`, createdAt);
    if (completedAt) activity(lead.id, by, "FOLLOW_UP_COMPLETED", `${type.toLowerCase()} follow-up completed`, completedAt, { note: "Done (sample data)." });
  }

  await prisma.activity.createMany({ data: activities });
  return { leads: leads.length, calls: CALLS.length, transcripts: Object.keys(TRANSCRIPTS).length, followUps: FOLLOW_UPS.length };
}

/* ───────────── main ───────────── */

const clearOnly = process.argv.includes("--clear");
try {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set. Add it to .env first.");
  if (clearOnly) {
    const result = await clearSampleData();
    console.log(`Removed sample data: ${result.organizations} organization(s), ${result.leads} lead(s), ${result.calls} call(s).`);
  } else {
    const result = await seed();
    console.log(`Sample data created: ${result.leads} leads, ${result.calls} calls, ${result.transcripts} transcripts, ${result.followUps} follow-ups.`);
    console.log("Sign in with admin@leadflow.demo or rep@leadflow.demo (password in README). No AI analyses were created.");
  }
} catch (error) {
  console.error(`Seed failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
