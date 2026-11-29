# DapurPresisi design guide

This file is the source of truth for how the app looks and reads. Every screen follows it.
Change the guide first, then the screens.

## Who and where

- Main user: a kitchen lead or cashier, on a phone or a wall-mounted tablet, standing, in a hurry, with wet or busy hands.
- Secondary user: the owner, at a desk, checking money and trends once a day.
- Every screen answers one question. If a screen answers two, split it.

## Principles

1. Show the next action first. Home is a queue, not a scoreboard.
2. Do not compete for attention you have not earned. Navigation recedes. The task is the loudest thing.
3. Structure should be felt, not seen. Prefer space and a step in tone over borders and boxes.
4. State has one meaning per colour, used everywhere. Colour never decorates.
5. Recording must cost almost nothing. Prefill, remember, and default before asking.
6. Recommendations are drafts. The human can always change a number, and every change is saved.
7. Say plainly when there is no data. Never show a zero as if it were a result.
8. Be polished but not ornamental. Every visual choice needs a reason you can say in one sentence.

## Tokens (defined in demo/src/index.css, never hard-coded in components)

- Ground, surface, ink, muted ink, one accent (deep teal, for actions only), one destructive red.
- Contrast: ink on ground 15:1, muted on ground 5.7:1, white on accent 6.4:1. Minimum for any text is 4.5:1.
- Corner radius 8px everywhere. Decide once.
- Shadows only on things that float (menus, the phone More panel). Nothing at rest has a shadow.

## Type

- One family (Geist). Sizes: one large (numbers and page title), one body (16px), one small (13 to 14px). Five at most.
- Numbers use tabular figures. Headings are sentence case. No uppercase letter-spaced labels. No monospace outside code.
- Dates read like Sun 29 Nov, never 2026-11-29.

## Layout

- One page margin, equal on both sides. Content max width 72rem.
- Gap between sections is clearly larger than gaps inside a section.
- Lists and tables for repeated things. A card is allowed only for one self-contained task (for example one ticket). Never a card inside a card.
- Phone first. Touch targets are at least 44px tall with at least 8px between them. Every screen is reachable from the phone navigation.

## Components

- Buttons: flat. One primary action per screen. Label says what happens ("Approve plan"), never "Submit".
- Status: a word plus a colour (pending, approved, sold out). The word always appears so colour is never the only signal.
- Forms: visible labels, never placeholder-only. Errors sit next to the field. Number fields start empty, not at 0.
- Empty states: one sentence that says what to do, and the button that does it.
- Icons: only where they replace a word the user already knows (close, back). Never in a coloured square. Never emoji.

## Screens

- Home: one primary action, today's dishes with status, one sentence on the last 7 days once logs exist.
- Tomorrow's plan: one block per dish. Cook quantity large. A single line shows how it is built. Edit with large steppers. Approve at the bottom. Editing after approval removes the approval.
- Log today: one row per dish, produced prefilled from the approved plan. Sold-out time appears only when sold out.
- Menu: dish list, recipe sheet with ingredient rows, cost per portion, and shopping quantities.
- Results: the finding as a sentence, a trend, a table by dish. No tile grids.
- Scan receipt: photo, then an editable table, then save. Never save unreviewed reads.

## Copy

- Plain kitchen words. Short. Active voice. No developer text on screen (no formulas, ids, or field names).
- Numbers carry units (portions, Rp, kg).
- Never invent proof. Sample data is labelled as sample.

## Banned

Violet or indigo accents. Gradients. Glows. Glass blur. Icons in tinted squares. Emoji icons. Rows of identical metric tiles.
Cards inside cards. Tiny uppercase labels. Pill badges above headings. Dead controls (a search box or bell that does nothing).
Credits to tools or templates in the interface. Invented statistics.

## Audit prompt (paste into the coding assistant, with the files attached)

> You are auditing the DapurPresisi React app against docs/DESIGN.md. Read the attached files and do not change anything.
> Score each of these from 0 to 4 and give one concrete finding for each: accessibility (contrast, labels, keyboard, headings, touch size),
> performance (re-renders, heavy animation, bundle), theming (hard-coded colours instead of tokens, dark mode),
> responsive design (fixed widths, overflow, unreachable screens on a phone), and generated-look tells (anything in the Banned list).
> List every issue with a severity from P0 (blocks the task) to P3 (polish), the file and line, why it matters to a kitchen user, and the smallest fix.
> Name any pattern that repeats across screens. Finish with the three changes that would improve the app most.

## Pre-delivery checklist

- Every screen reachable on a phone. Every control does something.
- Every empty state says what to do. No zero shown as a result.
- Contrast checked. Focus visible. Labels present.
- No item from the Banned list.
- Looked at it on a phone-width screen, not just a desktop.