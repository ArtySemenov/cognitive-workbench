"""Convert the invented studies in data/source/*.txt into the common transcript format.

Each source file is named after its study id, e.g. data/source/s2-school-spray-survey-2019.txt.
Inside it:
  - lines starting with "#" (but not "##") are comments;
  - "## <transcript id>" starts a transcript;
  - "Q:", "Interviewer:" or "Moderator:" lines are interviewer turns;
  - "<participant id>: text" lines are participant turns.

Output: data/studies/<study id>/transcripts/<transcript id>.json

Run from the project root: python scripts/build_invented.py
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "source"
STUDIES = ROOT / "data" / "studies"
INTERVIEWER = {"q", "interviewer", "moderator"}


def build(path):
    study_id = path.stem
    out = STUDIES / study_id / "transcripts"
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.json"):
        old.unlink()
    transcripts, current = [], None
    for line in path.read_text(encoding="utf8").splitlines():
        line = line.strip()
        if not line or (line.startswith("#") and not line.startswith("##")):
            continue
        if line.startswith("## "):
            current = {"study_id": study_id, "transcript_id": line[3:].strip(), "participant_ids": [], "turns": []}
            transcripts.append(current)
            continue
        m = re.match(r"^([\w-]+):\s*(.+)$", line)
        if not m or current is None:
            raise ValueError(f"{path.name}: cannot parse line: {line}")
        who, text = m.group(1), m.group(2)
        n = len(current["turns"]) + 1
        turn = {"id": f"{current['transcript_id']}-t{n:03d}"}
        if who.lower() in INTERVIEWER:
            turn.update(speaker="interviewer", text=text)
        else:
            turn.update(speaker="participant", participant_id=who, text=text)
            if who not in current["participant_ids"]:
                current["participant_ids"].append(who)
        current["turns"].append(turn)
    for t in transcripts:
        t["has_timestamps"] = False
        (out / f"{t['transcript_id']}.json").write_text(json.dumps(t, indent=2, ensure_ascii=False), encoding="utf8")
    print(f"{study_id}: {len(transcripts)} transcripts, {sum(len(t['turns']) for t in transcripts)} turns")


if __name__ == "__main__":
    for p in sorted(SRC.glob("*.txt")):
        build(p)
