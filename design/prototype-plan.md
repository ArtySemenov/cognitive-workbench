# Prototype plan: the evidence galaxy

How we get from the static canvas designs to a live prototype that pushes the visuals, based on `design/inspiration/inspo.md`.

## The big idea

**The galaxy is always there.** The whole app is one dark space. The story, quotes, sources and reports are translucent windows floating over it, and they can overlap like windows on a desktop. Asking a question doesn't open a page; it brings a cluster of orbs into view and opens the story window in front of it. Clicking a quote in the story slides the window aside and flies the camera to that orb.

This takes the best of the references and drops what you didn't like:

| From | Keep | Avoid |
|---|---|---|
| Blackbook | Switch between 2D and 3D; filters | Auto-rotation; clicking a node leaves the page |
| VivaGraph | Click highlights a node's neighbours and shows its details | Flatness |
| Interstellar Space: Genesis | Filled territories around nodes that belong together | |
| Stellaris, No Man's Sky | A map you navigate calmly, with readable labels at every zoom; an outliner list beside the map | |
| 3d-force-graph | The layout physics | Fiddly opening of nodes: tiny targets, no way to step between them |
| wiki-crawl | Visual energy | Sprawl: we show this question's evidence and one ring of connections, and expand only on request |
| Awwwards image | An assistant you can ask about the graph | (Later phase) |
| Three.js interactive cubes | Instanced nodes: one draw call for every orb, smooth at hundreds | |

## Design brief (from your direction)

- **Dark only.** A deep blue-violet ground, not black, with slow nebula gradients far behind.
- **Colour always means something: the study method.** Four muted hues. Orbs from the same kind of study share a colour, so you can see at a glance whether an answer rests on interviews alone or on several methods. Clicking a method in the legend dims the others. Reports, insights and earlier searches aren't evidence, so they're pale rings, not coloured orbs.

  | Method | Hue | In the test data |
  |---|---|---|
  | Interviews | Coral `#F2A07B` | Study 1 (2020 parent interviews), study 4 (campaign interviews) |
  | Surveys | Sky `#7FB7E8` | Study 2, the school spray survey |
  | Workshops (focus groups, co-design) | Lavender `#B79CF2` | Study 3, the nurses' focus group |
  | Other | Mint `#7FD6B9` | None yet |
- **The map has three layers.** Studies (where evidence came from) sit in a row along the bottom, each quote joined to its study by a faint line in the method colour. Topics are in the middle: each topic's quotes are joined as a constellation. Reports, insights and earlier searches (where evidence has been used) sit above.
- **The write-up is a window.** The top-left window holds the written answer. Each quote in it is a highlight; clicking one selects its orb and flies there.
- **Selecting anything opens a details panel** on the right: for a quote, the full text, who said it, the clip, how it was read, its context in the transcript, where it's been used (with framing verdicts) and its study; for a report, its quotes and verdicts; for a study, its details, quality notes and quotes.
- **Territories.** Each position (a group of evidence for this question, such as "distrust of school delivery") is a filled, see-through, colourless glow around its orbs with a flat label, as in Interstellar Space: Genesis. A territory with several colours inside it is backed by several methods.
- **Direction is placement.** "Points to yes" sits on one side of the question, "points to no" on the other, and "complicates" between them.
- **Depth means strength.** Strong, first-hand, independent evidence floats near and sharp. Weak, second-hand or leading-question evidence sits further back and softer. Left-out passages are faint dust, switched off by default.
- **Lines.**
  - "Cited there" is a fine solid line with slow particles flowing towards the report.
  - "Similar" is a faint dotted line.
  - "Possible misframing" pulses a muted red.
- **Navigation, borrowed from space games.**
  - Every orb has a generous invisible hit area, and hovering snaps a target ring onto the nearest orb, so you never have to hit a pixel.
  - One click selects and flies the camera to it. A second click, or Enter, opens its window.
  - Tab and the arrow keys step to the next orb in the same position; Esc steps back out; Home returns to the whole galaxy.
  - An outliner on the left (as in Stellaris) lists positions and their evidence. Clicking an entry flies there, so you never need to hunt in 3D.
  - Semantic zoom: far away you see position names only; closer in, orb labels appear.
