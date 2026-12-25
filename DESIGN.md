---
name: Mashaweer
description: Cairo enamel street signs. Petrol-blue enamel shell, white lettering, deep petrol ink on a pale grey-teal ground; shared by admin, shop, and courier apps.
colors:
  sign: "#0A5677"
  sign-deep: "#073F58"
  sign-tint: "#E5F1F6"
  on-sign: "#FFFFFF"
  on-sign-muted: "#BFD9E5"
  sign-keyline: "rgba(255,255,255,0.55)"
  ink: "#10232B"
  ink-soft: "#31454D"
  muted: "#586A71"
  line: "#D5DFE3"
  line-strong: "#B3C3CA"
  ground: "#F1F5F6"
  surface: "#FFFFFF"
  success: "#137A3F"
  success-bg: "#E6F4EC"
  warning: "#9A5B00"
  warning-bg: "#FDF2DE"
  danger: "#B3261E"
  danger-bg: "#FBEAE8"
typography:
  display:
    fontFamily: "Readex Pro Variable, system-ui, Segoe UI, Tahoma, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: "Readex Pro Variable, system-ui, Segoe UI, Tahoma, sans-serif"
    fontSize: "23px"
    fontWeight: 650
    lineHeight: 1.25
  title:
    fontFamily: "Readex Pro Variable, system-ui, Segoe UI, Tahoma, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.35
  numeral:
    fontFamily: "Readex Pro Variable, system-ui, Segoe UI, Tahoma, sans-serif"
    fontSize: "19px"
    fontWeight: 650
    lineHeight: 1.2
    fontFeature: "tnum"
  body:
    fontFamily: "Readex Pro Variable, system-ui, Segoe UI, Tahoma, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Readex Pro Variable, system-ui, Segoe UI, Tahoma, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.4
  caption:
    fontFamily: "Readex Pro Variable, system-ui, Segoe UI, Tahoma, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
  "12": "48px"
components:
  button-primary:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.on-sign}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.sign-deep}"
  button-quiet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-danger-hover:
    backgroundColor: "{colors.danger-bg}"
  button-sm:
    padding: "0 12px"
    height: "34px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  sign-plaque:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.on-sign}"
    typography: "{typography.headline}"
    rounded: "{rounded.md}"
    padding: "12px 22px 11px"
  zone-sign:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.on-sign}"
    typography: "{typography.caption}"
    padding: "4px 12px 5px"
  num-plate:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.on-sign}"
    typography: "{typography.numeral}"
    rounded: "{rounded.sm}"
    padding: "4px 10px 5px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  panel-header:
    backgroundColor: "{colors.sign-tint}"
    textColor: "{colors.sign-deep}"
    typography: "{typography.title}"
    padding: "12px 20px"
  nav-item:
    textColor: "{colors.on-sign}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "44px"
  nav-item-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.sign}"
  tab-active:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.on-sign}"
    rounded: "{rounded.sm}"
  badge-ok:
    backgroundColor: "{colors.success-bg}"
    textColor: "{colors.success}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-warn:
    backgroundColor: "{colors.warning-bg}"
    textColor: "{colors.warning}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-bad:
    backgroundColor: "{colors.danger-bg}"
    textColor: "{colors.danger}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: Mashaweer

Token source of truth: `packages/shared/src/tokens.ts`. The admin receives it as CSS variables (`cssVariables()` injected in `apps/admin/src/app/layout.tsx`: `--color-sign`, `--space-4`, `--radius-md`, `--text-md`); the Expo apps import the same objects as numbers. Change a value there, never in a stylesheet.

## Glass (2026-12-25, replaces the flat panels below in the apps and the dashboard)

The screens wear a glass look, approved by Ahmed from `sla-mockups/5-glass.png`. The tokens are `themes.light` and `themes.dark` in `tokens.ts`; the apps spread the pieces in `packages/mobile/src/theme.ts` (`glass.page`, `glass.header`, `glass.card`, `glass.button`, `glass.sheet`, `glass.band`, `glass.notice`), the dashboard reads the same values as `--glass-*` variables.

