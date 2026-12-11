"""
Text tokenisation (hashed sub-word features for a fastText-style multilingual
encoder), conversation-context features, language identification and the raw
reliability signals R fed to the reliability estimator.
"""

from __future__ import annotations

import math
import re
import unicodedata
import zlib

import numpy as np

from .labels import CALL_LANGUAGES, LEAD_STATUSES

BUCKETS = 1 << 17
MAX_TOKENS = 6000
_SPLIT = re.compile(r"[^\s.,!?।॥;:\"'()\[\]…\-–—/]+")
_DEVANAGARI = re.compile(r"[ऀ-ॿ]")
_LATIN = re.compile(r"[A-Za-z]")

MARKERS = {
    "hi": "है हैं था नहीं क्या हम मैं आप का की के में से भेज कीजिए दीजिए रहा रही लगता चाहिए hai hain nahi kya hum main aap mein se kijiye dijiye raha rahi lagta chahiye ka ki ke".split(),
    "mr": "आहे आहेत नाही आम्ही मी तुम्ही ला चा ची चे मध्ये पाठवा करा होतं वाटतं हवं बोला सांगा ahe ahet amhi mi tumhi la cha chi madhe pathva kara hota vatata hava bola sanga".split(),
    "en": "the is are we you and to for of it this can please what how our need would will not".split(),
}
_MARKER_SETS = {k: set(v) for k, v in MARKERS.items()}


def normalize(text: str) -> str:
    return unicodedata.normalize("NFC", text or "").lower()


def split_turns(text: str):
    """[(speaker, utterance)] with speaker in {a, c, u} (agent, customer, unknown)."""
    turns = []
    for line in normalize(text).splitlines():
        line = line.strip()
        if not line:
            continue
        m = re.match(r"^(agent|customer|client|sales rep|sales|rep|सेल्स|ग्राहक)\s*:\s*(.*)$", line)
        if m:
            turns.append(("c" if m.group(1) in ("customer", "client", "ग्राहक") else "a", m.group(2)))
        else:
            turns.append(("u", line))
    return turns


def words(utterance: str):
    return _SPLIT.findall(utterance)


def _h(s: str) -> int:
    return zlib.crc32(s.encode("utf-8")) % BUCKETS


def token_ids(text: str) -> list[int]:
    """Hashed word, speaker-word, bigram and character n-gram features."""
    ids = []
    for speaker, utt in split_turns(text):
        ws = words(utt)
        for i, w in enumerate(ws):
            ids.append(_h("w:" + w))
            ids.append(_h(speaker + ":" + w))
            if i:
                ids.append(_h("b:" + ws[i - 1] + " " + w))
            padded = f"<{w}>"
            for n in (3, 4):
                for j in range(len(padded) - n + 1):
                    ids.append(_h(f"c{n}:" + padded[j : j + n]))
        if len(ids) >= MAX_TOKENS:
            break
    return ids[:MAX_TOKENS] or [_h("<empty>")]


def detect_language(text: str):
    """Script + marker-word language ID. Returns (code, confidence, probs)."""
    t = normalize(text)
    dev = len(_DEVANAGARI.findall(t))
    lat = len(_LATIN.findall(t))
    ws = words(t)
    counts = {k: sum(w in s for w in ws) for k, s in _MARKER_SETS.items()}
    total = sum(counts.values())
    if total == 0 and dev + lat == 0:
        return "unknown", 0.0, {"en": 1 / 3, "hi": 1 / 3, "mr": 1 / 3}
    logits = {k: math.log(1 + v) for k, v in counts.items()}
    exp = {k: math.exp(2 * v) for k, v in logits.items()}
    z = sum(exp.values())
    probs = {k: v / z for k, v in exp.items()}
    script_latin = lat / max(1, dev + lat)
    indic = "mr" if probs["mr"] > probs["hi"] else "hi"
    english_words = counts["en"] / max(1, total)
    if dev == 0 and counts["hi"] + counts["mr"] == 0:
        code = "en"
    elif (dev > 0 and script_latin > 0.12) or (dev == 0 and english_words > 0.25):
        code = f"{indic}-en"
    elif dev > 0:
        code = indic
    else:
        code = f"{indic}-en"
    conf = max(probs.values()) * (0.6 + 0.4 * min(1.0, total / 15))
    return code, float(conf), probs