- **Windows.** Clicking something opens a modal-style window over the galaxy that you can drag out of the way. Glass panels with gentle gradients, blurred background and smooth (not bubbly) corners, about 14–18px radius. They can be dragged, overlap, and stay open side by side: a quote, its study and a report at once.
- **Motion.**
  - The camera never moves on its own.
  - Orbs breathe very slightly.
  - Every camera move is a soft, eased flight under a second long.
  - Everything respects "reduce motion".
- **Calm with a hint of dopamine.** Colour is saturated only where it matters (a selected orb, a warning), muted everywhere else.
- **Type.** Inter throughout, with tabular numbers for timestamps and counts.
- **Readable first.** Text never sits inside the 3D scene; labels and windows are a flat layer over it. One button flattens the galaxy into 2D for calm reading.
- **Tightly scoped.** At most about 60 orbs on screen. Connections beyond the first ring appear only when you follow a line.

## Technology

| Need | Choice | Why |
|---|---|---|
| App | Vite + React + TypeScript in a new `prototype/` folder | Fast reloads; nothing else in the repo to fit around |
| 3D | three.js through react-three-fiber, with drei | The scene as React components; camera controls, flat text overlays and lines from drei |
| Orbs | Instanced meshes with a soft glow shader | Per the cubes example: hundreds of orbs at full frame rate |
| Layout | d3-force-3d (the engine inside 3d-force-graph) | Same physics, but we control it. 2D mode is the same layout with depth forced to zero, animated |
| Territories | Soft additive sprites, or a small metaball shader if sprites look cheap | Filled, see-through regions |
| Glow and depth | @react-three/postprocessing: bloom, vignette, gentle depth of field | The galaxy look without heavy lifting |
| Tuning | Leva panel | You adjust colours, glow, spacing, line style, motion and depth with sliders |
| State | zustand | Selection, open windows, filters, 2D or 3D |
| Windows | Plain React and CSS over the canvas (backdrop-filter glass) | Crisp text, real buttons, accessible |

We're not using 3d-force-graph as the base: territories, windows and the 2D/3D morph need more control than it gives. Its layout engine is still the same.

## Data

The judging test hasn't run, so the prototype uses judgements written by hand from the answer key, which is what we would expect the system to produce. A small script exports one `graph.json`:

- **Question node.**
- **Passages:** text, study, participant, direction, position, weight (0–1), flags (second-hand, leading, reversed, other vaccine), kept or left out with the reason.
- **Positions:** name and a short summary.
- **Methods:** each study has one of the five method types, which sets its colour.
- **Studies, insights, reports and earlier searches.**
- **Links:**
  - "cited in", with the framing it was used for and a verdict (fair, one-sided, possible misframing);
  - "similar", written by hand for now;
  - "belongs to position".

This uses the real 2020 transcripts plus our invented studies, as on the canvas.

## Phases

Each phase ends with something to open in the browser and react to.

1. **Data and an empty galaxy.** Export `graph.json`. Dark space, nebula background, orbs placed by the layout, a camera you can orbit (no auto-rotation), hover labels. You can tell whether the space feels right.
2. **Meaning.** Direction sides, depth by strength, colours by method, territories, the three line styles, left-out dust behind a toggle. The Leva panel goes in here.
3. **Interaction.**
   - The space-game navigation above: snapping target, click to fly, keyboard stepping, the outliner, semantic zoom.
   - A selected orb's neighbours light up and everything else dims.
   - Follow a line to a report: the report becomes the centre, with its quotes and their verdicts.
   - The 2D/3D toggle, and filters (study, statement type, show left out).
4. **Windows.** Glass windows for a quote (clip placeholder, context, how the AI read it), a source (study and transcript), and a report. They're draggable and overlapping, and several can be open at once.
5. **The story over the galaxy.** The Ask screen and the story as windows over the galaxy, not pages. When the story appears, its quotes fly out of the text into their orbs. Clicking a quote chip goes to its orb. The researcher view comes later.
6. **Optional: ask the graph.** A chat bar ("show me only first-hand evidence", "why was this left out?") with scripted answers to show the idea.

## Decisions

1. **Navigation** must be easier than 3d-force-graph, borrowing from space games (see the brief).
2. **Colour** always means something. For now it means study method, in five types.
3. **The story and everything else** are windows over the galaxy that you can move out of the way.
4. **Typeface:** Inter.
