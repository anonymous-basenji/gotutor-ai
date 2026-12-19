---
name: GoTutor.ai
description: A personal AI tutor for every class, with adults able to read the work.
colors:
  accent: "#6a3de0"
  accent-hover: "#5a2fc9"
  accent-text: "#6a3de0"
  accent-dark: "#7650e8"
  accent-hover-dark: "#6a42e0"
  accent-text-dark: "#b39dff"
  focus: "#8b6cf5"
  danger: "#b3202f"
  danger-text-dark: "#ff8f98"
  sheet: "#f6f6f9"
  paper: "#ffffff"
  pressed: "#ecebf1"
  graphite: "#1c1a26"
  pencil: "#625e72"
  hairline: "#dcdae4"
  edge: "#8b8799"
  sheet-dark: "#191820"
  paper-dark: "#23212c"
  pressed-dark: "#2e2b39"
  graphite-dark: "#eceaf3"
  pencil-dark: "#a6a2b6"
  hairline-dark: "#343140"
  edge-dark: "#6b667d"
  rail: "#1c1a26"
  rail-selected: "#312d41"
  rail-line: "#454056"
  rail-text: "#dcdae6"
  rail-mute: "#a5a1b8"
  rail-dark: "#121118"
  rail-selected-dark: "#272432"
  rail-line-dark: "#363243"
typography:
  display:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "46px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  body-small:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
  label-caps:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.02em"
  data:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  xs: "4px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "16px"
  composer: "18px"
spacing:
  gutter: "36px"
  gutter-mobile: "20px"
  column: "720px"
  sidebar: "264px"
  cell-x: "28px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    padding: "11px 20px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.lg}"
    padding: "0.5em 1.1em"
  button-secondary-hover:
    backgroundColor: "{colors.pressed}"
  button-quiet:
    textColor: "{colors.pencil}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.lg}"
    padding: "8px 14px"
  sidebar-item:
    textColor: "{colors.rail-text}"
    rounded: "{rounded.md}"
    padding: "7px 12px"
  sidebar-item-selected:
    backgroundColor: "{colors.rail-selected}"
    textColor: "{colors.paper}"
  sidebar-conversation-selected:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.paper}"
  header-cell:
    backgroundColor: "{colors.paper}"
    padding: "15px 28px 16px"
  tab-selected:
    backgroundColor: "{colors.pressed}"
    textColor: "{colors.graphite}"
    rounded: "9px"
    padding: "6px 14px"
  composer:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.composer}"
    padding: "14px 14px 12px 18px"
  message-student:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.xl}"
    padding: "11px 17px"
---

# Design System: GoTutor.ai

## Overview

**Creative North Star: "The Drawing Sheet"**

GoTutor.ai looks like a clean technical drawing sheet: a white page on a pale gray table, divided by thin hairlines into labeled cells, with one violet pen used for the few marks that matter. The trust comes from calm, plain surfaces and plain words. The precise, futuristic edge comes from details that stay small: monospace labels, exact alignment, a strict grid and quick, crisp motion. Nothing glows, floats or blurs.

The app is a working tool for tired students and busy adults, so density is moderate and the hierarchy is short: one title, labeled facts, then the work. The marketing pages (home, sign-in, terms) use the same sheet with more air and one large display headline. Light and dark themes carry the same structure; the sidebar is dark in both.

This system replaces an earlier look of full-page purple gradients, frosted glass cards, Orbitron, glows and hover lifts. Those are rejected on purpose and should not come back in any form.

**Key Characteristics:**
- A title-block header strip of labeled cells, split by 1px hairlines, at the top of every app page.
- One accent color, Drafting Violet, for the primary action and the selected conversation only.
- Monospace (JetBrains Mono) for small labels, counts, emails and file types; Geist for everything people read.
- Flat surfaces. Depth comes from tone and hairlines; shadows only on floating layers.
- Rounded controls and inset rounded-rectangle selections, never sharp boxes or pills.

## Colors

A cool, near-neutral gray scale with a faint violet cast, plus one saturated violet. Tokens live as CSS custom properties in `frontend/app/styles/index.css`; dark values replace light ones under `:root[data-theme='dark']`.

### Primary
- **Drafting Violet** (`accent`): primary buttons (Continue with Google, Send, Add student, Create, Stay signed in), the selected conversation in the sidebar, text selection and the accent part of the home headline. White text on it passes 4.5:1 in both themes.
- **Deep Violet** (`accent-hover`): hover state of anything filled with Drafting Violet.
- **Violet Ink** (`accent-text`): violet used as text: links, the home headline's second line, terms section numbers. In dark mode it lightens to stay readable on dark paper.
- **Focus Violet** (`focus`): the 2px focus ring, offset 2px, on every focusable element.

