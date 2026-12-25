# HOW’D website redesign

**Direction:** Selection-first studio (approved approach 3)

**Subject:** HOW’D lets a learner pause on a finished detail, select it, and replay the original moments that made it.

**Audience:** Hackathon judges first, then people learning from YouTube tutorials.

**Page job:** Let a visitor understand and try the product in the first viewport.

## Visual system

- Paper `#EEF1F4`, panel `#F8F9FB`, raised `#E4E8EE`, ink `#1B1E24`, muted `#5C6470`, line `#CFD5DE`
- Crop `#C4332A` used for selection, primary actions, and the brand mark
- Stage `#171A1F` behind footage so recordings stay the brightest surface
- Newsreader for headlines, IBM Plex Sans for UI, IBM Plex Mono for timestamps
- Signature: the crop rectangle. Selection is the product, so the box is the identity.

## Pages

1. `/` opens on a live interactive lesson with Art, Design, and Math. Recordings, lookup, install, and credits follow.
2. `/demo/` is a screening room for the three Chrome recordings, with a clear path into the interactive lesson.
3. `/demo/?lesson=` keeps current player behavior with quieter chrome, a designed loading state, and canvas-first mobile layout.

## Constraints

- Keep URLs, lesson packages, playback, lookup, ZIP download, licenses, and reduced-motion behavior.
- Do not change detection, timestamps, or the Chrome extension UI.
- Preserve Playwright accessible names used by existing tests unless a homepage test is rewritten for the live lesson.
