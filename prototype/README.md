# Evidence galaxy prototype

A live prototype of the evidence galaxy. The plan and design decisions are in `../design/prototype-plan.md`.

## Run it

```
npm install
npm run dev
```

Then open the address Vite prints.

## Data

`public/graph.json` is generated from `../data/` by `python ../scripts/export_graph.py`. The judgements in it (direction, position, weight, flags) are written by hand from the answer key, not produced by the model. Rerun the script after changing the test data.

## Controls

- Drag to orbit, scroll to zoom, right-drag to pan.
- Hovering snaps a target onto the nearest orb, so you don't have to hit it exactly. Click to fly to it.
- ← and → step through the kept evidence; Tab steps within the current group; Esc or H goes back home.
- `?select=<passage id>` in the address opens with that orb selected, for example `?select=s2-r06-t002`.
- The **Tune** panel (bottom right) adjusts glow, orb size, bloom, nebula, stars, breathing and spacing.

## Where things are

- `src/layout.ts`: the layout (d3-force-3d). Evidence settles round its groups first; reports, insights and earlier searches settle round it afterwards, so their lines never drag evidence out of place.
- `src/Galaxy.tsx`: the scene (nebula, orbs drawn in one batch, lines, labels, navigation).
- `src/App.tsx`: the flat overlay (question, method legend, toggles).
