---
name: supergeil-design
description: Use this skill to generate well-branded interfaces and assets for Supergeil, either for production or throwaway prototypes/mocks/etc. Contains essential design guidelines, colors, type, fonts, assets, and UI kit components for protoyping.
user-invocable: true
---

Read the README.md file within this skill, and explore the other available files.
If creating visual artifacts (slides, mocks, throwaway prototypes, etc), copy assets out and create static HTML files for the user to view. If working on production code, you can copy assets and read the rules here to become an expert in designing with this brand.
If the user invokes this skill without any other guidance, ask them what they want to build or design, ask some questions, and act as an expert designer who outputs HTML artifacts _or_ production code, depending on the need.

Quick orientation:
- Link `styles.css` for tokens, fonts, keyframes and component classes (prefix `sg-`).
- The product is one screen, a vertical 9:16 fitting mirror. Start from `ui_kits/mirror/index.html`.
- Casual Berlin fashion tool. Three studio papers via `data-mood`: `street` (violet), `club` (black), `gala` (bone). Black chrome furniture and one acid accent `#D2F94A` stay the same on all three.
- Use the context tokens (`--text-primary`, `--line-strong`, `--tint-2`, `--solid`); they resolve correctly on paper and inside `.sg-chrome` surfaces.
- Plus Jakarta Sans, set heavy. Sentence case, no capitals, no emoji, no dashboards, no steppers.
- Keep at least 80% of the mirror clear. Secondary flows are `Sheet`s over the dimmed mirror.
- For Tailwind projects use `tailwind.preset.js`.
