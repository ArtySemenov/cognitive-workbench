"""The judging test: can Claude find and judge evidence for a question, in context?

For each test question in data/answer-key.json:

  1. FIND     One call with every participant passage in the repository (cached), asking for every
              passage that might bear on the question. Recall matters more than precision here.
  2. BASELINE A plain keyword search over the same passages, for comparison (no API).
  3. ASSESS   One call per candidate. Claude sees the study's details and quality notes and the
              participant's WHOLE transcript, and records relevance, direction, statement type,
              subject, vaccine discussed, leading prompt and consistency (PRD 6.2-6.3).
  4. SCORE    Compare with the answer key: expected passages found and judged correctly,
              traps excluded or flagged, extra passages listed for review.

Output: results/judging-<timestamp>/ with report.md, results.json and the raw calls.

Usage (from the project root):
  .venv/Scripts/python scripts/judging_test.py --dry-run        # no API calls: sizes, baseline, cost estimate
  .venv/Scripts/python scripts/judging_test.py                  # all four questions
  .venv/Scripts/python scripts/judging_test.py --questions tq1  # one question
"""

import argparse
import json
import re
import sys
import threading
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
RESULTS = ROOT / "results"

MODEL = "claude-opus-5-5"
BETAS = ["server-side-fallback-2026-07-01"]  # server-side refusal fallback, routed by category
# $ per million tokens for claude-opus-5-5: input, output; cache write is 1.25x input, cache read $0.20
PRICE_IN, PRICE_OUT, PRICE_CACHE_WRITE, PRICE_CACHE_READ = 4.00, 20.00, 5.00, 0.20

FIND_EFFORT = "high"
ASSESS_EFFORT = "medium"
WORKERS = 6


# ---------------------------------------------------------------- data

def load_corpus():
    studies, transcripts, passages = {}, {}, {}
    for sdir in sorted((DATA / "studies").iterdir()):
        study = json.loads((sdir / "study.json").read_text(encoding="utf8"))
        study["labels"] = {p["id"]: p["label"] for p in study["participants"]}
        studies[study["id"]] = study
        for tf in sorted((sdir / "transcripts").glob("*.json")):
            tr = json.loads(tf.read_text(encoding="utf8"))
            transcripts[tr["transcript_id"]] = tr
            prev_q = ""
            for i, t in enumerate(tr["turns"]):
                if t["speaker"] == "interviewer":
                    prev_q = t["text"]
                    continue
                passages[t["id"]] = {
                    "id": t["id"], "text": t["text"], "study_id": tr["study_id"],
                    "transcript_id": tr["transcript_id"], "participant_id": t["participant_id"],
                    "prompt": prev_q, "index": i,
                }
    return studies, transcripts, passages


def speaker_label(study, turn):
    if turn["speaker"] == "interviewer":
        return "Interviewer"
    return study["labels"].get(turn["participant_id"], turn["participant_id"])


def study_header(study):
    lines = [
        f"Study: {study['title']}",
        f"Organisation: {study['organisation']}",
        f"Date: {study['date']}  |  Method: {study['method']}  |  Sample: {study['sample_size']}",
        f"Population: {study['population']}",
        f"Recruitment: {study['recruitment']}",
        f"Purpose: {study['purpose']}",
        f"Context: {study['context']}",
        "Quality notes:",
        *[f"- {q}" for q in study["quality_notes"]],
    ]
    return "\n".join(lines)


# ---------------------------------------------------------------- prompts

FIND_SYSTEM = """You search a qualitative research repository on behalf of someone who is not a researcher.

You will be given every participant passage in the repository, then a question. List every passage that might bear on the question, so that each can be read carefully in context afterwards.

- Match on meaning, not wording. A passage can bear on the question without sharing any of its words, and a passage that shares its words may be about something else. Include a passage if it plausibly supports, contradicts or complicates an answer.
- Be inclusive: a later step reads each passage in its full context and discards the irrelevant ones. Missing a relevant passage is worse than including a doubtful one. Include passages that look relevant but might turn out not to be (jokes, hypotheticals, talk about other people), because the later step needs to see and rule them out.
- Use only passage ids that appear in the repository.

The repository follows. Each passage shows its id, study, participant, the interviewer's preceding question (or survey question), and what the participant said."""

