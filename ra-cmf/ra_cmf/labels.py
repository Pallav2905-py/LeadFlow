"""Label sets shared with LeadFlow (src/constants/index.js). Keep them in sync."""

INTENTS = [
    "Product Inquiry",
    "Interested",
    "Price Comparison",
    "Purchase Consideration",
    "Not Interested",
    "Requires More Information",
    "Unclear",
]

OBJECTIONS = ["price", "budget", "trust", "feature", "timing", "competitor", "authority", "other"]

ENGAGEMENT_CUES = [
    "asked_questions",
    "requested_demo",
    "requested_pricing",
    "committed_next_step",
    "hesitation",
    "disengaged",
]

READINESS = ["High", "Medium", "Low", "Insufficient Information"]
READINESS_ENUM = {"High": "HIGH", "Medium": "MEDIUM", "Low": "LOW", "Insufficient Information": "INSUFFICIENT_INFORMATION"}

LEAD_STATUSES = ["NEW", "CONTACTED", "INTERESTED", "QUALIFIED", "FOLLOW_UP_REQUIRED", "CONVERTED", "LOST"]
CALL_LANGUAGES = ["ENGLISH", "HINDI", "MARATHI", "HINDI_ENGLISH", "MARATHI_ENGLISH", "UNKNOWN"]

# Language codes used for per-language evaluation.
LANG_CODES = ["en", "hi", "mr", "hi-en", "mr-en"]
LANG_TO_CALL_LANGUAGE = {"en": "ENGLISH", "hi": "HINDI", "mr": "MARATHI", "hi-en": "HINDI_ENGLISH", "mr-en": "MARATHI_ENGLISH"}
