# Brief: Huddle chat loop

**Output:** 1280×720, 12.0 s, seamless loop. Flat UI animation of Huddle, a shared prompt box. No camera moves, no 3D, no added decoration.

Lay the UI out at **1024×576 and scale it 1.25×** to fill 1280×720. All sizes below are in 1024×576 px.

## Fonts

Local files in `./fonts` (from the google/fonts repository, licences beside them). No web font requests.

- `fonts/Inter.ttf` (variable)
- `fonts/JetBrainsMono.ttf` (variable)
- `fonts/Schoolbell-Regular.ttf`

| Use | Font |
|---|---|
| "Huddle" logo | Schoolbell 400, 28px, line-height 1 |
| UI text and messages | Inter 400/500 |
| Text being typed, cursor name labels | JetBrains Mono 400/600 |

## Colors

| Token | Hex |
|---|---|
| Background | `#ffffff` |
| Text | `#1a1a1a` |
| Muted text | `#6b7280` |
| Border | `#e5e7eb` |
| User message bubble | `#f3f4f6` |
| Send button | `#2563eb` |
| Connected dot | `#22c55e` |
| Shadow | `0 8px 28px rgba(15,23,42,0.08)` |

## People

| Name | Color | Icon shape | Eyes | Pupils look |
|---|---|---|---|---|
| Curious Otter | `#FF6B9A` pink | flower | sleepy | left |
| Sunny Fox | `#3B82F6` blue | rounded square | tall | up |
| Calm Panda | `#22C55E` green | bean | round | left |

Icons are flat blobs in a 64×64 viewBox, no outline.

- Flower: circles r=10 at (32,18) (46,26) (46,42) (32,50) (18,42) (18,26), plus r=12 at (32,34).
- Rounded square: rect x=10 y=10 w=44 h=44 rx=14.
- Bean: path `M20 14c10-8 28-6 32 8 4 14-4 28-16 34-12 6-26 0-30-12-4-12 4-24 14-30z`
- Eyes centred at (24,30) and (40,30), pupils `#111`, offset 2.2 toward the look direction.
  - round: white circle r=7.5, pupil r=3.2
  - tall: white ellipse 5.5×9, pupil r=2.8
  - sleepy: two `#111` arcs, stroke 2.5 (`M16 30c2-6 10-6 14 0`, `M34 30c2-6 10-6 14 0`), pupil r=2.2 one px lower
- Idle motion: bob 2.5px up with a ±2° tilt every 2.4 s; blink every 4 s; small pupil glance every 6 s. Offset each person's phase. All periods divide 12 s, so the idle motion loops.

## Layout

**Top bar**, 56px tall, 1px bottom border, 16px side padding, three columns (`1fr auto 1fr`):
- Left: "Huddle" logo.
- Center: room name **Team offsite**, Inter 500 15.2px, with a muted 13px `✎` after it on a faint `#f3f4f6` rounded (8px) hover background, so it reads as editable.
- Right, 8px gaps: pill "Shared key" (1px border, Inter 500 11.2px muted, with a small three-blob icon), 8px green dot, "Invite" pill (1px border, Inter 500 12.8px), stack of 28px avatars overlapping by 10px, each with a 2px white ring.

**Chat column:** 720px wide, centred, fills the space between the top bar and the composer. 20px top padding, 20px between messages.

**Composer**, 720px wide, centred, 16px from the bottom:
- Presence row above the box: 22px avatars, overlapping by 8px, 9px below them.
- Box: white, 1px border, radius 24px, the shadow above, padding 9px 9px 9px 12px.
- Text area: JetBrains Mono 14px, line-height 1.4, grows upward from 1 line to 3 lines.
- Send: 40px blue circle at bottom right, white right-arrow (`M5 12h12M13 6l6 6-6 6`, stroke 2.2, round caps, 18px). At 45% opacity while the box is empty.

**User message:** right aligned. Bubble `#f3f4f6`, radius 18px, padding 11px 15px, Inter 15.2px, line-height 1.45, max width 544px, line breaks kept. The sender's 22px avatar sits to the **right** of the bubble, bottom aligned, 8px gap.

**AI answer:** left aligned, **no bubble and no avatar**. Plain Inter 15.2px, line-height 1.55, line breaks kept. No markdown formatting.

**Stats chips** under the answer: `first 0.6s` and `total 2.8s`. 11.5px muted on `#f9fafb`, 1px border, fully rounded.

## Cursors

Each person has a text caret inside the composer: a 2px vertical line in their color with a 6px dot on top, and a name label beside it (their color as fill, `#111827` text, JetBrains Mono 600 10.4px, padding 1px 6px, radius 4px).

## Exact text

**Prompt** (three lines, one per person):

```
Plan a one-day offsite for our team of six.
Keep it under $500 and walkable.
Add a rainy-day backup.
```