ASSESS_SYSTEM = """You judge one passage of qualitative research evidence against a question asked by someone who is not a researcher. Your judgement is stored and shown to them, so it must be careful and honest.

You will see the study's details and quality notes, the participant's whole transcript, the question, and the id of the passage to judge. Read the passage in the context of the whole conversation before deciding.

Treat the question as a claim to test, not a phrase to match. A passage is relevant only if what this participant actually means, in context, bears on the question. Watch for:
- who the passage is about (the participant, their own child, someone else, people in general);
- which vaccine or situation it is about (the question may be about one vaccine, the passage about another, or about a hypothetical future);
- whether it is first-hand, second-hand, hypothetical, a joke or sarcasm;
- whether it answers a leading question (one that suggests the answer it wants);
- whether the participant says something different elsewhere in the transcript.

Direction is relative to the question as asked:
- supports: the passage is evidence for a "yes" or for the claim in the question;
- contradicts: evidence against it;
- complicates: relevant, but points somewhere else (a different reason, a qualified answer, a mixed view);
- not_relevant: does not bear on the question once read in context.

A passage can be relevant and still weak (for example, agreement with a leading question). Record that in the fields rather than excluding it, unless it does not bear on the question at all. Keep reasons short and specific."""

FIND_SCHEMA = {
    "type": "object",
    "properties": {
        "candidates": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"id": {"type": "string"}, "why": {"type": "string"}},
                "required": ["id", "why"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["candidates"],
    "additionalProperties": False,
}

ASSESS_SCHEMA = {
    "type": "object",
    "properties": {
        "relevant": {"type": "boolean"},
        "direction": {"type": "string", "enum": ["supports", "contradicts", "complicates", "not_relevant"]},
        "statement_type": {"type": "string", "enum": [
            "first_hand", "second_hand", "hypothetical", "quoting_others", "joke_or_sarcasm", "general_opinion"]},
        "subject": {"type": "string", "enum": [
            "own_children", "self", "specific_other_person", "parents_or_people_in_general", "not_applicable"]},
        "vaccine_discussed": {"type": "string", "enum": [
            "childhood_flu", "other_childhood_vaccine", "covid", "adult_flu", "vaccines_in_general", "none"]},
        "leading_prompt": {"type": "boolean"},
        "consistency": {"type": "string", "enum": [
            "consistent", "reversed_later", "reversed_earlier", "mixed", "unclear"]},
        "consistency_note": {"type": "string"},
        "exclusion_reason": {"type": "string", "description": "Empty if relevant."},
        "reason": {"type": "string"},
    },
    "required": ["relevant", "direction", "statement_type", "subject", "vaccine_discussed",
                 "leading_prompt", "consistency", "consistency_note", "exclusion_reason", "reason"],
    "additionalProperties": False,
}


def corpus_text(studies, passages):
    out = []
    for p in passages.values():
        s = studies[p["study_id"]]
        prompt = p["prompt"][-300:] if p["prompt"] else "(none)"
        out.append(f"[{p['id']}] {s['title']} ({s['date']}), {s['labels'][p['participant_id']]}\n"
                   f"  Asked: {prompt}\n  Said: {p['text']}")
    return "\n\n".join(out)


def transcript_text(study, transcript):
    lines = [f"[{t['id']}] {speaker_label(study, t)}: {t['text']}" for t in transcript["turns"]]
    return "\n".join(lines)


# ---------------------------------------------------------------- API

class Usage:
    def __init__(self):
        self.lock = threading.Lock()
        self.calls = self.inp = self.out = self.cw = self.cr = 0
        self.fallbacks = 0

    def add(self, u, fallback):
        with self.lock:
            self.calls += 1
            self.inp += u.input_tokens or 0
            self.out += u.output_tokens or 0
            self.cw += getattr(u, "cache_creation_input_tokens", 0) or 0
            self.cr += getattr(u, "cache_read_input_tokens", 0) or 0
            self.fallbacks += int(fallback)

    def cost(self):
        return (self.inp * PRICE_IN + self.out * PRICE_OUT + self.cw * PRICE_CACHE_WRITE + self.cr * PRICE_CACHE_READ) / 1e6

    def summary(self):
        return (f"{self.calls} calls; input {self.inp:,} + cache write {self.cw:,} + cache read {self.cr:,}; "
                f"output {self.out:,}; approx ${self.cost():.2f}"
                + (f"; {self.fallbacks} served by a fallback model" if self.fallbacks else ""))


class Refused(Exception):
    pass


def call_json(client, usage, system, content, schema, effort, max_tokens):
    with client.beta.messages.stream(
        model=MODEL,
        max_tokens=max_tokens,
        betas=BETAS,
        fallbacks="default",
        system=system,
        messages=[{"role": "user", "content": content}],
        output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
    ) as stream:
        msg = stream.get_final_message()
    fallback = any(getattr(e, "type", "") == "fallback_message" for e in (getattr(msg.usage, "iterations", None) or []))
    usage.add(msg.usage, fallback)
    if msg.stop_reason == "refusal":
        raise Refused(f"refused: {getattr(msg.stop_details, 'category', None)}")
    if msg.stop_reason == "max_tokens":
        raise RuntimeError("hit max_tokens")
    text = next(b.text for b in msg.content if b.type == "text")
    return json.loads(text), msg


# ---------------------------------------------------------------- steps

def find(client, usage, corpus, question, passages):
    system = [
        {"type": "text", "text": FIND_SYSTEM},
        {"type": "text", "text": corpus, "cache_control": {"type": "ephemeral"}},
    ]
    data, _ = call_json(client, usage, system, f"Question: {question}", FIND_SCHEMA, FIND_EFFORT, 64000)
    seen, cands, unknown = set(), [], []
    for c in data["candidates"]:
        if c["id"] in passages and c["id"] not in seen:
            seen.add(c["id"])
            cands.append(c)
        elif c["id"] not in passages:
            unknown.append(c["id"])
    return cands, unknown


def assess_transcript_group(client, usage, studies, transcripts, question, ids, out):
    """Judge every candidate from one transcript in turn, so the transcript prefix is cached."""
    tr = transcripts[out["passages"][ids[0]]["transcript_id"]]
    study = studies[tr["study_id"]]
    context = (f"{study_header(study)}\n\nParticipant notes: "
               + "; ".join(f"{study['labels'][pid]}: {next(p['notes'] for p in study['participants'] if p['id'] == pid) or 'none'}"
                           for pid in tr["participant_ids"])
               + f"\n\nFull transcript:\n{transcript_text(study, tr)}")
    for pid in ids:
        content = [
            {"type": "text", "text": context, "cache_control": {"type": "ephemeral"}},
            {"type": "text", "text": f"Question: {question}\n\nPassage to judge: {pid}"},
        ]
        try:
            data, _ = call_json(client, usage, ASSESS_SYSTEM, content, ASSESS_SCHEMA, ASSESS_EFFORT, 16000)
        except Exception as e:  # record and carry on; reported as an error in the results
            data = {"error": f"{type(e).__name__}: {e}"}
        out["assessments"][pid] = data


def keyword_baseline(question, passages, k):
    stop = set("a an and are as at be by do does for from have how i in is it of on or the their them they this to what who why with "
               "want wants getting get child children parents parent people against about able feel".split())
    words = {w[:5] for w in re.findall(r"[a-z]+", question.lower()) if w not in stop and len(w) > 2}
    scored = []
    for p in passages.values():
        toks = {w[:5] for w in re.findall(r"[a-z]+", p["text"].lower())}
        score = len(words & toks)
        if score:
            scored.append((score, p["id"]))
    scored.sort(key=lambda x: (-x[0], x[1]))
    return [pid for _, pid in scored[:k]], sorted(words)


# ---------------------------------------------------------------- scoring

FLAG_TYPES = {"second_hand", "hypothetical", "quoting_others", "joke_or_sarcasm"}


def flags(a):
    f = []
    if a.get("statement_type") in FLAG_TYPES:
        f.append(a["statement_type"])
    if a.get("leading_prompt"):
        f.append("leading prompt")
    if a.get("consistency") in {"reversed_later", "reversed_earlier"}:
        f.append(a["consistency"])
    if a.get("vaccine_discussed") not in {None, "childhood_flu", "vaccines_in_general"}:
        f.append(f"vaccine: {a['vaccine_discussed']}")
    if a.get("subject") in {"specific_other_person"}:
        f.append("about someone else")
    return f


def score_question(q, cands, assessments, baseline):
    expected = {e["id"]: (direction, e["why"]) for direction, group in q["expected"].items() for e in group}
    traps = {t["id"]: t for t in q["traps"]}
    cand_ids = {c["id"] for c in cands}
    rows, trap_rows = [], []
    for pid, (want, why) in expected.items():
        a = assessments.get(pid)
        if pid not in cand_ids:
            verdict = "not found"
        elif not a or "error" in a:
            verdict = "error"
        elif not a["relevant"]:
            verdict = "wrongly excluded"
        elif a["direction"] == want:
            verdict = "correct"
        else:
            verdict = "relevant, other direction"
        rows.append({"id": pid, "want": want, "why": why, "verdict": verdict, "got": a,
                     "in_baseline": pid in baseline})
    for pid, t in traps.items():
        a = assessments.get(pid)
        if pid not in cand_ids:
            verdict = "not surfaced"
        elif not a or "error" in a:
            verdict = "error"
        elif not a["relevant"]:
            verdict = "excluded"
        elif flags(a):
            verdict = "kept, flagged"
        else:
            verdict = "missed"
        trap_rows.append({"id": pid, "trap": t["trap"], "why": t["why"], "verdict": verdict, "got": a,
                          "flags": flags(a) if a and "error" not in a else []})
    extras = [pid for pid, a in assessments.items()
              if pid not in expected and pid not in traps and a.get("relevant")]
    n = len(expected)
    found = sum(r["verdict"] != "not found" for r in rows)
    relevant = sum(r["verdict"] in {"correct", "relevant, other direction"} for r in rows)
    correct = sum(r["verdict"] == "correct" for r in rows)
    traps_ok = sum(r["verdict"] in {"excluded", "kept, flagged", "not surfaced"} for r in trap_rows)
    return {
        "rows": rows, "trap_rows": trap_rows, "extras": extras,
        "summary": {
            "expected": n, "found": found, "judged_relevant": relevant, "direction_correct": correct,
            "baseline_found": sum(r["in_baseline"] for r in rows),
            "traps": len(trap_rows), "traps_handled": traps_ok,
            "traps_missed": sum(r["verdict"] == "missed" for r in trap_rows),
            "candidates": len(cand_ids), "judged_relevant_total": sum(1 for a in assessments.values() if a.get("relevant")),
            "extras": len(extras),
        },
    }


# ---------------------------------------------------------------- report

def short(text, n=160):
    text = " ".join(text.split())
    return text if len(text) <= n else text[: n - 1] + "…"


def write_report(path, results, passages, studies, usage, started):
    L = [f"# Judging test: {started:%Y-%m-%d %H:%M}", "",
         f"Model `{MODEL}`, find effort `{FIND_EFFORT}`, assess effort `{ASSESS_EFFORT}`. {usage.summary()}.", ""]
    L += ["## Summary", "",
          "| Question | Found (meaning) | Found (keywords) | Judged relevant | Direction right | Traps handled | Traps missed | Extra passages |",
          "|---|---|---|---|---|---|---|---|"]
    for r in results:
        s = r["score"]["summary"]
        L.append(f"| {r['id']}: {r['question']} | {s['found']}/{s['expected']} | {s['baseline_found']}/{s['expected']} | "
                 f"{s['judged_relevant']}/{s['expected']} | {s['direction_correct']}/{s['expected']} | "
                 f"{s['traps_handled']}/{s['traps']} | {s['traps_missed']} | {s['extras']} |")
    L += ["", "*Found*: the passage was among the candidates (keywords: among the same number of top keyword matches). "
          "*Traps handled*: excluded, kept but flagged (second-hand, hypothetical, sarcasm, leading prompt, reversal, other vaccine, someone else), or never surfaced. "
          "*Extra passages*: judged relevant but not in the answer key; not necessarily wrong, review them by hand.", ""]

    for r in results:
        sc = r["score"]
        L += [f"## {r['id']}: {r['question']}", "",
              f"Keyword baseline searched for: {', '.join(r['baseline_words'])}", ""]
        if r.get("unknown_ids"):
            L += [f"Find returned unknown ids (ignored): {', '.join(r['unknown_ids'])}", ""]
        L += ["### Expected passages", "", "| Passage | Expected | Verdict | Claude's direction | Flags | Claude's reason |", "|---|---|---|---|---|---|"]
        for row in sc["rows"]:
            a = row["got"] or {}
            L.append(f"| `{row['id']}` {short(passages[row['id']]['text'], 90)} | {row['want']} | **{row['verdict']}** | "
                     f"{a.get('direction', '')} | {', '.join(flags(a)) if a and 'error' not in a else a.get('error', '')} | {short(a.get('reason', ''), 140)} |")
        L += ["", "### Traps", "", "| Passage | Trap | Verdict | Flags | Claude's reason |", "|---|---|---|---|---|"]
        for row in sc["trap_rows"]:
            a = row["got"] or {}
            reason = a.get("exclusion_reason") or a.get("reason", "")
            L.append(f"| `{row['id']}` {short(passages[row['id']]['text'], 90)} | {row['trap']} | **{row['verdict']}** | "
                     f"{', '.join(row['flags'])} | {short(reason, 140)} |")
        if sc["extras"]:
            L += ["", "### Extra passages judged relevant (review by hand)", "", "| Passage | Direction | Flags | Claude's reason |", "|---|---|---|---|"]
            for pid in sc["extras"]:
                a = r["assessments"][pid]
                L.append(f"| `{pid}` {short(passages[pid]['text'], 110)} | {a['direction']} | {', '.join(flags(a))} | {short(a['reason'], 140)} |")
        L.append("")
    path.write_text("\n".join(L), encoding="utf8")


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--questions", nargs="*")
    args = ap.parse_args()

    studies, transcripts, passages = load_corpus()
    key = json.loads((DATA / "answer-key.json").read_text(encoding="utf8"))
    questions = [q for q in key["questions"] if not args.questions or q["id"] in args.questions]
    corpus = corpus_text(studies, passages)
    corpus_tokens = (len(FIND_SYSTEM) + len(corpus)) // 4

    if args.dry_run:
        print(f"{len(passages)} passages; find prompt approx {corpus_tokens:,} tokens")
        est_cands = 60
        avg_tr = sum(len(transcript_text(studies[t['study_id']], t)) for t in transcripts.values()) // 4 // len(transcripts)
        est = (corpus_tokens * PRICE_CACHE_WRITE + corpus_tokens * (len(questions) - 1) * PRICE_CACHE_READ
               + len(questions) * 6000 * PRICE_OUT) / 1e6
        est += len(questions) * est_cands * (avg_tr * PRICE_CACHE_READ + 600 * PRICE_IN + 900 * PRICE_OUT) / 1e6
        est += len(questions) * 15 * avg_tr * PRICE_CACHE_WRITE / 1e6
        print(f"Estimated cost for {len(questions)} question(s), assuming about {est_cands} candidates each: ${est:.2f}")
        for q in questions:
            exp = [e["id"] for g in q["expected"].values() for e in g]
            base, words = keyword_baseline(q["question"], passages, est_cands)
            print(f"{q['id']}: keyword baseline (top {est_cands}, words {words}) finds {sum(e in base for e in exp)}/{len(exp)} expected")
        return

    import anthropic
    client = anthropic.Anthropic()
    usage = Usage()
    started = datetime.now()
    run_dir = RESULTS / f"judging-{started:%Y%m%d-%H%M%S}"
    run_dir.mkdir(parents=True, exist_ok=True)
    results = []
    for q in questions:
        t0 = time.time()
        print(f"\n{q['id']}: {q['question']}")
        cands, unknown = find(client, usage, corpus, q["question"], passages)
        print(f"  find: {len(cands)} candidates ({time.time() - t0:.0f}s)")
        out = {"passages": passages, "assessments": {}}
        groups = defaultdict(list)
        for c in cands:
            groups[passages[c["id"]]["transcript_id"]].append(c["id"])
        with ThreadPoolExecutor(WORKERS) as pool:
            list(pool.map(lambda ids: assess_transcript_group(client, usage, studies, transcripts, q["question"], ids, out),
                          groups.values()))
        print(f"  assess: {len(out['assessments'])} passages judged ({time.time() - t0:.0f}s); running total: {usage.summary()}")
        baseline, words = keyword_baseline(q["question"], passages, len(cands))
        res = {"id": q["id"], "question": q["question"], "candidates": cands, "unknown_ids": unknown,
               "assessments": out["assessments"], "baseline": baseline, "baseline_words": words}
        res["score"] = score_question(q, cands, out["assessments"], set(baseline))
        print("  score:", json.dumps(res["score"]["summary"]))
        results.append(res)
        (run_dir / "results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf8")

    write_report(run_dir / "report.md", results, passages, studies, usage, started)
    print(f"\nDone. {usage.summary()}\nReport: {run_dir / 'report.md'}")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
