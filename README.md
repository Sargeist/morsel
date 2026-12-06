# Morsel

A calm, glassy calorie and carb tracker that runs in the browser and installs on your phone like an app. Snap a plate and an AI model estimates the calories, carbs, protein and fat. Your daily goal can follow your step count.

<p align="center">
  <img src="docs/today-dark.png" width="240" alt="Today screen, dark theme">
  <img src="docs/estimate.png" width="240" alt="AI estimate from a photo">
  <img src="docs/history.png" width="240" alt="History with daily capsules">
</p>

## Features

- **Photo estimates.** Snap a meal or a nutrition label. The model splits it into items with grams, and you can adjust the grams before saving.
- **Describe in words, enter by hand or tap a quick item.** Any entry can be saved to your quick list.
- **Carbs first.** Carbs get the biggest tile, and the last meal's carbs are always visible. This helps when you count carbs for insulin.
- **Step-based goal.** Once the day's steps are known, the calorie goal is recalculated from your profile.
- **iPhone step sync** through an Apple Shortcut, with no native app needed.
- **History.** Every day is shown as a % of goal, and you can add or delete food on any past day.
- **Private by default.** Everything is stored in `localStorage`. Export and import as JSON.
- **Installable PWA** that works offline, except for AI estimates.
- **Light and dark themes** that follow the system. Optional snowfall from December to February.

No framework and no build step: four files and some icons.

## Quick start

1. Fork or clone this repository.
2. Turn on **GitHub Pages**: *Settings → Pages → Deploy from a branch → `main` / root*.
3. Open `https://<you>.github.io/<repo>/`.
4. In **Settings**, fill in your profile, tap **Suggest goals from my profile**, and paste your **Anthropic API key** if you want photo estimates.
5. On iPhone, open the page in Safari, tap **Share → Add to Home Screen**.

To run it locally, use any static server, for example `python3 -m http.server`, then open `http://localhost:8000`. The service worker only registers over HTTPS.

## AI estimates and your API key

Estimates call the [Anthropic Messages API](https://docs.claude.com) directly from the browser with your own key, using the `anthropic-dangerous-direct-browser-access` header. The key is stored only in your browser's `localStorage` and is never included in exports.

- Create a key at [console.anthropic.com](https://console.anthropic.com) and **set a monthly spend limit** on it.
- Don't use your key on a shared or public device.
- The default model is `claude-haiku-5-5`, which is fast and cheap. You can change it in Settings to any model that supports images.
- Without a key, everything except AI estimates still works.

If you host Morsel for other people, put a small proxy in front of the API instead of asking them for keys.

## Steps from iPhone

Web apps can't read Apple Health, so an Apple Shortcut does it. Once a day it opens Morsel with the step count in the link:

```
https://<you>.github.io/<repo>/#steps-YYYYMMDD-STEPS
```

Shortcut actions:

1. **Find Health Samples**: type *Steps*, start date *is today*
2. **Calculate Statistics** → *Sum*, then **Round Number**
3. **Format Date**: current date, custom format `yyyyMMdd`
4. **Text**: `https://<you>.github.io/<repo>/#steps-` + *Formatted Date* + `-` + *Rounded Number*
5. **Open URLs**

Then add an automation: *Automation → Time of Day → 21:30 daily → Run Immediately*. Morsel shows the same instructions under **Today → Sync steps from iPhone**.

## How the goal is calculated

```
BMR        = Mifflin–St Jeor (sex, age, height, weight)
base burn  = BMR × 1.1
burn       = base burn + steps × weight × 0.00057  (+120 kcal on active days)
goal       = burn − deficit, clamped to [max(1200, 0.85 × BMR), 3500]
```

Until steps arrive for the day, the fixed **Active day** and **Rest day** goals apply. All numbers can be edited in Settings.

## Data format

**Settings → Export JSON** downloads:

```json
{ "app": "morsel", "version": 1, "settings": { … }, "days": [
  { "date": "2026-12-06", "off": false, "steps": 8400, "stepsSrc": "iphone",
    "entries": [ { "id": "…", "t": 1765011900000, "title": "Chicken & rice bowl", "meal": "Lunch",
                   "kcal": 610, "p": 42, "f": 14, "c": 72,
                   "items": [ { "name": "…", "g": 0, "kcal": 610, "p": 42, "f": 14, "c": 72 } ],
                   "thumb": "data:image/jpeg;base64,…" } ] } ] }
```

Photos are kept as small 160 px thumbnails so `localStorage` stays light.

## Project structure

```
index.html            markup
styles.css            design tokens and components (palette #190019 → #FBE4D8)
app.js                all logic, vanilla JS
sw.js                 offline cache for the app shell
manifest.webmanifest  PWA manifest
icons/                app icons (SVG source + PNGs)
docs/                 screenshots
```

## Disclaimer

Morsel gives estimates, not medical advice. Photo-based numbers can be off by 20% or more. If you manage diabetes or another condition, check carbohydrate amounts against food labels and a kitchen scale, and talk to your care team before changing your diet.

## License

[MIT](LICENSE)
