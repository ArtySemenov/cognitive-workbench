# Test data

Test data for the Evidence Stories prototype (see `PRD-v2.md`). The topic is **parents' views on the childhood flu vaccine** in England.

One study is real; everything else is invented to test what the real study can't.

| Study | Real? | What it is | Why it's here |
|---|---|---|---|
| `s1-flu-parents-2020` | **Real** | 12 interviews with parents, Newcastle University, June 2020 | The anchor: real speech with natural context traps. All 12 parents are pro-vaccine. |
| `s2-school-spray-survey-2019` | Invented | 24 open-text survey answers | Hesitant parents, the school programme, gelatine, consent forms; sarcasm and wrong-subject traps |
| `s3-school-nurses-2022` | Invented | Focus group of 5 school nurses | Second-hand evidence; nurses who disagree with each other; later date |
| `s4-campaign-interviews-2023` | Invented | 3 phone interviews by a campaign group | A weak study: stated agenda, leading questions, answers that reverse |

The raw study 1 files stay in `studies/study 1/data/` and are not modified.

## Files

```
data/
  studies/<study>/study.json            study details, quality notes, participants
  studies/<study>/transcripts/*.json    turns: id, speaker, participant_id, text
  source/*.txt                          invented studies in plain text (edit these, then rebuild)
  insights.json                         5 researcher insights citing passages (invented)
  reports.json                          2 reports citing passages and insights (invented)
  searches.json                         2 earlier searches with their stories (invented)
  answer-key.json                       ground truth for testing; never shown to the system
```

A **passage** is one participant turn. Its id (e.g. `s1-p03-t056`) is what everything cites. Every citation records the exact excerpt and the claim it was used to support, which is what the misframing check compares.

## What's planted

- **Context traps** (answer key, `traps`): wrong subject, sarcasm, hypotheticals, a different vaccine, second-hand views, agreement to leading questions, later reversals.
- **Misframing**: report `r1` uses three quotes to say something their context doesn't support, and one that is accurate but one-sided.
- **Over-reuse**: one parent's story (`s1-p03-t056`) is cited in four places.

## Known limits of study 1

- No timestamps survive in any interview turn, so clips can only be placeholders.
- Source link and licence still to be confirmed.
- Strongly pro-vaccine, health-literate sample.

## Scripts

Run from the project root:

```
python scripts/normalise_study1.py   # raw .docx -> data/studies/s1-.../transcripts
python scripts/build_invented.py     # data/source/*.txt -> data/studies/s2..s4/transcripts
python scripts/validate_data.py      # every id exists, every excerpt is word for word
```