- **Ground:** a pale gradient with soft pools of coral, sky, amber and mint. Night: deep petrol with teal, red and blue pools.
- **Cards:** see-through, a white rim, a light across the top, a soft shadow, 20px corners. Heading bands fade from the state colour.
- **Night:** follows the phone's (or computer's) dark mode, and by itself from 7pm to 6am (`schemeFor`). The apps restart into the other look when they come back from the background and nothing is held. Each app has a light / dark / automatic choice (`LookChoice`, kept on the phone by `look.ts`); phone notifications follow the phone, not the pick.
- **Lettering:** `accent` for petrol words and icons, `heading` for card headings, `sign` only as a fill. `surfaceSolid` where nothing may show through.
- **No native blur:** gradients are `backgroundImage`, which React Native and the browser both draw.
- The public pages (landing, tracking, location, download, privacy) wear it too: `apps/landing/build.mjs` injects `cssVariables()` and the same night rule.

**Mail** (`supabase/functions/admin-users/template.ts`) wears the same glass as far as a mail program can draw it: no blur, a gradient over a plain colour, rounded cards and a soft shadow. Light only.

## Overview

**Creative North Star: "The Street Sign You Work Under"**

Mashaweer is set the way Cairo signs its streets: deep petrol-blue enamel plates with white lettering and a thin white keyline inset from the edge. The blue is the shell and the voice of action; work happens on white panels laid on a pale grey-teal ground, written in deep petrol ink. Places and counts are not labels, they are plaques: a zone is a small blue street sign, a total is a house-number plate, a page title is a sign hung over the work.

The interface is dense, calm product UI, Arabic and right to left first. One family (Readex Pro) carries Arabic and Latin; weight, not size, separates names and numbers from everything else. Colour beyond blue only ever means state.

**Key Characteristics:**
- Enamel-blue shell with a white inset keyline; white panels on a cool pale ground.
- Zones, counts, and page titles rendered as miniature sign plaques.
- Blue is the only action colour; green, amber, red are reserved for state.
- One typeface, compact 1.15 ramp, tabular numerals everywhere numbers live.
- Cards and buttons cast a soft shadow (`shadow` in the tokens); everything else stays flat.

## Colors

A single petrol-blue enamel against cool, low-chroma neutrals, with three muted state pairs.

### Primary
- **Petrol Enamel** (sign): the shell (rail), primary buttons, links, focus rings, selected tabs and segmented options, and every plaque.
- **Night Enamel** (sign-deep): hover and pressed on blue; the brand plaque inside the rail; panel-header lettering.
- **Enamel Wash** (sign-tint): selected and open rows, inline record panels, panel headers, text selection.
- **Sign White** (on-sign) and **Faded Lettering** (on-sign-muted): primary and secondary lettering on blue.
- **Sign Keyline** (sign-keyline): the white inset frame of every plaque and the rail.

### Neutral
- **Petrol Ink** (ink): body text and row titles.
- **Soft Ink** (ink-soft): secondary text, field labels, metadata.
- **Slate Muted** (muted): placeholders, table headers, empty states, captions. Never for anything the operator must act on.
- **Hairline** (line) and **Strong Hairline** (line-strong): panel borders and row dividers; input and quiet-button strokes.
- **Cool Ground** (ground): page background, table header band, neutral count chips.
- **Panel White** (surface): work panels, inputs, quiet buttons.

### State
- **Paid Green** (success / success-bg), **Due Amber** (warning / warning-bg), **Stop Red** (danger / danger-bg): status badges, form messages, availability dots, pending counts (amber), error banners. Always the pair: tinted background with its own dark text.

### Named Rules
**The Blue Speaks Rule.** Petrol enamel is the only colour that means "act" or "this is a place". Never use green or red for a primary button; state colours describe, they do not invite.

**The State-Only Rule.** Green, amber, and red appear only on status: badges, counts awaiting action, messages. No decorative use, no state colour on large surfaces.

## Typography

**Display Font:** Readex Pro Variable (with system-ui, Segoe UI, Tahoma)
**Body Font:** same family

**Character:** One humanist family that draws Arabic and Latin as one design, so mixed lines (names, phones, InstaPay) sit on the same colour and weight.

### Hierarchy
- **Display** (700, 28px, 1.1): the مشاوير word on the large standalone plaque (login, not-admin screens).
- **Headline** (650, 23px, 1.25): page titles, set inside the page sign plaque.
- **Title** (600, 16px, 1.35): panel headings.
- **Numeral** (650, 19px, tabular): house-number plates in the summary strip.
- **Body** (400, 14px, 1.55): all running text and table cells; row titles at 600.
- **Label** (500, 13px): field labels, tab text, table headers, small buttons.
- **Caption** (500, 12px): zone signs, badges, counts, sign subtitles.

### Named Rules
**The Heavy-for-Names Rule.** Weight 600 and above is for names, numbers, titles, and the active state. Body copy stays at 400; nothing uses weight for decoration.

