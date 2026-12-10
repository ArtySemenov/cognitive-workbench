"""Export prototype/public/graph.json for the evidence-galaxy prototype.

The judging step hasn't run yet, so the judgements here (direction, position,
weight, flags) are written by hand from data/answer-key.json. That's what we'd
expect the system to produce for test question tq1.

Run:  python scripts/export_graph.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "prototype" / "public" / "graph.json"
QUESTION_ID = "tq1"


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


# One method per study; the method sets the colour. See design/prototype-plan.md.
METHODS = [
    {"id": "interviews", "label": "Interviews", "color": "#F2A07B"},
    {"id": "surveys", "label": "Surveys", "color": "#7FB7E8"},
    {"id": "workshops", "label": "Workshops", "color": "#B79CF2"},
    {"id": "other", "label": "Other", "color": "#7FD6B9"},
]
STUDY_METHOD = {
    "s1-flu-parents-2020": "interviews",
    "s2-school-spray-survey-2019": "surveys",
    "s3-school-nurses-2022": "workshops",
    "s4-campaign-interviews-2023": "interviews",
}
STUDY_SHORT = {
    "s1-flu-parents-2020": "Parent interviews, 2020",
    "s2-school-spray-survey-2019": "School spray survey, 2019",
    "s3-school-nurses-2022": "Nurses' focus group, 2022",
    "s4-campaign-interviews-2023": "Campaign interviews, 2023",
}

# The write-up for tq1, written by hand as the system should write it.
# {{passage id|exact words}}: the words must appear verbatim in the passage.
STORY = [
    "Mostly not. Across the studies, outright fear of the children's flu vaccine is rare. Most parents in the 2020 interviews treat it as routine: one says {{s1-p08-t074|It was never a yes or no}}, another that {{s1-p09-t028|There is very, very, very little risk}}, and a third trusts NHS advice: {{s1-p07-t036|I'm pretty much okay with that}}.",
    "Real fear exists, but it is specific. Two survey parents describe it first-hand: {{s2-r06-t002|I'm scared of what's in it to be honest}}, after a reaction the year before, and {{s2-r13-t002|I'm frightened of putting a live virus up my child's nose}}. A school nurse sees the same pattern: {{s3-fg1-t028|The fear I see is usually about something specific}}.",
    "Some of what looks like fear is about something else. One parent distrusts school delivery, not the vaccine: {{s2-r02-t002|If it's done at the GP I can ask questions and hold his hand}}. Another is {{s4-pb-t008|Not afraid of the vaccine itself}}. Worry picked up from stories tends to fade once it is answered: {{s2-r08-t002|I asked the GP and she said it's very rare, so I went ahead}}; {{s4-pa-t010|I think I was just going on what I'd heard}}.",
    "Treat the strongest claim with care. A nurse says {{s3-fg1-t008|a lot of parents are scared of it now}}, but a colleague in the same group disputes it: {{s3-fg1-t026|Afraid is the wrong word for most}}. Both are second-hand. And every parent in the 2020 interviews is pro-vaccine, so that study can't speak for hesitant parents.",
    "11 passages were left out, including sarcasm, hypotheticals, other people's views and answers to leading questions.",
]

# Positions for tq1: groups of evidence for this question, written by hand.
POSITIONS = [
    {"id": "fear", "label": "Specific fears about the vaccine", "direction": "supports",
     "members": ["s2-r06-t002", "s2-r13-t002"]},
    {"id": "given", "label": "Vaccination is simply a given", "direction": "contradicts",
     "members": ["s1-p07-t036", "s1-p08-t074", "s1-p09-t028", "s1-p06-t044"]},
    {"id": "where", "label": "It's where it's given, not the vaccine", "direction": "complicates",
     "members": ["s2-r02-t002", "s4-pb-t008"]},
    {"id": "stories", "label": "Worry from stories, which fades", "direction": "complicates",
     "members": ["s4-pa-t010", "s2-r08-t002", "s3-fg1-t028"]},
    {"id": "small", "label": "Small, specific worries", "direction": "complicates",
     "members": ["s2-r20-t002", "s1-p02-t030", "s1-p05-t076"]},
    {"id": "nurses", "label": "What the nurses see", "direction": "complicates",
     "members": ["s3-fg1-t026", "s3-fg1-t008"]},
]

# Flags and weights by hand. Weight 0-1: how much this passage can bear.
FLAGS = {
    "s3-fg1-t026": ["second-hand"],
    "s3-fg1-t028": ["second-hand"],
    "s3-fg1-t008": ["second-hand", "contested"],
    "s4-pa-t010": ["reversal"],
    "s4-pb-t008": [],
    "s1-p05-t076": ["other vaccine"],
    "s2-r08-t002": [],
}
WEIGHT = {
    "s2-r06-t002": 0.9, "s2-r13-t002": 0.85,
    "s1-p07-t036": 0.85, "s1-p08-t074": 0.85, "s1-p09-t028": 0.75, "s1-p06-t044": 0.75,
    "s2-r02-t002": 0.8, "s4-pb-t008": 0.6,
    "s4-pa-t010": 0.55, "s2-r08-t002": 0.75, "s3-fg1-t028": 0.5,
    "s2-r20-t002": 0.7, "s1-p02-t030": 0.65, "s1-p05-t076": 0.45,
    "s3-fg1-t026": 0.45, "s3-fg1-t008": 0.35,
}

# "Similar" lines: inference, written by hand for now.
SIMILAR = [
    ("s2-r06-t002", "s2-r13-t002"),
    ("s1-p07-t036", "s1-p08-t074"),
    ("s1-p09-t028", "s1-p06-t044"),
    ("s2-r02-t002", "s4-pb-t008"),
    ("s3-fg1-t008", "s3-fg1-t026"),
    ("s2-r08-t002", "s4-pa-t010"),
    ("s2-r20-t002", "s1-p02-t030"),
]


# FILLER: 20 made-up studies with short made-up quotes, only to test how the map
# copes with more studies. Not real data and not in data/studies.
# (id, short name, date, method)
FILLER_STUDIES = [
    ("f01", "Winter illness diary study", "2024-02", "other"),
    ("f02", "Practice nurse interviews", "2021-05", "interviews"),
    ("f03", "Parent panel survey, wave 1", "2017-03", "surveys"),
    ("f04", "Parent panel survey, wave 2", "2018-03", "surveys"),
    ("f05", "Consent form co-design", "2023-06", "workshops"),
    ("f06", "Online booking usability test", "2025-01", "other"),
    ("f07", "Pharmacy intercept interviews", "2016-11", "interviews"),
    ("f08", "Grandparents and childcare", "2019-09", "interviews"),
    ("f09", "School newsletter A/B test", "2024-10", "other"),
    ("f10", "Health visitor focus group", "2018-07", "workshops"),
    ("f11", "National parent attitudes survey", "2022-01", "surveys"),
    ("f12", "Migrant families interviews", "2023-04", "interviews"),
    ("f13", "Nursery staff workshop", "2020-02", "workshops"),
    ("f14", "Helpline call listening", "2021-11", "other"),
    ("f15", "Post-season parent survey", "2025-04", "surveys"),
    ("f16", "Fathers' perspectives", "2024-06", "interviews"),
    ("f17", "SEND parents interviews", "2026-03", "interviews"),
    ("f18", "Community champions workshop", "2026-05", "workshops"),
    ("f19", "Rural families survey", "2015-10", "surveys"),
    ("f20", "Social media listening", "2022-10", "other"),
]
# (study, topic, weight, flags, text)
FILLER_QUOTES = [
    ("f02", "given", 0.7, ["second-hand"], "Most parents just ask which nostril. It's routine for them."),
    ("f03", "fear", 0.6, [], "I worry about putting something live into a small child."),
    ("f04", "given", 0.65, [], "We get it done every year, same as the dentist."),
    ("f05", "where", 0.7, [], "The form doesn't tell you who will actually be giving it."),
    ("f06", "small", 0.5, [], "I gave up booking because the slots were all in school hours."),
    ("f07", "given", 0.5, [], "The pharmacist said it was fine, so we did it there and then."),
    ("f08", "stories", 0.55, [], "My mum had heard it gives them flu, so I checked with the nurse."),
    ("f09", "where", 0.45, ["behaviour, not words"], "Parents opened the email about who runs the clinic far more than the one about side effects."),
    ("f10", "fear", 0.45, ["second-hand"], "A few parents are frightened, mostly after a bad experience with another jab."),
    ("f11", "given", 0.8, [], "I trust the NHS on this. If they say do it, we do it."),
    ("f11", "fear", 0.6, [], "I'm nervous about side effects every single year, even though nothing has happened."),
    ("f12", "where", 0.7, [], "At home we went to the doctor for injections. A stranger at school feels different."),
    ("f12", "small", 0.55, [], "I wasn't sure about the ingredients for our religion, so I waited."),
    ("f13", "nurses", 0.4, ["second-hand"], "Staff hear worries at pick-up, but most are questions, not fear."),
    ("f14", "stories", 0.5, ["second-hand"], "Callers often start with 'I read online that...' and are reassured by the end."),
    ("f15", "small", 0.6, [], "He had a cold that week so I didn't want to add anything."),
    ("f15", "given", 0.7, [], "Never thought twice. It's just part of the school year now."),
    ("f16", "fear", 0.55, [], "Honestly, I'm a bit scared of it, but my wife deals with the health stuff."),
    ("f17", "where", 0.75, [], "My son needs someone who knows him. A busy school hall isn't the place."),
    ("f17", "small", 0.6, [], "I worry how he'll cope with the spray more than the vaccine itself."),
    ("f18", "stories", 0.5, ["second-hand"], "Someone shared a scary post in the group, then the nurse came and explained it."),
    ("f19", "given", 0.6, [], "We're a long way from the surgery, so we're glad it's done at school."),
    ("f20", "stories", 0.35, ["not first-hand"], "Posts claiming the spray 'sheds' got a lot of shares this autumn."),
    ("f20", "fear", 0.35, ["not first-hand"], "Lots of comments say parents are terrified of the nasal flu vaccine."),
    ("f01", "small", 0.6, [], "Diary: booked the spray, then cancelled. She was poorly that week."),
    ("f08", "given", 0.55, [], "Granny took her for it. We all just do what the school letter says."),
]


def main():
    turns, studies, order = {}, {}, {}
    for sdir in sorted((DATA / "studies").iterdir()):
        study = json.loads((sdir / "study.json").read_text(encoding="utf-8"))
        studies[study["id"]] = study
        for tf in sorted((sdir / "transcripts").glob("*.json")):
            doc = json.loads(tf.read_text(encoding="utf-8"))
            ids = [t["id"] for t in doc["turns"]]
            for t in doc["turns"]:
                turns[t["id"]] = {**t, "study_id": study["id"], "transcript_id": doc["transcript_id"]}
                order[t["id"]] = ids

    participant_notes = {p["id"]: f'{p["label"]}: {p["notes"]}' for st in studies.values() for p in st.get("participants", [])}

    def context_of(pid):
        ids = order[pid]
        i = ids.index(pid)
        out = []
        for j in range(max(0, i - 2), min(len(ids), i + 2)):
            t = turns[ids[j]]
            out.append({"id": t["id"], "speaker": t["speaker"], "text": t["text"], "this": j == i})
        return out

    key = load("answer-key.json")
    q = next(x for x in key["questions"] if x["id"] == QUESTION_ID)
    insights = load("insights.json")["insights"]
    reports = load("reports.json")["reports"]
    searches = load("searches.json")["searches"]
    verdicts = {(m["report"], m["passage_id"]): m for m in key["misframing"]}

    position_of = {pid: p["id"] for p in POSITIONS for pid in p["members"]}
    nodes, links = {}, []

    def passage(pid, **extra):
        if pid in nodes:
            nodes[pid].update({k: v for k, v in extra.items() if v is not None})
            return
        t = turns[pid]
        nodes[pid] = {
            "id": pid, "kind": "passage",
            "text": t["text"],
            "study": t["study_id"],
            "method": STUDY_METHOD[t["study_id"]],
            "participant": t.get("participant_id"),
            "transcript": t["transcript_id"],
            "direction": "context", "kept": False, "position": None,
            "weight": 0.3, "flags": [], "reason": None,
            "participant_note": participant_notes.get(t.get("participant_id")),
            "context": context_of(pid),
            **extra,
        }

    for direction, items in q["expected"].items():
        for it in items:
            passage(it["id"], direction=direction, kept=True, reason=it["why"],
                    position=position_of.get(it["id"]), weight=WEIGHT.get(it["id"], 0.6),
                    flags=FLAGS.get(it["id"], []))
    for it in q["traps"]:
        passage(it["id"], direction="left-out", kept=False,
                reason=f'{it["trap"]}: {it["why"]}', weight=0.15)

    def station(kind, item, cites):
        sid = item["id"]
        nodes[sid] = {"id": sid, "kind": kind,
                      "title": item.get("title") or item.get("question"),
                      "author": item.get("author") or item.get("asked_by"),
                      "date": item.get("date"), "summary": item.get("summary")}
        for c in cites:
            passage(c["passage_id"])
            v = verdicts.get((sid, c["passage_id"]))
            links.append({"type": "cited", "source": sid, "target": c["passage_id"],
                          "excerpt": c.get("excerpt"), "framing": c.get("framing"),
                          "verdict": v["verdict"] if v else "unchecked",
                          "why": v["why"] if v else ""})

    for i in insights:
        station("insight", i, i["citations"])
    for r in reports:
        station("report", r, r["citations"])
        for iid in r.get("cites_insights", []):
            links.append({"type": "builds-on", "source": r["id"], "target": iid})
    for s in searches:
        station("search", s, s["citations"])

    for a, b in SIMILAR:
        links.append({"type": "similar", "source": a, "target": b})

    # Check every story quote is verbatim, and keep them as segments.
    import re
    story = []
    for para in STORY:
        segs, pos = [], 0
        for m in re.finditer(r"\{\{([^|]+)\|([^}]+)\}\}", para):
            if m.start() > pos:
                segs.append({"text": para[pos:m.start()]})
            pid, words = m.group(1), m.group(2)
            if pid not in nodes:
                raise SystemExit(f"Story cites {pid}, which isn't in the graph")
            if words not in nodes[pid]["text"]:
                raise SystemExit(f"Story quote not verbatim in {pid}: {words!r}")
            segs.append({"text": words, "ref": pid})
            pos = m.end()
        if pos < len(para):
            segs.append({"text": para[pos:]})
        story.append(segs)

    # Filler studies and quotes (see FILLER_STUDIES).
    pos_dir = {p["id"]: p["direction"] for p in POSITIONS}
    filler_studies = []
    for sid, short, date, method in FILLER_STUDIES:
        filler_studies.append({"id": sid, "title": f"{short} (filler)", "short": short,
            "organisation": "Filler study for layout testing", "date": date, "method": method,
            "method_detail": method.capitalize(), "quality_notes": ["Made up to test how the map copes with more studies. Not real data."],
            "invented": True, "filler": True})
    counts = {}
    for sid, topic, w, flags, text in FILLER_QUOTES:
        counts[sid] = counts.get(sid, 0) + 1
        nid = f"{sid}-q{counts[sid]}"
        nodes[nid] = {"id": nid, "kind": "passage", "text": text, "study": sid,
            "method": next(f[3] for f in FILLER_STUDIES if f[0] == sid), "participant": f"{sid}-p{counts[sid]}",
            "transcript": sid, "direction": pos_dir[topic], "kept": True, "position": topic,
            "weight": w, "flags": flags, "reason": "Filler quote for layout testing.",
            "participant_note": f"Participant {counts[sid]}: filler", "context": []}

    graph = {
        "_note": "Generated by scripts/export_graph.py. Judgements are hand-written from the answer key, not produced by the model.",
        "question": {"id": q["id"], "text": q["question"]},
        "methods": METHODS,
        "studies": [{"id": s["id"], "title": s["title"], "short": STUDY_SHORT[s["id"]],
                     "organisation": s["organisation"], "date": s["date"],
                     "method": STUDY_METHOD[s["id"]], "method_detail": s["method"],
                     "sample_size": s.get("sample_size"), "population": s.get("population"),
                     "recruitment": s.get("recruitment"), "purpose": s.get("purpose"),
                     "context": s.get("context"), "quality_notes": s.get("quality_notes", []),
                     "invented": s["invented"]} for s in studies.values()] + filler_studies,
        "story": story,
        "positions": [{k: p[k] for k in ("id", "label", "direction")} for p in POSITIONS],
        "nodes": list(nodes.values()),
        "links": links,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(graph, ensure_ascii=False, indent=1), encoding="utf-8")
    kinds = {}
    for n in nodes.values():
        k = n["kind"] if n["kind"] != "passage" else f'passage/{n["direction"]}'
        kinds[k] = kinds.get(k, 0) + 1
    print(f"Wrote {OUT.relative_to(ROOT)}: {len(nodes)} nodes, {len(links)} links")
    print(kinds)


if __name__ == "__main__":
    main()
