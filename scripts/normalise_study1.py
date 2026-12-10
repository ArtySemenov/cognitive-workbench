"""Convert the raw study 1 .docx transcripts into the common transcript format.

Input:  studies/study 1/data/*.docx   (left untouched)
Output: data/studies/s1-flu-parents-2020/transcripts/P01.json ... P12.json

What it does:
- extracts paragraphs from the .docx;
- reads WEBVTT cue timestamps where present and attaches them to turns (in practice 3 files have
  timestamps, and only over the consent section, so no interview turn ends up with one);
- unifies speaker labels ("Timothy Price:" -> interviewer; "Participant 08:" / "[Participant 08]:" -> participant);
- treats unlabelled lines as a continuation of the previous speaker, except directly after a
  VTT timestamp where the interviewer just spoke, which we mark as participant (speaker_inferred);
- folds stage directions ("[Laughter]", "[Participant is speaking to her child]") into the previous turn;
- removes the consent section, recording how many turns were dropped.

Run from the project root: python scripts/normalise_study1.py
"""

import html
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "studies" / "study 1" / "data"
OUT = ROOT / "data" / "studies" / "s1-flu-parents-2020" / "transcripts"

TS = re.compile(r"(\d\d:\d\d:\d\d)\.\d{3} --> (\d\d:\d\d:\d\d)\.\d{3}")
SPEAKER = re.compile(r"^\[?(Timothy Price|Participant \d+)\]?:\s*(.*)$", re.I)
STAGE = re.compile(r"^\[[^\]]+\]$")
CONSENT_END = re.compile(r"research findings|hard copy|today'?s date|name for me|your name", re.I)


def paragraphs(path):
    xml = zipfile.ZipFile(path).read("word/document.xml").decode("utf8")
    for p in re.findall(r"<w:p[ >].*?</w:p>", xml, re.S):
        text = html.unescape(re.sub(r"<[^>]+>", "", p)).strip()
        # the source files contain U+FFFD where an apostrophe or dash was lost
        text = re.sub(r"(?<=\w)�(?=\w)", "'", text).replace("�", "—")
        if text:
            yield text


def parse(path):
    turns, pending_ts, prev_was_ts = [], None, False
    for line in paragraphs(path):
        if line == "WEBVTT" or re.fullmatch(r"\d+", line):
            continue
        m = TS.fullmatch(line)
        if m:
            pending_ts, prev_was_ts = (m.group(1), m.group(2)), True
            continue
        sm = SPEAKER.match(line)
        if sm:
            who = "interviewer" if sm.group(1).lower().startswith("timothy") else "participant"
            text, inferred = sm.group(2).strip(), False
        elif STAGE.match(line):
            if turns:
                turns[-1]["text"] += " " + line
            prev_was_ts = False
            continue
        else:
            text = line
            if prev_was_ts and turns and turns[-1]["speaker"] == "interviewer":
                who, inferred = "participant", True
            else:
                who = turns[-1]["speaker"] if turns else "interviewer"
                inferred = False
        if not text:
            prev_was_ts = bool(pending_ts)
            continue
        if turns and turns[-1]["speaker"] == who:
            turns[-1]["text"] += " " + text
            if pending_ts:
                turns[-1]["end"] = pending_ts[1]
        else:
            turn = {"speaker": who, "text": text}
            if pending_ts:
                turn["start"], turn["end"] = pending_ts
            if inferred:
                turn["speaker_inferred"] = True
            turns.append(turn)
        pending_ts, prev_was_ts = None, False
    return turns


def strip_consent(turns):
    """Consent ends with the 'research findings' / 'name and date' exchange in the first ~40 turns."""
    last = -1
    for i, t in enumerate(turns[:45]):
        if t["speaker"] == "interviewer" and CONSENT_END.search(t["text"]):
            last = i
    if last < 0:
        return turns, 0
    cut = last + 2  # keep nothing up to and including the participant's reply
    # skip any remaining admin back-and-forth about the date
    while cut < len(turns) and re.search(r"date|Tim price|hardest question", turns[cut]["text"], re.I) and len(turns[cut]["text"]) < 300:
        cut += 1
    return turns[cut:], cut


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for path in sorted(SRC.glob("*.docx"), key=lambda p: p.name.lower()):
        num = int(re.search(r"(\d+)", path.name).group(1))
        pid = f"P{num:02d}"
        turns, dropped = strip_consent(parse(path))
        for i, t in enumerate(turns, 1):
            t["id"] = f"s1-{pid.lower()}-t{i:03d}"
            if t["speaker"] == "participant":
                t["participant_id"] = f"s1-{pid.lower()}"
        doc = {
            "study_id": "s1-flu-parents-2020",
            "transcript_id": f"s1-{pid.lower()}",
            "participant_ids": [f"s1-{pid.lower()}"],
            "source_file": f"studies/study 1/data/{path.name}",
            "has_timestamps": any("start" in t for t in turns),
            "consent_turns_removed": dropped,
            "turns": [{"id": t.pop("id"), **t} for t in turns],
        }
        (OUT / f"{pid}.json").write_text(json.dumps(doc, indent=2, ensure_ascii=False), encoding="utf8")
        words = sum(len(t["text"].split()) for t in turns)
        print(f"{pid}: {len(turns)} turns, {words} words, consent turns removed {dropped}, timestamps {doc['has_timestamps']}")


if __name__ == "__main__":
    main()
