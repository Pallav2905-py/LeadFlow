"""
Train the RA-CMF prototype and the comparison models, evaluate them, and write:

  artifacts/ra_cmf.pt                 weights of the proposed model
  artifacts/meta.json                 version, normalisation stats, vocabulary, calibration
  artifacts/evaluation-results.json   metrics in LeadFlow's results format (docs/research-results-template.json)

Everything is trained on SYNTHETIC conversations (see synth.py) and audio
crops of the sample recordings; the metrics describe that synthetic test set,
not real customer calls.

Usage:  python -m ra_cmf.train [--fast]
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import random
import time
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .audio import N_AUDIO_FEATURES, augmented_bank, decode
from .features import CONTEXT_DIM, R_DIM, split_turns, words
from .labels import ENGAGEMENT_CUES, INTENTS, LANG_CODES, OBJECTIONS, READINESS
from .model import RACMF, VARIANTS
from .pipeline import REVIEW_THRESHOLD, collate, encode, uncertainty
from .synth import generate

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "artifacts"
REPO = ROOT.parent
MODEL_VERSION = "ra-cmf-0.1.0-synthetic"
EXPERIMENT_KEYS = {
    "text_only": "text_only_baseline",
    "audio_only": "audio_only_baseline",
    "concat_fusion": "multimodal_fusion_baseline",
    "ra_cmf": "ra_cmf",
    "no_reliability": "ablation_no_reliability",
    "no_context": "ablation_no_context",
}


def build_items(samples, bank_feats, bank_rel, vocab, a_mean, a_std, rng, audio_missing_p=0.25):
    order = np.argsort(bank_rel)
    sorted_rel = bank_rel[order]
    items = []
    for s in samples:
        feat, a_rel = None, 0.0
        if rng.random() > audio_missing_p:
            # Noisy audio tends to come with a worse transcript: pick a crop whose quality is near the text's.
            target = min(1.0, max(0.0, s.reliability_target["text"] + rng.gauss(0, 0.15)))
            j = order[min(len(order) - 1, int(np.searchsorted(sorted_rel, target)))]
            feat, a_rel = bank_feats[j], float(bank_rel[j])
        it = encode(s.text, s.asr_confidence, feat, s.context, vocab, a_mean, a_std)
        it.update(
            y_intent=s.intent,
            y_obj=s.objections,
            y_cues=s.cues,
            y_ready=s.readiness,
            y_score=s.readiness_score,
            y_rel=[a_rel, s.reliability_target["text"], s.reliability_target["context"], s.reliability_target["language_id"]],
            lang=s.lang,
        )
        items.append(it)
    return items


def targets(batch):
    return (
        torch.tensor([b["y_intent"] for b in batch]),
        torch.tensor([b["y_obj"] for b in batch]),
        torch.tensor([b["y_cues"] for b in batch]),
        torch.tensor([b["y_ready"] for b in batch]),
        torch.tensor([b["y_score"] for b in batch], dtype=torch.float32),
        torch.tensor([b["y_rel"] for b in batch], dtype=torch.float32),
    )


def loss_fn(out, tg, present, uses_rel):
    yi, yo, yc, yr, ys, yrel = tg
    bce = nn.functional.binary_cross_entropy_with_logits
    loss = (
        nn.functional.cross_entropy(out["intent"], yi)
        + bce(out["objections"], yo)
        + bce(out["cues"], yc)
        + nn.functional.cross_entropy(out["readiness"], yr)
        + nn.functional.mse_loss(torch.sigmoid(out["score"]), ys)
    )
    if uses_rel:
        err = (out["reliability"] - yrel) ** 2
        err[:, 0] = err[:, 0] * present  # no audio -> no audio-reliability target
        loss = loss + err.mean()
    return loss


@torch.no_grad()
def predict(model, items, bs=256):
    model.eval()
    outs = {k: [] for k in ("intent", "objections", "cues", "readiness", "score", "reliability", "alpha")}
    for i in range(0, len(items), bs):
        out = model(*collate(items[i : i + bs]))
        for k in outs:
            if out[k] is not None:
                outs[k].append(out[k])
    return {k: torch.cat(v) for k, v in outs.items() if v}


def train_variant(variant, train, val, epochs, seed=0):
    torch.manual_seed(seed)
    model = RACMF(N_AUDIO_FEATURES, CONTEXT_DIM, R_DIM, variant=variant)
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=1e-5)
    best, best_state = 1e9, None
    rng = random.Random(seed)
    for ep in range(epochs):
        model.train()
        idx = list(range(len(train)))
        rng.shuffle(idx)
        for i in range(0, len(idx), 64):
            batch = [train[j] for j in idx[i : i + 64]]
            x = collate(batch)
            out = model(*x)
            loss = loss_fn(out, targets(batch), x[3], model.uses_reliability)
            opt.zero_grad()
            loss.backward()
            opt.step()
        model.eval()
        with torch.no_grad():
            vl = 0.0
            for i in range(0, len(val), 256):
                batch = val[i : i + 256]
                x = collate(batch)
                # Same selection criterion for every variant: task loss only (no reliability auxiliary term).
                vl += loss_fn(model(*x), targets(batch), x[3], False).item() * len(batch)
            vl /= len(val)
        if vl < best:
            best, best_state = vl, {k: v.clone() for k, v in model.state_dict().items()}
        print(f"  [{variant}] epoch {ep + 1}/{epochs} val_loss={vl:.4f}", flush=True)
    model.load_state_dict(best_state)
    return model


def fit_temperature(logits, y):
    best_t, best_nll = 1.0, 1e9
    for t in np.arange(0.5, 3.01, 0.05):
        nll = nn.functional.cross_entropy(logits / t, y).item()
        if nll < best_nll:
            best_t, best_nll = float(t), nll
    return best_t


def prf(y, p, k):
    cm = np.zeros((k, k), dtype=int)
    for a, b in zip(y, p):
        cm[a, b] += 1
    precs, recs, f1s = [], [], []
    for c in range(k):
        tp = cm[c, c]
        if cm[c].sum() == 0 and cm[:, c].sum() == 0:
            continue
        pr = tp / cm[:, c].sum() if cm[:, c].sum() else 0.0
        rc = tp / cm[c].sum() if cm[c].sum() else 0.0
        precs.append(pr)
        recs.append(rc)
        f1s.append(2 * pr * rc / (pr + rc) if pr + rc else 0.0)
    return float(np.mean(f1s)), float(np.mean(precs)), float(np.mean(recs)), cm


def ece(probs, y, bins=15):
    conf = probs.max(1)
    pred = probs.argmax(1)
    e = 0.0
    for lo in np.linspace(0, 1, bins, endpoint=False):
        m = (conf > lo) & (conf <= lo + 1 / bins)
        if m.any():
            e += m.mean() * abs((pred[m] == y[m]).mean() - conf[m].mean())
    return float(e)


def evaluate(model, items, temperature, variant):
    out = predict(model, items)
    probs = torch.softmax(out["readiness"] / temperature, 1).numpy()
    y = np.array([it["y_ready"] for it in items])
    pred = probs.argmax(1)
    f1, p, r, cm = prf(y, pred, len(READINESS))
    onehot = np.eye(len(READINESS))[y]
    brier = float(((probs - onehot) ** 2).sum(1).mean() / 2)
    rel_text = out["reliability"][:, 1].numpy() if model.uses_reliability else np.ones(len(items))
    unc = np.array([uncertainty(probs[i], rel_text[i]) for i in range(len(items))])
    order = np.argsort(unc)
    errors = (pred != y)[order]
    rc = []
    for cov in np.linspace(0.05, 1.0, 20):
        k = max(1, int(round(cov * len(items))))
        rc.append({"coverage": round(float(cov), 2), "risk": round(float(errors[:k].mean()), 4)})
    per_lang = {}
    langs = np.array([it["lang"] for it in items])
    for code in LANG_CODES:
        m = langs == code
        if m.sum():
            lf, lp, lr, _ = prf(y[m], pred[m], len(READINESS))
            per_lang[code] = {"macro_f1": round(lf, 4), "precision": round(lp, 4), "recall": round(lr, 4), "support": int(m.sum())}
    intent_f1 = prf(np.array([it["y_intent"] for it in items]), out["intent"].argmax(1).numpy(), len(INTENTS))[0]
    review_rate = float((unc > REVIEW_THRESHOLD).mean())
    return {
        "macro_f1": round(f1, 4),
        "precision": round(p, 4),
        "recall": round(r, 4),
        "confusion_matrix": cm.tolist(),
        "per_language": per_lang,
        "ece": round(ece(probs, y), 4),
        "brier": round(brier, 4),
        "risk_coverage": rc,
        "intent_macro_f1": round(intent_f1, 4),
        "review_rate": round(review_rate, 4),
        "mean_alpha": out["alpha"].mean(0).tolist() if "alpha" in out else None,
    }


def latency_ms(model, items, n=50):
    model.eval()
    with torch.no_grad():
        t = time.perf_counter()
        for it in items[:n]:
            model(*collate([it]))
    return (time.perf_counter() - t) / n * 1000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fast", action="store_true", help="smaller data and fewer epochs")
    args = ap.parse_args()
    torch.set_num_threads(max(1, (os.cpu_count() or 2) - 1))
    n_train, n_val, n_test, epochs, bank_n = (2500, 500, 800, 5, 250) if args.fast else (6000, 1000, 2000, 12, 600)
    ART.mkdir(exist_ok=True)
    t0 = time.time()

    print("1/5 audio bank from the sample recordings", flush=True)
    sources = [decode(p) for p in sorted(glob.glob(str(REPO / "samples" / "recordings" / "*.mp3")))]
    if not sources:
        raise SystemExit("No sample recordings found in samples/recordings.")
    bank_feats, bank_rel = augmented_bank(sources, bank_n, seed=0)
    a_mean, a_std = bank_feats.mean(0), bank_feats.std(0) + 1e-6

    print("2/5 synthetic conversations", flush=True)
    train_s, val_s, test_s = generate(n_train, 1), generate(n_val, 2), generate(n_test, 3)
    counts = Counter(w for s in train_s for _, u in split_turns(s.text) for w in words(u))
    vocab = {w for w, c in counts.items() if c >= 3}
    rng = random.Random(0)
    train = build_items(train_s, bank_feats, bank_rel, vocab, a_mean, a_std, rng)
    val = build_items(val_s, bank_feats, bank_rel, vocab, a_mean, a_std, rng)
    test = build_items(test_s, bank_feats, bank_rel, vocab, a_mean, a_std, rng)
    robustness = {
        "robustness_noise": build_items(generate(n_test // 2, 4, corruption=(0.35, 0.7)), bank_feats, bank_rel, vocab, a_mean, a_std, rng, 0.0),
        "robustness_incomplete_transcript": build_items(generate(n_test // 2, 5, truncate_p=1.0), bank_feats, bank_rel, vocab, a_mean, a_std, rng),
        "robustness_code_switching": build_items(generate(n_test // 2, 6, langs_only=("hi-en", "mr-en")), bank_feats, bank_rel, vocab, a_mean, a_std, rng),
    }

    print("3/5 training", flush=True)
    results, models, temps = [], {}, {}
    for variant in VARIANTS:
        model = train_variant(variant, train, val, epochs)
        vout = predict(model, val)
        temps[variant] = fit_temperature(vout["readiness"], torch.tensor([it["y_ready"] for it in val]))
        models[variant] = model

    print("4/5 evaluation", flush=True)
    summary = {}
    hardware = f"CPU ({os.cpu_count()} cores), PyTorch {torch.__version__}, no GPU"
    for variant, model in models.items():
        m = evaluate(model, test, temps[variant], variant)
        params = sum(p.numel() for p in model.parameters())
        summary[variant] = {k: m[k] for k in ("macro_f1", "intent_macro_f1", "ece", "brier", "review_rate", "mean_alpha")}
        results.append(entry(EXPERIMENT_KEYS[variant], m, latency_ms(model, test), params * 4 / 1e6, hardware))
    for key, items in robustness.items():
        m = evaluate(models["ra_cmf"], items, temps["ra_cmf"], "ra_cmf")
        base = evaluate(models["text_only"], items, temps["text_only"], "text_only")
        summary[key] = {"ra_cmf_macro_f1": m["macro_f1"], "text_only_macro_f1": base["macro_f1"], "ra_cmf_ece": m["ece"], "text_only_ece": base["ece"]}
        results.append(entry(key, m, None, None, hardware))

    print("5/5 saving", flush=True)
    torch.save(models["ra_cmf"].state_dict(), ART / "ra_cmf.pt")
    meta = {
        "model_version": MODEL_VERSION,
        "trained_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "training_data": f"{n_train} synthetic template-generated conversations (en, hi, mr, hi-en, mr-en) + {bank_n} augmented crops of the sample recordings",
        "notice": "Research prototype trained on synthetic conversations. Not validated on real customer calls.",
        "temperature": temps["ra_cmf"],
        "review_threshold": REVIEW_THRESHOLD,
        "audio_mean": a_mean.tolist(),
        "audio_std": a_std.tolist(),
        "vocab": sorted(vocab),
        "labels": {"intents": INTENTS, "objections": OBJECTIONS, "engagement_cues": ENGAGEMENT_CUES, "readiness": READINESS},
        "test_summary": summary,
    }
    (ART / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    results_file = {
        "schema_version": "1.0",
        "dataset_description": (
            f"SYNTHETIC data only. Train/val/test: {n_train}/{n_val}/{n_test} template-generated sales conversations in English, Hindi, Marathi, "
            "Hindi-English and Marathi-English with simulated ASR errors, truncation and missing metadata; audio features from augmented crops of the "
            "two sample recordings (noise -5 to 30 dB SNR, band-limiting, clipping). Labels are correct by construction; readiness follows the "
            "dataset's documented scoring rule. These numbers do not describe performance on real customer calls."
        ),
        "is_real_outcome_data": False,
        "notes": "Classification task: lead readiness (4 classes). ASR WER/CER not measured (the model does not run speech recognition). Brier = multi-class Brier / 2. Robustness entries evaluate the proposed RA-CMF model.",
        "results": results,
    }
    (ART / "evaluation-results.json").write_text(json.dumps(results_file, ensure_ascii=False, indent=1))
    print(json.dumps(summary, indent=1))
    print(f"done in {time.time() - t0:.0f}s -> {ART}")


def entry(key, m, latency, memory_mb, hardware):
    return {
        "experiment_key": key,
        "model_version": MODEL_VERSION,
        "classification": {
            "task": "Lead readiness (4 classes)",
            "labels": READINESS,
            "macro_f1": m["macro_f1"],
            "precision": m["precision"],
            "recall": m["recall"],
            "confusion_matrix": m["confusion_matrix"],
            "per_language": m["per_language"],
        },
        "asr": None,
        "calibration": {"ece": m["ece"], "brier": m["brier"]},
        "uncertainty": {"risk_coverage": m["risk_coverage"]},
        "efficiency": {"latency_ms": round(latency, 2) if latency else None, "memory_mb": round(memory_mb, 1) if memory_mb else None, "hardware": hardware},
        "outcome_prediction": None,
    }


if __name__ == "__main__":
    main()