### Neutral
- **Sheet** (`sheet`): the page background behind everything.
- **Paper** (`paper`): raised surfaces: header strips, top bars, cards, the composer, student messages, inputs.
- **Pressed Paper** (`pressed`): hover fills, the selected tab, inline code.
- **Graphite** (`graphite`): primary text.
- **Pencil Gray** (`pencil`): secondary text: labels, hints, placeholders, empty states. Passes 4.5:1 on Sheet and Paper.
- **Hairline** (`hairline`): every divider and card border.
- **Edge Gray** (`edge`): borders that must read as controls (inputs, the composer, the secondary home button) and list markers.
- **Graphite Rail** (`rail` family): the sidebar's own dark scale, used in both themes. `rail-selected` fills hovered and selected items, `rail-line` divides, `rail-text` and `rail-mute` are its text colors.

### Semantic
- **Correction Red** (`danger`; `danger-text-dark` in dark mode): destructive actions (Remove, Delete class) and error messages. Used as text, never as a filled button.

### Named Rules
**The One Pen Rule.** Drafting Violet appears on at most one or two elements per screen: the primary action and the current selection. Everything else is gray. If two violet buttons compete, one of them is wrong.

**The Dark Rail Rule.** The sidebar stays dark in both themes, so the work area is the only part that changes with the theme.

## Typography

**Body Font:** Geist (with system-ui, sans-serif)
**Label/Mono Font:** JetBrains Mono (with ui-monospace, monospace)

**Character:** Geist is a modern, slightly technical sans that reads like newer iOS system text; it carries all reading and all headings. JetBrains Mono is the drafting stamp: small, medium weight, only for labels and data. Both load from Google Fonts in `root.tsx`.

### Hierarchy
- **Display** (600, 46px, 1.1, -0.035em; 36px under 860px): the home hero headline only.
- **Headline** (600, 2rem, 1.2, -0.02em): the class page welcome line, the terms title (32px).
- **Title** (600, 21px, 1.35, -0.02em): the h1 in a header strip (conversation title, class name), section headings on the class page, dialog titles.
- **Body** (400, 16px, 1.6): messages and running text. Tutor replies cap at 62ch.
- **Body small** (400, 15px): header cell values, hints, roster rows, buttons in the app.
- **Label** (500, 12px mono): the small label above each header cell value, sidebar section headings, tab counts, file types. Sentence case in the app ("Can be read by", "Your conversations").
- **Label caps** (500, 12px mono, 0.02em, uppercase): the same label on public pages only (home, sign-in, terms): "FOR PARENTS AND TEACHERS", "LEGAL", "STEP 2 OF 2".
- **Data** (400, 13px mono): email addresses in the roster, dates on the terms page.

### Named Rules
**The Stamp Rule.** Mono is for labels and data, never for sentences, buttons or headings. If text has a verb, it is in Geist.

**The Two Cases Rule.** Mono labels are sentence case inside the app and uppercase on public pages. This split is deliberate; don't unify it either way.

## Layout

The app is a two-column grid: a 264px sidebar and a work area that scrolls on its own. Each app page opens with a full-width header strip, then centers its content in a 720px column with 36px gutters (16 to 20px on phones). Public pages use a top bar, then a 1120px grid (home), a 440px column (sign-in) or a 680px column (terms).

Spacing is tight inside groups and generous between them: 2px between sidebar items, 24px between sidebar sections, 30px between chat messages, 40 to 48px between page sections. Headings get more space above than below.

Under 768px the sidebar becomes a slide-in popover opened from a "Menu" bar, header cells wrap into two rows with the title cell full width, and gutters drop to 16 to 20px. Public pages switch at 860px (hero stacks, steps stack) and 560px (top bar wraps).

**The Sheet Grid Rule.** Things line up on shared edges. Header cell text, column content and list rows align to the same left edges; dividers run full width or not at all.

## Elevation & Depth

Flat by default. Surfaces separate by tone (Paper on Sheet) and 1px Hairline borders. Shadows exist only on layers that float above the page.

### Shadow Vocabulary
- **Floating layer** (`box-shadow: 0 8px 24px rgb(20 18 30 / 0.12)`): popovers on light surfaces (the "Can be read by" list) and the inactivity dialog.
- **Floating layer on the rail** (`box-shadow: 0 8px 24px rgb(0 0 0 / 0.3)`): the sidebar's "N more" students menu.
- **Backdrop** (`rgb(0 0 0 / 0.5)`): behind the mobile sidebar and modal dialogs.

### Named Rules
**The No Lift Rule.** Nothing moves or gains a shadow on hover. Hover changes a fill color, nothing else.

## Shapes

Corners are softly rounded and scale with the size of the object: 4px for inline code and focus targets, 8px for small quiet buttons, 10px for sidebar items and attachment chips, 12px (`--radius`) for buttons, inputs and the tab bar, 16px for cards, messages and dialogs, 18px for the composer. A selected item is an inset rounded rectangle inside its container (sidebar rows, tabs, the audience switch), never a full-bleed bar or an underline. No pills, no circles except the Google logo plate.

Borders are always 1px. Hairline for dividers and cards, Edge Gray where the border marks a control.

## Components

