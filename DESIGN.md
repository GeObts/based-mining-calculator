# Design Brief

**Purpose & Tone:** Bitcoin solo mining odds calculator — technical authority through brutalist minimalism. Monospace UI conveys precision; pure blue accent signals trust. Zero decoration, function-forward.

**Palette**

| Token | Light | Dark | Usage |
|-------|-------|------|-------|
| Background | #f5f5f0 (cream) | #000000 (black) | Page, body |
| Foreground | #000000 (black) | #f2f2f2 (white) | Text, primary |
| Card | #e8e8e4 (sand) | rgba(255,255,255,0.05) | Card surfaces |
| Primary | #0000FF (pure blue) | #6699ff | Accent, buttons, borders |
| Muted | #e8e8e4 | rgba(255,255,255,0.1) | Secondary text, disabled |
| Border | 1px solid rgba(0,0,0,0.15) | 1px solid rgba(255,255,255,0.1) | All edges |

**Typography**

| Type | Font | Weight | Size | Usage |
|------|------|--------|------|-------|
| Display | Bricolage Grotesque | 700 | 18–96px | Big odds numbers, auto-scaled |
| Body | Geist Mono | 400 | 9–11px | All UI labels, inputs, text |
| Mono | Geist Mono | 400 | 11–13px | Code, hashrate values |

**Constraints**

- No border-radius on any element (--radius: 0)
- No box-shadows (flat cards only)
- No decorative gradients, animations, or blur
- Grid background fixed at 80px spacing, rgba(0,0,0,0.07) light / rgba(255,255,255,0.06) dark
- 4px solid pure blue top bar pinned to viewport top
- All labels: uppercase, letter-spacing 3px, 9–11px monospace
- Responsive number scaling: odds display shrinks font if text overflows card width
- Phone-first: 375px minimum, vertical stacking

**Structural Zones**

| Zone | Background | Border | Elevation |
|------|-----------|--------|-----------|
| Header | Background | 1px bottom | Pinned top bar (4px blue) + content area |
| Input cards | Card | 1px all | Ground level |
| Results cards | Card | 1px all | Ground level |
| Stats cards | Card | 1px all | Ground level (2-column on desktop) |
| Live indicator | Background | None | Floating top-right |

**Component Patterns**

- **Flat buttons:** 1px border, no shadow, hover:opacity-90
- **Text inputs:** 1px border, font-mono, placeholder muted text
- **Unit toggles:** Active = bg primary, white text; inactive = transparent
- **Progress bar:** Solid primary color, no radius
- **Pulsing dot:** Green #22c55e for "LIVE" status
- **Heat map:** 16×16px squares, primary color with opacity variance

**Motion**

- Pulsing green dot: 2s infinite cycle (opacity 1→0.5→1)
- Data refresh: Silent 30s intervals, no loading state shown
- Number auto-scale: Smooth transition on text size change
- Share buttons: Copy link → "COPIED!" toast (2s, fade)

**Differentiation**

Rigid constraint adherence creates distinctiveness through *absence*. Monospace + cream + pure blue + zero decoration = memorable tech-forward tool. Anti-generic: no gradients, no system defaults, no decorative elements.

**Dark Mode**

Black background (#000000), near-white text (#f2f2f2), blue accent (#6699ff), subtle grid (rgba(255,255,255,0.06)). Toggled via header button, persisted in localStorage. All color tokens adjusted for readability while maintaining brutalist aesthetic.
