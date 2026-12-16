# Liquid-Glass Sidebar Design Document

## 1. Core Concept & Spatial Model
The sidebar operates as a **floating liquid-glass rail** that transitions smoothly between a compact icon-only state and a full labelled panel.

* **Glass as Hierarchy:** The sidebar floats above a rich backdrop (photo, mesh gradient, or subtle ambient orbs) with outer margin (`12px–16px`) rather than sitting flush against the viewport edge.
* **Two-State Morph:**
  * **Collapsed ("Glass Beads" Rail):** A narrow vertical rail (`64px–72px`) where icons sit inside individual translucent circular/squircle "beads" or a slim floating pill container.
  * **Expanded (Labelled Panel):** Springs open (`260px–280px`) into a unified frosted glass container displaying search, labelled navigation items, nested submenus/projects, and a bottom promo/profile card.

---

## 2. Visual Surface & Materiality Tokens
Real liquid glass relies on **layered translucency, specular edge lighting, and depth**, not just a flat semi-transparent fill.

| Surface Layer | Background Fill | Backdrop Filter | Border / Specular Rim | Shadow |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Rail (Dark Backdrop)** | `rgba(255, 255, 255, 0.08)` | `blur(24px) saturate(180%)` | `1px solid rgba(255, 255, 255, 0.18)` | `0 20px 40px rgba(0,0,0,0.35), inset 0 1px 1px rgba(255,255,255,0.35)` |
| **Primary Rail (Light Backdrop)** | `rgba(255, 255, 255, 0.55)` | `blur(24px) saturate(160%)` | `1px solid rgba(255, 255, 255, 0.70)` | `0 16px 32px rgba(15,23,42,0.08), inset 0 1px 1px rgba(255,255,255,0.9)` |
| **Glass Bead (Collapsed Item)** | `rgba(255, 255, 255, 0.12)` | `blur(16px)` | `1px solid rgba(255, 255, 255, 0.22)` | `inset 0 1px 0 rgba(255,255,255,0.4), 0 4px 12px rgba(0,0,0,0.15)` |
| **Active Pill / Tab** | `#FFFFFF` (high-contrast solid or `rgba(255,255,255,0.92)`) | None (opaque contrast anchor) | `1px solid rgba(255, 255, 255, 1)` | `0 6px 18px rgba(0,0,0,0.12)` |
| **Nested Card (Upgrade/User)** | `rgba(255, 255, 255, 0.06)` | `blur(12px)` | `1px solid rgba(255, 255, 255, 0.14)` | `inset 0 1px 0 rgba(255,255,255,0.2)` |

### Specular Highlight Detail
To sell the "liquid" glass refraction look, add a subtle diagonal gradient overlay (`pointer-events: none`) on the sidebar shell:

* **Overlay Gradient:** `linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.02) 45%, rgba(255,255,255,0.08) 100%)`
* **Corner Radius:** `24px` (`rounded-3xl`) for the outer panel; `14px–16px` (`rounded-2xl`) for internal cards; `9999px` (`rounded-full`) for glass beads and the active pill.

---

## 3. Component Anatomy
Structure the sidebar into four vertical zones with a consistent `8px` spacing rhythm:

1. **Header & Collapse Trigger**
   * Brand mark (stays pinned at a fixed `x` offset so it doesn't jump during width morphs) + right-aligned collapse/expand chevron button.
2. **Inline Search Bar**
   * **Collapsed:** Renders as a single circular glass bead with a search icon.
   * **Expanded:** Stretches into a pill input (`rgba(0,0,0,0.15)` inset fill) with placeholder text and a subtle `⌘K` keycap badge.
3. **Navigation Stack & Stretching Active Tab**
   * **Primary Links:** Icon + label + optional badge.
   * **Active State Mechanic:** A crisp white pill sits behind the active item and slides vertically between items on selection. When expanded, the active tab stretches horizontally to encompass the label and optionally joins a contextual **action strip** (e.g., quick-add `+` or overflow `...` icon).
   * **Submenu & Projects Group:** Collapsible accordion group with a hairline vertical guide (`1px solid rgba(255,255,255,0.15)`) and color-coded status dots for projects.
4. **Footer / Upgrade Card**
   * **Collapsed:** Compact avatar bead.
   * **Expanded:** Frosted inner card for workspace upgrades, storage meters, or account controls.

---

## 4. Motion & Interaction Spec
Keep the component lightweight—prefer CSS transitions and GPU-composited properties (`transform`, `opacity`, `clip-path`) over heavy layout thrashing.

* **Panel Width Morph:** Spring-like curve `cubic-bezier(0.22, 1, 0.36, 1)` over `320ms` (or Framer Motion `type: "spring", stiffness: 320, damping: 28`).
* **Active Tab Slide:** Shared layout transition (`layoutId="active-pill"`) or calculated `translateY` on a single absolute pill element so the white highlight physically glides and stretches between rows.
* **Label Reveal:** Fade in (`opacity: 0 -> 1`) with a slight horizontal nudge (`translateX(-6px -> 0)`) delayed by `60ms` on expand; fade out immediately (`100ms`, `0ms` delay) on collapse so text never wraps mid-transition.
* **Hover Micro-Interaction:** Subtle specular brighten (`bg-white/10 -> bg-white/15`) and a `1px` icon lift; optionally track cursor Y-position to cast a soft radial glow along the glass border.

---

## 5. Accessibility & Fallback Rules
Translucent UI fails quickly if contrast isn't engineered into the system:

* **Minimum Contrast (WCAG 2.2 AA):** Text and icons must maintain at least `4.5:1` contrast regardless of what scrolls behind the glass. Use a subtle dark scrim (`rgba(15, 23, 42, 0.45)`) beneath the blur when sitting over unpredictable user content or photography.
* **Solid Focus Rings:** Never use translucent focus states; use a crisp `2px` solid high-contrast ring (`focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2`).
* **Reduced Motion & Transparency:**
  * Respect `prefers-reduced-motion: reduce` by swapping spring width/slide animations for instant `120ms` opacity fades.
  * Respect `prefers-reduced-transparency: reduce` (and browsers without `backdrop-filter` support) by falling back to a `92%` opaque solid surface.
* **Keyboard Navigation:** Support `Tab` traversal, `Enter`/`Space` for submenu toggles, and `aria-expanded` / `aria-current="page"` attributes.

---

## 6. Tailwind CSS Reference Classes

```tsx
// Outer Liquid-Glass Shell
"relative flex flex-col rounded-3xl border border-white/20 bg-slate-950/40 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_20px_50px_rgba(0,0,0,0.35),inset_0_1px_1px_rgba(255,255,255,0.35)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"

// Collapsed Glass Bead Item
"flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:bg-white/20 transition-colors"

// Sliding Active Pill (Expanded)
"rounded-full bg-white text-slate-950 font-medium shadow-[0_6px_20px_rgba(0,0,0,0.18)]"
```