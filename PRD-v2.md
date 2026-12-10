# PRD v2: Evidence Stories

**Status:** Draft for discussion (v2.1: evidence as the unit, quote history, graph model). Replaces `prd_cognitive workbench.md`.
**Working name:** Cognitive Workbench
**Nature of the project:** A personal experiment: how far can Claude go in turning a research repository into answers people can trust?

---

## 1. Summary

You ask a question of a research repository in plain language. You get back a **story**: a few paragraphs of balanced, written-up findings, with quotes that are checked in context and sources you can follow. Every claim in the story can be traced back to what a real participant said, *in context*. From any point in the story you can open a **knowledge graph** and explore the evidence around the topic yourself.

The unit of information is **evidence, not insights**: passages of what participants actually said. A stakeholder testing a hypothesis wants the evidence for and against it, not someone else's conclusion. Groupings of evidence are made fresh for each question and are never stored as facts.

In the graph, every quote shows **where it has been used before** (earlier searches, researcher insights, published reports) and **where it came from** (study, participant, timestamp, clip).

The interface is simple. The work goes into how the AI reads, weighs and cites evidence, and that judgement is stored as data, so you can inspect it.

---

## 2. The problem

AI search over research repositories, such as the one in Dovetail, returns insights backed by citations. Two things go wrong.

**Trust collapses on one bad citation.** You click into an insight and the clip is out of context: the participant was describing someone else, speaking hypothetically, or answering a different question. The quote was real; its meaning was not. You now distrust the *whole* answer, not just that citation.

**Big decisions need evidence that nobody has time to read.** "I have £30m and idea X: does our research support it?" The honest answer is spread across years of studies and hundreds of transcripts. Reading it all is impractical, so people either trust the AI blindly or decide on instinct.

**Root cause:** retrieval matches *keywords*, not *meaning and context*. Checking that a quote appears word for word is not enough; an out-of-context quote still appears word for word.

---

## 3. The user

**Primary:** someone who isn't a researcher, searching a repository they didn't build: a product lead, executive or stakeholder. They need to reach a confident view of a topic, and often a decision, without reading the source material themselves.

**What they get out of it:** their own **confidence** in a position, plus a **write-up** they can share to inform a decision.

### 3.1 Roles

| Role | Can do |
|---|---|
| **Viewer** (the primary user above) | Ask questions, read stories, check evidence, explore the graph. **Cannot change AI judgements.** Can **flag** anything that looks wrong (a quote, an annotation, a sentence in a story) with a short comment. |
| **Researcher** (owns the repository) | Everything a viewer can do, plus: review viewer flags; correct or override any AI annotation or assessment; add, edit and remove studies, transcripts and study details; regenerate stories. |

Researcher corrections are stored as data, recorded as human-made and visible to viewers (e.g. "Annotation corrected by a researcher"). Flags never change anything until a researcher acts on them.

**Out-of-date stories.** When a researcher corrects an annotation, or edits or removes a passage or study, every saved story that used it is marked **out of date**. The story stays exactly as it was, with a notice ("Evidence behind this story has changed since it was written") and a **Regenerate** button. Nothing is rewritten without someone choosing to.

---

## 4. The experience

1. **Ask.** Type a question into a search bar, e.g. *"What do parents think about vaccinating their children?"*
2. **Read the story.** A few paragraphs that:
   - set out the main positions found in the research, in proportion to the evidence;
   - weave in quotes as clickable chips;
   - state confidence in plain words, e.g. "Strong on X (9 parents, 3 studies); thin on Y (2 parents, one 2019 study)";
   - name gaps, e.g. "No evidence from parents of children under 1."
3. **Check any quote.** Clicking a quote shows:
   - a **video/audio clip placeholder** for the moment in the recording (see 4.1);
   - the passage with the conversation before and after it;
   - who said it and in which study;
   - the AI's reading of it, e.g. "first-hand experience; not prompted by a leading question; consistent with the rest of their interview".
4. **See what was left out.** An evidence list under the story shows everything considered, **including what was excluded and why**, e.g. "excluded: hypothetical", "excluded: about an adult vaccine".
5. **Explore.** Clicking a quote or position opens the **knowledge graph** (section 7): the question's evidence as a cluster of quotes, with lines to where each quote has been used before and to similar things other people said. Opening a quote's source moves you from exploring ideas to exploring studies.
6. **Flag.** If something looks wrong, a viewer flags it with a comment for a researcher to review (see 3.1).

### 4.1 Clips (placeholder in the MVP)

Quotes will eventually play the matching moment of the interview recording. In the MVP, each quote shows a **clip placeholder**: a player-shaped panel with the timestamp range (where known), the speaker and a "Clip coming soon" label. It shows where clips will sit without needing real media. The data model keeps an optional media reference and start/end times on each passage, so real clips can be added later without restructuring.

---

## 5. Trust rules (non-negotiable)