- Line 1: Curious Otter
- Line 2: Sunny Fox
- Line 3: Calm Panda

**Answer:**

```
Here's a simple plan:

10:00  Coffee and planning at a café
12:00  Lunch at a nearby food hall
14:00  Park walk and team game
16:00  Wrap up over ice cream

About $420 in total. If it rains, swap the park for a board game café.
```

## Timeline

| Time (s) | What happens |
|---|---|
| 0.0 | Pure white frame. |
| 0.0–0.6 | Top bar and empty composer fade in and rise 14px. |
| 0.6, 1.0, 1.4 | Curious Otter, Sunny Fox, Calm Panda join: avatar pops into the top stack and presence row with a small spring, and their caret appears in the box. |
| 2.0–4.1 | Curious Otter types line 1. The other two carets drift between positions in the existing text. |
| 4.1–5.6 | Sunny Fox presses Enter and types line 2. |
| 5.6–6.7 | Calm Panda types line 3. |
| 6.7–7.0 | All three carets rest. Send button is fully opaque. |
| 7.0–7.3 | Calm Panda hits send: the button presses to 94% and releases. |
| 7.3–8.0 | The text leaves the box, the box shrinks to one line, and the prompt rises into the chat as a message with Calm Panda's icon (spring: stiffness 420, damping 28). |
| 8.0–8.3 | A muted `…` shows where the answer will start. |
| 8.3–10.8 | The answer streams in word-sized tokens with uneven timing, in short bursts. Text appears instantly, with no per-token fade. |
| 10.8–11.0 | Stats chips fade in. |
| 11.0–11.4 | Hold. |
| 11.4–12.0 | Everything fades and drifts down 10px to pure white, easing `cubic-bezier(0.22, 1, 0.36, 1)`. |

## Loop rule

Frame 12.0 must equal frame 0.0: pure white, empty chat, empty composer, nobody in the room.

## Where this differs from the real app

Chosen for the video; change any you'd rather keep true to the product.

- Caret name labels stay visible. In the app they show only on hover.
- The room name's `✎` and hover background stay visible. In the app they show only on hover.
- Each person types on their own line. The app's editor doesn't wrap long lines.
- The view is a neutral observer: no local black caret, no host crown or lock, no API key panel or "Host key active" line.
- The text is a scripted example, not real model output.

*Source: `huddle/client/src` (`index.css`, `App.css`, `avatar.tsx`, `components/`) and `server/src/handlers/run.ts`.*

## Playful pass

Layout, colors, exact text, icon shapes, icon colors and the 12 s loop are unchanged. Where this section and the timeline above disagree, this section wins.

### Size

Icons rest small (22px in the presence row, 28px in the top stack). When they act, the presence-row icons grow up to 64px (typist or sender 64, the others 54) and spread to 72px spacing so they don't overlap, then settle back. They stay bottom aligned above the composer.

### Eyes

- While someone types, the other two widen their eyes and their pupils track that person's caret. The typist watches their own caret.
- A quick glance at each other at about 3.3, 5.0 and 6.5 s.
- Blinks are out of sync: periods of 3, 4 and 6 s with different offsets.
- After send, all three show happy arc eyes for a beat.
- During streaming, pupils follow the newest word.
- Sleepy eyes (Curious Otter) have no whites, so "widen" means the lids lift and the pupils grow.

### Timeline

| Time (s) | Moment |
|---|---|
| 0.0 | Pure white. |
| 0.0–0.5 | Top bar and empty composer fade and rise in. |
| 0.15 / 0.55 / 0.95 | Otter, Fox, Panda each pop in big (96px) mid-screen with squash and stretch, hop once, then arc into their slot in the top stack and the presence row. Each takes about 1 s. Their caret appears on landing. |
| 2.0 | Presence icons grow. The typist bounces at the start of each line; the other two lean 4° toward them. |
| 2.0–4.1 | Otter types line 1. |
| 4.1–5.6 | Fox types line 2. |
| 5.6–6.7 | Panda types line 3. |
| 7.0–7.25 | Panda squashes and hits send. |
| 7.3–8.0 | The prompt rises into the chat. All three hop together with happy arc eyes. |
| 8.0–9.55 | `…`, then the answer streams from 8.3. All three bob gently on each token. |
| 9.55–10.0 | Stats chips fade in; a short hold. |
| 10.0–10.35 | The whole chat UI fades away. |
| 10.1–10.65 | A big "Huddle" (Schoolbell 120px, `#1a1a1a`) springs in at the centre. The three icons leap from the presence row to spots around it: Otter left, Fox on top, Panda right, 88px each. |
| 10.65–11.6 | The icons keep bouncing around the word with squash on each landing. Happy arc eyes from 11.0. |
| 11.6–11.93 | Word and icons fade to pure white. |
| 11.93–12.0 | Pure white, so frame 12.0 equals frame 0.0. |
