# HOW’D Website Redesign Implementation Plan

> **For agentic workers:** Execute task-by-task. Each part ends in a commit.

**Goal:** Redesign the live HOW’D website as a selection-first studio so visitors can try the product immediately and the site looks deliberately designed.

**Architecture:** Keep the static Next.js export and existing lesson/player logic. Replace the dark mint theme with studio tokens, put a live lesson on the homepage, and restyle demo/player chrome around the footage.

**Tech Stack:** Next.js App Router static export, React 19, Tailwind CSS 4, Playwright, next/font/google.

---

## File map

- Modify: `web/src/app/globals.css`, `web/src/app/layout.tsx`, `web/src/app/icon.svg`
- Modify: `web/src/selection/CanvasOverlay.tsx` crop color
- Create: `web/src/app/SiteHeader.tsx`, `web/src/app/HeroLesson.tsx`
- Modify: `web/src/app/page.tsx`, `home.css`, `Walkthrough.tsx`, `FindLesson.tsx`
- Modify: `web/src/Studio.tsx`, `web/src/playback/Player.tsx`, `History.tsx`, `YoutubePanel.tsx`
- Modify: `web/tests/e2e/home.spec.ts`

## Task 1: Design tokens and identity

**Files:** `globals.css`, `layout.tsx`, `icon.svg`, `CanvasOverlay.tsx`, accent button text classes

- [ ] Replace mint/dark tokens with studio paper, ink, crop, and stage colors
- [ ] Load Newsreader, IBM Plex Sans, IBM Plex Mono
- [ ] Recolor the crop overlay and favicon
- [ ] Keep existing pages usable on the new tokens
- [ ] Commit: `feat(web): adopt studio tokens, type, and crop identity`

## Task 2: Homepage selection-first

**Files:** `page.tsx`, `HeroLesson.tsx`, `SiteHeader.tsx`, `home.css`, `FindLesson.tsx`, `home.spec.ts`

- [ ] Shared header with Demo and Install
- [ ] Hero copy plus live Art/Design/Math lesson
- [ ] Recordings, lookup, install, credits restyled
- [ ] Rewrite homepage tests around the live lesson, download, and lookup
- [ ] Commit: `feat(web): open the homepage on a live selectable lesson`

## Task 3: Demo and studio chrome

**Files:** `Studio.tsx`, `demo/page.tsx`

- [ ] Screening-room layout for Art/Design/Math recordings
- [ ] Lesson studio header, loading, and error states
- [ ] Keep category buttons, recording select, YouTube lookup, and Try it yourself
- [ ] Commit: `feat(web): restyle demo screening room and lesson studio`

## Task 4: Player polish

**Files:** `Player.tsx`, `History.tsx`, `YoutubePanel.tsx`

- [ ] Stage chrome around footage, quieter lesson panel, designed empty/select states
- [ ] Compact mode when the player is embedded on the homepage
- [ ] Mobile canvas-first layout
- [ ] Commit: `feat(web): refine lesson player chrome and mobile layout`

## Task 5: Verify

- [ ] `npm.cmd --prefix web run typecheck`
- [ ] `npm.cmd --prefix web test`
- [ ] `npm.cmd --prefix web run build`
- [ ] `npm.cmd --prefix web run test:e2e`
- [ ] Browser check `/`, `/demo/`, `/demo/?lesson=portrait` on desktop and mobile
- [ ] Commit only if verification fixes remain

## Out of scope

Chrome extension UI, engine, lesson packages, deployment.