1. **Quotes are checked in context.** Every quote must (a) appear word for word in its source, and (b) actually support the sentence it is attached to, given its surrounding conversation. Quotes that fail either check are removed before the story is shown.
2. **Balance means faithful, not equal.** Positions are given space in proportion to the evidence. If 11 of 14 parents hold one view, the story says so; it does not give 3 dissenters equal space to appear even-handed. Minority views are still reported.
3. **Report counts, not generalisations.** Use "7 of 12 parents", not "most people". Never imply a qualitative sample represents a wider population.
4. **Describe the research, not the world.** The story reports *what participants in this research said*, not what is true about the topic (e.g. vaccine safety).
5. **Show exclusions.** What the AI chose not to use, and why, is visible.
6. **Confidence comes from stored data.** Every weighting judgement is recorded as a field on a record, not hidden inside a prompt, so it can be inspected and challenged.
7. **Reuse is not corroboration.** A quote cited in many places is still one person speaking. How often a quote has been used is shown, never counted as support. Only different people, independently saying the same thing, adds weight. Heavy reuse of one voice is flagged, e.g. "Used in 6 reports; this is one parent."
8. **Fact and inference look different.** A recorded fact (this passage was cited in that report) and an AI judgement (this passage is similar to that one) are never drawn or worded the same way.

---

## 6. How it works

### 6.1 Data model (outline)

```
Study ── Participant ── Passage ── Annotation
                           │
                           ├── Use ──► Story · Insight · Report      (fact: where it was cited)
                           └── Similar ──► Passage                    (AI judgement: same idea, another person)
```

**Passages are the permanent unit.** Positions and groupings exist only inside a Story, for that question. The same passages group differently under a different question.

| Entity | Key fields |
|---|---|
| **Study** | Title, date, method (interview, survey, diary…), sample size, recruitment, commissioned by / purpose, source and licence |
| **Participant** | Anonymised ID, study, any available profile details |
| **Passage** | A speaker turn or short exchange: text, speaker, timestamp or position in transcript, link to the passages before and after, optional media reference with start/end times (for clips) |
| **Annotation** | See 6.2. One per passage, created by AI at indexing time; records whether it was made by AI or corrected by a researcher, and by whom |
| **Question / Story** | The user's question, retrieved passages, assessments, the positions grouped for this question, the generated story, excluded evidence and reasons, the prompts used, generation date, out-of-date flag (see 3.1). Every saved story records the passages it cited, so past searches become part of each quote's history. |
| **Insight** | A researcher's finding: title, summary, author, date, the passages it cites. Imported or entered by a researcher; never created by the AI. |
| **Report** | A published or shared document: title, author, date, where it was published, the passages and insights it cites. |
| **Use** | A recorded link from a passage to a story, insight or report that cited it, with **how it was framed there** (the claim it was used to support) and whether that framing fits the passage's context (see 6.5). |
| **Similar** | An AI judgement that two passages from *different participants* express the same idea, with a reason and confidence. Calculated when passages are indexed and refreshed as new studies are added. |
| **Flag** | Who raised it, what it points at (quote, annotation, story sentence), comment, status (open / accepted / dismissed), researcher's response |

### 6.2 When a transcript is added (indexing, done once)

The expensive judgement happens here, so that searching is fast and consistent.

For each passage, Claude reads it **together with the conversation around it** and records:

- **What prompted it:** the interviewer's question, and whether it was leading.
- **Type of statement:** first-hand experience · second-hand / heard from others · hypothetical · quoting someone else · joke or sarcasm · general opinion.
- **Subject:** who or what it is actually about (self, own child, a relative, people in general…).
- **Topics and stance:** what it discusses and what position it takes.
- **Context notes:** e.g. "reverses this view at 34:10", "talking about their sister's child".
- **Semantic index entry:** so passages can be found by meaning.

### 6.3 When a question is asked (search)

The question is treated as **a claim to test, not a phrase to match**. "Are people afraid to vaccinate their children?" should find "I've never really trusted the school vaccination programme" even though it contains neither word, and should exclude "I was afraid of needles as a kid" even though it contains both ideas. When the evidence points somewhere slightly different from the question's wording, the story says so, e.g. "Parents described distrust more than fear."

1. **Find** candidate passages by meaning.
2. **Assess** each one *against this question*, using its stored annotation: relevance, direction (supports / contradicts / complicates / not relevant) and how directly it bears on the question. Record a reason for every exclusion.
3. **Group** relevant passages into positions for this question only. Position labels are the AI's suggestions and are stored with the story, not as part of the repository.
4. **Weigh** each position on the dimensions in 6.4.
5. **Write** the story with inline quotes, confidence statements and gaps.
6. **Check** every quote against trust rule 1; remove any that fail and revise the text if needed.

### 6.4 Weighting dimensions

| Dimension | Question it answers |
|---|---|
| **Independence / corroboration** | How many *separate* participants and studies say the same thing? (Ten quotes from one person count as one voice. Reuse of one quote across reports counts as nothing; see trust rule 7.) |
| **Researcher vetting** | Has a researcher coded this passage into an insight, having read it in context? A mild signal, not proof. |
| **Directness** | First-hand experience, or hearsay or hypothetical? |
| **Prompting** | Volunteered, or a response to a leading question? |
| **Consistency** | Does the participant hold this view throughout, or contradict it? |
| **Recency** | How old is the study, and does that matter for this question? |
| **Study quality** | Method, sample size, recruitment and purpose of the study |