def text_signals(text: str, asr_confidence, vocab: set | None):
    turns = split_turns(text)
    all_words = [w for _, u in turns for w in words(u)]
    n = len(all_words)
    inaudible = sum(w in ("inaudible", "unclear", "crosstalk") for w in all_words)
    labelled = sum(s != "u" for s, _ in turns) / max(1, len(turns))
    oov = (sum(w not in vocab for w in all_words) / max(1, n)) if vocab else 0.0
    return {
        "asr_confidence": None if asr_confidence is None else float(asr_confidence),
        "words": n,
        "turns": len(turns),
        "inaudible_ratio": inaudible / max(1, n),
        "speaker_labelled": labelled,
        "oov_rate": oov,
        "customer_share": sum(s == "c" for s, _ in turns) / max(1, len(turns)),
    }


CONTEXT_DIM = len(LEAD_STATUSES) + 1 + 2 + 2 + len(CALL_LANGUAGES) + 1 + 3


def context_vector(context: dict, sig: dict) -> np.ndarray:
    v = []
    status = (context or {}).get("lead_status")
    v += [float(status == s) for s in LEAD_STATUSES] + [float(status not in LEAD_STATUSES)]
    prev = (context or {}).get("previous_calls")
    v += [math.log1p(prev) / 2 if prev is not None else 0.0, float(prev is None)]
    dur = (context or {}).get("call_duration_seconds")
    v += [math.log1p(dur) / 6 if dur is not None else 0.0, float(dur is None)]
    lang = (context or {}).get("call_language")
    v += [float(lang == s) for s in CALL_LANGUAGES] + [float(lang not in CALL_LANGUAGES)]
    v += [min(sig["turns"], 40) / 40, min(sig["words"], 600) / 600, sig["customer_share"]]
    return np.array(v, dtype=np.float32)


LANG_MATCH = {"en": "ENGLISH", "hi": "HINDI", "mr": "MARATHI", "hi-en": "HINDI_ENGLISH", "mr-en": "MARATHI_ENGLISH"}
R_NAMES = [
    "audio_present", "snr_norm", "clipping", "speech_ratio",
    "asr_conf", "asr_missing", "inaudible", "speaker_labelled", "length", "oov_rate",
    "lid_conf", "script_mixed",
    "context_present", "language_matches_metadata",
]
R_DIM = len(R_NAMES)


def reliability_inputs(audio_quality: dict | None, sig: dict, lid: tuple, context: dict) -> np.ndarray:
    code, conf, _ = lid
    ctx = context or {}
    present = sum(ctx.get(k) is not None for k in ("lead_status", "previous_calls", "call_duration_seconds", "call_language")) / 4
    aq = audio_quality or {}
    return np.array(
        [
            float(audio_quality is not None),
            min(1.0, max(0.0, (aq.get("snr_db", 0) + 5) / 45)) if audio_quality else 0.0,
            min(1.0, aq.get("clipping", 0) * 20) if audio_quality else 0.0,
            aq.get("speech_ratio", 0) if audio_quality else 0.0,
            sig["asr_confidence"] if sig["asr_confidence"] is not None else 0.0,
            float(sig["asr_confidence"] is None),
            min(1.0, sig["inaudible_ratio"] * 10),
            sig["speaker_labelled"],
            min(sig["words"], 300) / 300,
            sig["oov_rate"],
            conf,
            float(code.endswith("-en")),
            present,
            float(LANG_MATCH.get(code) == ctx.get("call_language")),
        ],
        dtype=np.float32,
    )