### Buttons
Quiet and solid. A button is a rounded rectangle with a 1px border; only the main action is filled.
- **Shape:** 12px radius; padding 0.5em 1.1em in the app, 11px 20px for large public-page buttons.
- **Primary:** Drafting Violet fill, white text, no border, 600 weight on large buttons. Hover: Deep Violet.
- **Secondary (default `button`):** Paper fill, Graphite text, Hairline border. Hover: Pressed Paper.
- **Quiet:** no fill or border, Pencil Gray text, 8px radius (Rename, Remove, Cancel). Destructive quiet buttons use Correction Red text.
- **Disabled:** 50% opacity, not-allowed cursor.
- **Motion:** background-color over 0.15s. No transforms.

### Header strip (signature)
The title block of each app page. A Paper band with a bottom Hairline, split into cells by vertical Hairlines. The first cell holds a mono label and the page's h1 at Title size and takes the remaining width; each further cell holds a mono label over a 15px/500 value ("Class / Algebra II", "Your role / Supervisor", "Can be read by / You + 2 others"). Cells pad 15px 28px 16px; the first cell starts at the 36px gutter. Long values truncate with an ellipsis. On phones the title cell takes the full row and the rest share the row below.

### Sidebar
- **Style:** Graphite Rail background, logo at the top, sections with mono labels (Classes, Students, Your conversations), a footer above a rail hairline with the theme switch, the user's name and Sign out.
- **Items:** 0.94rem text, 7px 12px padding, 10px radius, single line with ellipsis.
- **States:** hover and selected fill `rail-selected` with white text; the open conversation fills Drafting Violet. A conversation's delete icon appears on hover, focus or selection, and always on touch screens.
- **Actions:** "New conversation" is an outlined full-width rail button. Supervisors see at most five students; the rest open in an anchored "N more" menu.

### Tabs and switches
A segmented control: a Paper bar with a Hairline border and 12px radius, 4px inner padding. The selected segment is an inset 9px-radius Pressed Paper rectangle with Graphite text; others are Pencil Gray. Counts sit beside labels in mono. Arrow keys, Home and End move between tabs.

### Inputs
Paper fill, 1px Edge Gray border, 12px radius, 8px 14px padding. Focus turns the border Drafting Violet (the global focus ring also shows on keyboard focus). Labels sit above in mono, or as an aria-label when the context names the field. Errors appear below in Correction Red at 14px.

### Composer
The chat's input card: Paper, 1px Edge Gray border, 18px radius. A textarea that grows with content up to 200px; Enter sends, Shift+Enter adds a line. Below it, a quiet "Attach a file" button with a masked paperclip icon on the left and Send (primary) or Stop on the right. A chosen file shows as a chip with its type in mono. Focus anywhere inside turns the border violet. Under it, one 13px Pencil Gray line says who can read the conversation.

### Chat messages
The student's messages are Paper cards with a Hairline border and 16px radius, right-aligned, up to 78% wide. The tutor's replies are plain text on the sheet under a small bold "Tutor" label, up to 62ch, rendered from Markdown (lists, code, tables with hairline borders). While waiting, "Thinking" pulses gently (off under reduced motion). A supervisor reading a student's chat sees a Paper notice in place of the composer.

### Dialogs
Native `<dialog>` with `showModal()`, so focus is trapped and Escape works. Paper, 1px Hairline, 16px radius, 28px padding, max 420px wide, the floating-layer shadow over a 50% black backdrop. Title-size heading, Pencil Gray body, actions right-aligned with the primary last. Enters with a 0.2s fade and 6px rise on `cubic-bezier(0.16, 1, 0.3, 1)`. Confirmations for destructive actions currently use `window.confirm`.

### Status messages
Loading, load errors and the signed-out notice use one shared `.page-message`: centered Pencil Gray text, max 52ch, 12vh from the top. Errors add `role="alert"`. Empty states (no class yet, no messages yet) are short left-aligned text that says what to do next.

## Do's and Don'ts

### Do:
- **Do** use the CSS custom properties in `index.css` for every color; add a token there before using a new color.
- **Do** keep Drafting Violet to the primary action and the current selection (The One Pen Rule).
- **Do** open every app page with the header strip, and put page facts in its labeled cells instead of in the body.
- **Do** use 1px hairlines to divide, and tone (Paper on Sheet) to raise.
- **Do** keep motion to color changes over 0.15s and short entrances on `cubic-bezier(0.16, 1, 0.3, 1)`, with a reduced-motion fallback.
- **Do** check both themes and a 390px-wide phone for every new screen.
- **Do** keep Geist. The detector flags it as an overused font; it was chosen deliberately and stays.

### Don't:
- **Don't** bring back full-page gradients, glass or blur, glows, Orbitron, gradient avatars or hover lifts.
- **Don't** use emoji or Unicode symbols as icons. Icons are SVG, stroked to match the trash and paperclip icons.
- **Don't** use mono for sentences, buttons or headings.
- **Don't** fill a button red; destructive actions are red text.
- **Don't** use borders thicker than 1px, colored side stripes, or shadows on resting surfaces.
- **Don't** use pills or sharp corners; follow the radius scale in Shapes.