How often a quote has been reused is **not** a weighting dimension. It is shown in the graph (section 7) and can trigger an over-reliance warning, but it never raises confidence.

### 6.5 Framing check on past use

When a passage has been cited in an earlier story, insight or report, the system compares **the claim it was used to support there** with **what the passage means in context**. If they don't match (for example, a report uses a quote as evidence of fear when the participant was describing distrust of the school), the Use link is marked **possible misframing** with a short reason. This catches out-of-context citation, the problem in section 2, in material that already exists.

---

## 7. Knowledge graph

The graph is a space of **quotes**, not boxes or insights. It exists to let a stakeholder become curious about a quote and follow that curiosity.

### 7.1 What's on screen

- **The question** sits at the centre.
- **Quotes** float around it as circles, clustered by which way they point (supports / contradicts / complicates) and by the positions grouped for this question. Size and solidity reflect the weighting in 6.4: well-corroborated, first-hand evidence is large and solid; thin or doubtful evidence is small and faint.
- **Gaps** ("no evidence from parents of children under 1") appear as empty, outlined shapes.

### 7.2 Two kinds of line from every quote

| Line | Means | Style | Leads to |
|---|---|---|---|
| **Used in** | This exact passage was cited there (fact, from the Use records) | Solid | An earlier search, a researcher's insight, a published report. Lines marked as possible misframing (6.5) are highlighted. |
| **Similar** | Another participant said something like this (AI judgement, from the Similar records) | Faint, dashed | Another quote, from another person or study |

Following a line brings the thing at the other end into view: an earlier story with its own quotes, an insight with the passages it cites, a report with what it cited. The galaxy grows outward from what you choose to follow. A quote with many "used in" lines but few "similar" lines is shown with an over-reliance warning (trust rule 7).

### 7.3 From ideas to sources

Lines connect ideas; they don't take you to the original data. To reach the source, you **click the quote**. Its card shows:

- the study, participant and timestamp;
- the **clip placeholder** (4.1);
- the passage with the conversation before and after it;
- the AI's annotation and the weighting behind the quote's size;
- every place it has been used, with how it was framed there.

From the card you can **open the study** in a side panel (or a new window). The study panel lists its details, participants and transcript, and you can move through its passages and participants. That switches you from exploring *ideas* to exploring *sources*, while the graph stays where you left it.

### 7.4 To decide by prototyping

- What happens when a quote is expanded: do similar quotes join its cluster, or appear as new neighbours?
- How much of the galaxy to show at once before it becomes noise.
- Whether the earlier views (Topic map, People, Time) are still needed, or are covered by following lines.

---

## 8. Test data

Open-source interview transcripts in which parents discuss vaccinating their children. A sensitive, many-sided topic is a good stress test for balance and context.

To confirm before building the import step:
- Format: plain text or structured? Speaker labels? Timestamps? Any audio or video (otherwise "clips" are text excerpts)?
- Study details available, or entered by hand?
- Licence allows reuse; participants are anonymised.

---

## 9. What success looks like for the experiment

- **Context traps are caught.** We plant deliberately misleading passages (hypotheticals, sarcasm, talk about someone else, later reversals). The pipeline excludes them or labels them correctly in nearly all cases.
- **No citation fails the check.** Every quote in a story appears word for word and supports its sentence when reviewed by hand.
- **Proportions are right.** Positions in the story match a hand count of the transcripts.
- **Meaning, not keywords.** For each test question, relevant passages that share none of its words are found, and passages that share its words but not its meaning are excluded.
- **Misframing is caught.** A planted report that cites quotes out of context has those uses marked as possible misframing.
- **Checking is fast.** Any claim in the story can be checked against its context in under 30 seconds.
- **The gut test.** After reading a story and exploring it, you would rely on it to inform a real decision.

---

## 10. Out of scope (for now)

- Integration with Dovetail or any other product; this is a standalone prototype.
- Real accounts, login, teams and sharing. The MVP uses a simple **Viewer / Researcher switch** to demonstrate the two roles.
- Real video and audio playback. The MVP shows clip placeholders only (4.1).
- Importing real insights and reports. The MVP uses a few invented ones (e.g. two researcher insights and one published report citing passages from the test data) to demonstrate "used in" lines and the misframing check.
- Formal argument structures from the previous PRD: Toulmin warrants, AIF / JSON-LD export, multiple edge types.

---

## 11. Open questions

1. Graph details to settle by prototyping (7.4).
2. Transcript format and available study details (section 8).
3. Which search service to use for finding passages by meaning: a hosted one (e.g. Voyage) or one running locally.
4. Model choice and acceptable cost per question: Claude Opus 5.5 by default, or Sonnet 5.5 if cost matters more than quality.
5. How strict "similar" should be: same idea in the same direction only, or also the same idea expressed for and against?
6. Biggest risk to test first: does assessing passages against a question (6.3, step 2) hold up on the real transcripts? A quick test with 3–4 real hypotheses should come before most of the interface work.
