# Portfolio V2 

Lucio Villena's portfolio. Black ink fireworks open over a pale arena sky, inspired by the arena sequence in *Dune: Part Two*. Each chapter is a later moment of the same explosion: the ring, the crust, the lace, the drops, the trace. The page ends with the ground flooding black and pale bursts opening inside it.

Built with **Next.js 16 (App Router)**, **React 19** and **TypeScript**. No UI, animation or 3D libraries: the ink is a hand-written WebGL shader and canvas engine.

## Run it

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

Production build:

```bash
npm run build
npm start
```

`npm run typecheck` runs the TypeScript compiler on its own.

## Make the contact form send

The contact form sends through [Web3Forms](https://web3forms.com) (free).

1. Go to web3forms.com, enter `luciovillena7@gmail.com`, and they email you an access key.
2. Copy `.env.example` to `.env.local` and paste the key:
   ```
   NEXT_PUBLIC_WEB3FORMS_KEY=your-key-here
   ```
3. Restart `npm run dev`. On your host (Vercel, Netlify…), add the same variable in the project's environment settings.

Without a key, or if the service can't be reached, the form says the message was **not** sent and offers your address, a pre-filled email link and Copy buttons. It only shows "Message received" when Web3Forms confirms the send. Visitors' unsent drafts are kept in their browser.

## Edit the content

Everything the site says is in **`content/site.ts`**: hero credits, about text, projects, stack, career path, contact intro, and links. Give a project `code` or `demo` to add a link under it. The résumé is `public/docs/Resume_Lucio_Ruben_Villena.pdf`; replace that file to update it.

## How it's put together

```
app/
  layout.tsx          fonts (next/font/local), metadata, the pre-paint boot script (theme + reveal)
  page.tsx            the page: ink layers, nav, hero, five chapters, footer
  fonts/              bundled woff2 files (Arimo, Barlow, JetBrains Mono; SIL OFL, see LICENSES.txt)
components/
  InkLayers.tsx       the fixed sky, canvases and texture; starts the engine; the ink filters for type
  Arena.tsx           the ribbed arena rim in the hero (SVG, generated at build time)
  Nav.tsx             nav and the Daylight/Nightmode theme toggle (remembered)
  Hero.tsx, Footer.tsx, Chapter.tsx, Credit.tsx
  sections/           About, Projects, Stack, CareerPath, Contact (+ ContactForm client component)
content/site.ts       all copy and data
lib/ink/
  engine.ts           layout, scroll timeline, shells, drops, input (see the header comment)
  renderer.ts         the WebGL shaders: the burst and the flood
  burst-event.ts      requestBurst() — lets any component set off a burst
public/docs/          the résumé PDF
styles/               tokens, base type, layers, sections, contact form
```

**The bursts.** The shader draws a burst from one number, its moment `t`: 0.1 a black ring with a window of sky at its heart, 0.2 a solid disc, 0.3 a crust tearing off, 0.4 lace, 0.55 strands beading up, 0.7 separate drops, 1.0 a grey trace. *Hanging* bursts open fast, then slow almost to a stop at a chosen moment, and scrolling pushes them on. The main one in each section also turns slowly in place, like a globe on a tilted axis, and spins faster as you scroll down. *Live* bursts play through and are gone in under three seconds. Good places to tune:

| What | Where |
| --- | --- |
| Which moment each chapter shows | `STAGES` in `lib/ink/engine.ts` |
| How fast bursts open | `RATE` in `lib/ink/engine.ts` |
| How fast the main bursts turn, at rest and while scrolling, and how long they coast when thrown | `TURN` in `lib/ink/engine.ts` |
| How often small shells go up | `ambient()` in `lib/ink/engine.ts` |
| How the ink tears, beads and fades | the `ramp(...)` lines in `lib/ink/renderer.ts` |
| Sky, ink and arena colours | `styles/tokens.css` |

**Playing with it.** Clicking open sky sets off a burst. Pressing and holding swells a shell under the cursor; letting go sets it off, sized by the hold. Dragging lays a string of small bursts. The main burst in each section can be held and spun like a globe: the ink follows the pointer, and let go in motion it coasts, then settles back to its slow turn. On touch screens a tap on open sky bursts, a sideways swipe on a globe spins it, and other drags scroll. Ink tears apart before it reaches text, so nothing is ever drawn across a paragraph. Every page load picks a new random seed for the shapes and positions (kept for the visit, so resizing doesn't reshuffle it).

**Chapters** render with a `dormant` class, and the engine removes it when their burst goes off. A tiny script in `layout.tsx` adds `inked` to `<html>` before first paint, so the hiding only happens when JavaScript runs. With `prefers-reduced-motion`, every burst is already hanging and everything shows at once. Without WebGL the page still works; it just has the drops and not the ink. On a slow GPU the ink drops to a lower resolution instead of dropping frames.

**Themes.** The pale arena is the default and Nightmode is a true inversion (white ink on black). To make Nightmode the default, change `==='dark'` to `!=='light'` in the boot script in `app/layout.tsx`.

**Type** is Helvetica Neue Bold (Arimo, a Helvetica-metric face, wherever Helvetica isn't installed, e.g. Windows) for credits, Barlow for prose, and JetBrains Mono for meta. Credits land as blots that draw themselves in to the letterforms (SVG filters in `InkLayers.tsx`, keyframes in `base.css`). Type and greys come from the Cordyceps design system artifact, which still describes the earlier slime-mold look.

## Deploy

Any Next.js host works. On Vercel: import the repo, add `NEXT_PUBLIC_WEB3FORMS_KEY`, deploy. The page is fully static (`○ /` in the build output).

## Notes

- `LastOfUsOpening.mp4` (the reference video) is git-ignored, so it stays on your machine.
- The original design was prototyped as a single HTML page. This repo is the same site split into components.
