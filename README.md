# Exercise Log

A handwritten notebook-style, mobile-first web app for logging daily exercise scores (**Legs**, **Core**, **Arms**, **UppBody**, **Notes**), exploring rolling averages with pannable trend charts, and syncing `data.json` automatically across devices via GitHub.

## Key Features
- **Handwritten Notebook UI (Light Default + Dark Toggle):** Warm cream dot-grid paper, soft red margin rule, highlighter accents, and `Caveat` + `Patrick Hand` handwritten typography.
- **Antichronological Excel-Style Journal:** Today is always Row 1, with direct inline cell editing, multi-line word-wrapped `Notes`, full **Legs / Core / Arms / UppBody** headers fitted with zero horizontal scroll on mobile, `Enter`/`Arrow` row navigation, quick presets/tag chips, and search/muscle filters.
- **Collapsible Sections:** Collapse or expand **Rolling Averages**, **Quick Fill & Filter**, any **Trends** chart, and **Diet & Plan** blocks (preferences saved locally).
- **3 Interactive Pannable Trend Charts:** `Daily History (Stacked)`, `7d Moving Averages (Lines)`, and `7d Moving Averages (Stacked)` with `All` view plus touch-swipe / drag / scrubber timeline panning whenever a date window is selected.
- **Diet & Reference Tab:** Editable **Low Carb** and **16:8 Fasting** cycle trackers with live status/countdowns plus **Shredding** and **Bulking** reference tables.
- **Automatic Cross-Device GitHub Sync:** Saves locally immediately and auto-pushes `data.json` to GitHub after edits (1.8s debounce), auto-pulls when returning to the tab on another device, retries automatically on SHA conflicts or after reconnecting offline, and includes JSON/CSV export & import.

## GitHub Pages & Auto-Sync Setup
1. Upload all 22 files from this ZIP directly to the root of your GitHub repository (including `data.json` on initial setup) and enable **Settings → Pages → Deploy from `main` branch (root)**.
2. Open the app on each device, tap **⚙** (top-right), and confirm your GitHub **Owner**, **Repo**, and **Branch** (auto-detected on `*.github.io`).
3. Create a GitHub **Fine-Grained Personal Access Token** scoped **only** to this repository with **Contents: Read and write**, paste it into the token field, and tap **Save** (`Auto-sync` is enabled by default).

> **Future Upgrades:** Keep your live `data.json` in your repository; future release ZIPs (`v1.0.1+`) will omit `data.json` so code updates never overwrite your exercise history.

## Changelog

### v1.0.0 (2026-12-26)
- Initial release built from `kc_exercises.xlsx` (967 historical journal entries, 8 Low Carb cycles, 8 16:8 cycles, and Shredding/Bulking reference templates).
- Light handwritten notebook paper theme (default) with dark chalkboard toggle and collapsible sections.
- Mobile-optimized antichronological inline-editable grid with full **Legs / Core / Arms / UppBody** labels and auto-wrapping multi-line `Notes`.
- 3 chronological Chart.js trend charts with `All` toggle on `7d Moving Averages (Stacked)` and horizontal timeline panning/scrubbing.
- Always-on automatic GitHub `data.json` sync (1.8s debounced push, tab-focus auto-pull, 409 conflict retry, offline queue).
- Custom cartoon spiral notebook & bar-chart pencil icon set (`icon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`).
