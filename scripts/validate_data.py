"""Check the test data hangs together.

- every passage id cited by insights, reports, searches and the answer key exists;
- every cited excerpt appears word for word in its passage (trust rule 1a);
- every cited passage is a participant turn, not an interviewer turn;
- every participant in a transcript is listed in its study.json;
- insight ids cited by reports exist.

Run from the project root: python scripts/validate_data.py
"""

import json
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"


def load(p):
    return json.loads(p.read_text(encoding="utf8"))


def main():
    errors, turns, studies = [], {}, {}
    for sdir in sorted((DATA / "studies").iterdir()):
        study = load(sdir / "study.json")
        studies[study["id"]] = study
        known = {p["id"] for p in study["participants"]}
        for tf in sorted((sdir / "transcripts").glob("*.json")):
            tr = load(tf)
            for pid in tr["participant_ids"]:
                if pid not in known:
                    errors.append(f"{tf.name}: participant {pid} not in {study['id']}/study.json")
            for t in tr["turns"]:
                turns[t["id"]] = t

    def check_citation(where, c):
        t = turns.get(c["passage_id"])
        if not t:
            errors.append(f"{where}: unknown passage {c['passage_id']}")
            return
        if t["speaker"] != "participant":
            errors.append(f"{where}: {c['passage_id']} is an interviewer turn")
        if c["excerpt"] not in t["text"]:
            errors.append(f"{where}: excerpt not found verbatim in {c['passage_id']}: {c['excerpt']!r}")

    insights = load(DATA / "insights.json")["insights"]
    insight_ids = {i["id"] for i in insights}
    for i in insights:
        for c in i["citations"]:
            check_citation(f"insight {i['id']}", c)
    for r in load(DATA / "reports.json")["reports"]:
        for c in r["citations"]:
            check_citation(f"report {r['id']}", c)
        for iid in r.get("cites_insights", []):
            if iid not in insight_ids:
                errors.append(f"report {r['id']}: unknown insight {iid}")
    for s in load(DATA / "searches.json")["searches"]:
        for c in s["citations"]:
            check_citation(f"search {s['id']}", c)

    key = load(DATA / "answer-key.json")
    for q in key["questions"]:
        refs = [e["id"] for group in q["expected"].values() for e in group] + [t["id"] for t in q["traps"]]
        for pid in refs:
            if pid not in turns:
                errors.append(f"answer key {q['id']}: unknown passage {pid}")
            elif turns[pid]["speaker"] != "participant":
                errors.append(f"answer key {q['id']}: {pid} is an interviewer turn")
    for m in key["misframing"]:
        if m["passage_id"] not in turns:
            errors.append(f"answer key misframing: unknown passage {m['passage_id']}")

    participant_turns = sum(1 for t in turns.values() if t["speaker"] == "participant")
    print(f"{len(studies)} studies, {len(turns)} turns ({participant_turns} participant passages), "
          f"{len(insights)} insights, {len(key['questions'])} test questions")
    if errors:
        print(f"\n{len(errors)} problem(s):")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print("All checks passed.")


if __name__ == "__main__":
    main()