**The Tabular Rule.** Every number (tables, counts, money, dates, phones) is tabular. Phones and emails are isolated LTR inside RTL text.

## Layout

Right-side rail (240px, RTL start) plus a content column capped at 1180px with 32px padding; sections stack on a 20px gap. Spacing is the 4px scale in the frontmatter; rows use 12px vertical by 16-20px horizontal, panels 20px inset.

The Today view: page sign, a four-cell summary strip divided by hairlines, then attention panels as lists with the action at the row end. List views: filter tabs and search on one line above a full-width table panel. Recording money opens inline under its row on the wash (sign-tint), never in a modal.

Breakpoints: at 1100px the record form reflows to three columns; at 820px the rail becomes a top bar (plaque, logout, then a three-up nav row), the summary goes 2x2, attention rows wrap meta under the name, and tables become one card per row with each cell labelled from its column name. Minimum interactive height 34px (small), 40px (default), 44px (nav).

## Elevation & Depth

Cards and buttons lift off the ground with a soft shadow (Ahmed's call, 2026-12-25). There are two, both in `tokens.ts`: `shadow.card` under panels, summary strips and white buttons, and `shadow.button`, a little deeper and bluer, under solid petrol buttons. Text-only buttons, inputs, badges, plaques and rows inside a card cast none. Depth is otherwise tonal: blue shell over pale ground, white panels with a 1px hairline, wash tint for whatever is open or selected, and the white keyline that makes a blue area read as a sign.

## Shapes

Gently rounded, sign-like rectangles. Panels 12px, buttons, inputs, nav items and plaques 8px, tabs and number plates 6px, small text plaques (zone sign, row-kind tag, licence plate) a tighter 4px, counts and badges pill. The keyline is the signature form: a 1-1.5px white `outline` inset 2.5-7px from the edge (scaled to the plaque), or a 1.5px border inset 6px on the rail. Licence plates are the inverse: a 1.5px ink border on white.

## Components

### Buttons
Compact and solid.
- **Shape:** 8px radius, 40px tall (34px small), weight 600.
- **Primary:** petrol enamel with white text; hover goes to night petrol.
- **Quiet:** white with a strong-hairline stroke and ink text; hover turns stroke and text blue.
- **Danger:** white, hairline stroke, red text; hover fills with the red tint and a red stroke. Destructive actions are never solid red.
- **States:** 160ms ease-out colour transitions; focus is a 2px blue outline offset 2px (white on the rail); disabled 55% opacity.

### Badges and Counts
- **Status badge:** pill, 12px/500, a 6px current-colour dot, state pair colours. Neutral (none/info) uses ground with soft ink.
- **Count chip:** pill, 22px line, 12px/650 tabular; neutral in panels, amber in the rail nav where it means "needs action".

### Cards / Containers
- **Panel:** white, 1px hairline, 12px radius, the card shadow. The same card in all the apps and on the tracking page: a heading band (the wash, night-enamel lettering), at its far end the one figure or state that matters (a money plate, a status badge, a count), then the facts, then the action. The band turns amber or red only when the card itself waits on someone.
- **Money plate:** a fee or a sum on a card is set like a house number: blue, keyline, tabular numerals (`Money` in the mobile kit).
- **Figures:** a row's or a card's numbers stand side by side, each with its name under it (`Figures`, or `figures` on the admin app's `Row`), never a sentence of numbers.
- **Trip:** pickup and drop-off are two stops joined by a line, a filled square then a ring (`Route`).
- **State note:** the state's tint with its icon, a short headline and one line of what to do. No coloured side edges.
- **Card wording:** the heading is a name of two to four words, not a sentence (a real question may ask, like «العميل دفع إزاي؟»). Explanations are one line and say what to do. The same action keeps the same words everywhere. No values strung together with «·».
- **Inline panel:** the wash, full row width, holding the record form.

### Inputs / Fields
- **Style:** white, 1px strong hairline, 8px radius, 40px tall, tabular numerals; label above at 13px/500 soft ink; unit suffix (ج.م) inside the field end.
- **Focus:** 2px blue outline with a blue border. Hover darkens the stroke to muted.
- **Segmented choice** (payment method): bordered white track, the checked option a solid blue 6px-radius chip.
- **Messages:** 13px/500 in success or danger; error banners use the danger pair at 8px radius.

### Navigation
- **Rail:** the blue sign itself, keyline inset 6px. Items 44px, white text with an 18px line icon; hover is 10% white; current page becomes a white chip with blue text at 650. Account and logout pinned at the bottom.
- **Tabs:** a white bordered track; current tab solid blue with white text.

### Sign-in
- One enamel sign over a drawn street plan, holding the picture on that app's icon (shopfront, scooter, signpost), the name and who it is for. It folds to one line on the code step and while the keyboard is up. The fields sit straight on the ground, without a panel; on the web the form stands in one panel.
- A one-time code is typed into six boxes, left to right.

### Sign Plaques (signature)
- **Brand / page sign:** blue (night enamel inside the rail), keyline inset, word in display or headline weight with an optional faded subtitle. Page titles are always a page sign.
- **Zone sign:** a 4px-radius blue plaque with caption lettering. Every zone name is shown this way, never as plain text.
- **Number plate:** a 6px-radius blue plaque holding a summary count, next to its label.

## Do's and Don'ts

### Do:
- **Do** read every value from `tokens.ts`; add a token there before using a new value.
- **Do** render zones as zone signs, page titles as page signs, and summary totals as number plates.
- **Do** keep blue for action and place, and the state pairs for status only.
- **Do** record money inline under the row, with the computed period echoed back before the submit button.
- **Do** isolate phones, emails, plates, and dates as LTR runs inside RTL text, in tabular numerals.

### Don't:
- **Don't** write a shadow by hand; cards and buttons take the two in the tokens, and nothing else takes one.
- **Don't** use green, amber, or red for primary actions or decoration, and don't bring back the retired orange (#E8590C).
- **Don't** introduce a second typeface or a system display face; Readex Pro carries everything.
- **Don't** put small labels or kickers above headings; the plaque is the heading.
- **Don't** use solid red buttons; destructive actions are outlined and turn red only on hover.

## Expo Apps: Consuming tokens.ts

The shop and courier apps import the same objects: `import { color, space, radius, fontSize, fontWeight } from '@mashaweer/shared'`.

- **Numbers are px.** `space`, `radius`, and `fontSize` are plain numbers; pass them straight to `StyleSheet.create` (`padding: space[4]`, `borderRadius: radius.md`, `fontSize: fontSize.md`). Do not use the `rem` values; those exist only in `cssVariables()` for the web.
- **Colours** are strings and work as-is, including `color.signKeyline` (rgba).
- **Font:** load Readex Pro with `expo-font` (e.g. `@expo-google-fonts/readex-pro`) before first render. Android does not reliably drive a variable font's weight axis, so load static weights (400, 500, 600, 700) and map each weight to its loaded family name; `fontFamily.ui` is the web family name only. The token weight 650 has no static cut; use the 600 face for 650 on mobile. React Native `fontWeight` takes strings, so convert if used.
- **Keyline:** React Native has no `outline`. Draw it as an absolutely positioned inner `View` with `borderWidth: 1` (1.5 on large plaques), `borderColor: color.signKeyline`, inset 3-6px, and a radius equal to the plaque radius minus the inset.
- **Numerals:** set `fontVariant: ['tabular-nums']` on any number.
- **RTL:** the apps are Arabic first; enable RTL with `I18nManager` and use start/end props (`paddingStart`, `marginEnd`) rather than left/right. Wrap phones and plates so they stay LTR.
- **Touch:** raise the 40px control height to at least 48dp on mobile; keep radius and colour assignments identical to the admin.

### In the code

- `packages/mobile/src/theme.ts` re-exports the tokens for React Native (`colors`, `space`, `radius`, `fontSize`), maps each weight to its loaded Readex Pro face (`font.regular` ... `font.heavy`), and sets `touch = 48`. `useAppFonts()` (fonts.ts) loads the four faces in each app's root layout.
- `packages/mobile/src/ui.tsx` holds the kit: `Screen` with a `sign` prop (the petrol `SignHeader` bar every screen hangs from, with an optional `action` such as خروج and a `tagline` for the taller sign-in bar), `Title`, `Body`, `Panel` (white card with a tinted heading band, an `aside` and a `tone`), `StatusNote` (info / success / warning / danger), `InfoRow`, `Money`, `Route`, `ZoneSign`, `Plate`, `Field` (`ltr` for phones and codes), `Button` (`primary`, `secondary`, `quiet`), `ErrorText`, `Loading`.
- `ZonePicker` shows zones as street plaques; the chosen one turns petrol with a white keyline.
- Leave `textAlign` unset on Arabic text so it follows the reading direction on both native RTL and web. Where something must sit on the start side, make it a child `View` in a row, not a `borderStartWidth`.
