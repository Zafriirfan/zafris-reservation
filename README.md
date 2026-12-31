# Zafri's Reservation — Dinner Reservation Web App

A warm, responsive, accessible dinner reservation web app built with semantic HTML5, modern CSS, vanilla JavaScript, and an optional zero-dependency Node.js server.

## Features

- **Instant Table Finder**: Choose party size (`1–10` guests), date (with quick-select chips and Monday closure handling), time window (`Early`, `Prime`, `Late`), and seating space (`Main Dining Room`, `Chef's Counter`, `Garden Patio`, `Wine Cellar Booth`).
- **Live Seat Capacity**: Realistic availability updates in real time whenever reservations are confirmed, modified, or cancelled.
- **Waitlist Flow**: Full/peak slots let guests join the waitlist with contact details and preferences.
- **Complete Reservation Form**: Inline validation, dining experience choice (`À la Carte Dinner` or `Chef's 5-Course Tasting`), occasion, dietary restrictions/allergies, and special requests.
- **Instant Confirmation & Calendar Export**: Generates a unique confirmation code (e.g., `ZR-482M`) with one-click copy and downloadable `.ics` calendar invite.
- **My Reservations Management**: Search by confirmation code, name, or email; filter by status (`All`, `Confirmed`, `Waitlist`, `Cancelled`); modify date/time/party/space (with live seat re-checking); cancel via an accessible in-page dialog.
- **Seasonal Menu & Dining Spaces**: Keyboard-accessible tabbed dinner menu (`ArrowLeft`/`ArrowRight`/`Home`/`End`) and seating space cards that filter availability directly.
- **Persistence**: Uses `server.js` JSON persistence (`data/reservations.json`) when running the included server, and falls back gracefully to `localStorage` when opened directly as a static file.

## How to Run

### Option 1: Built-in local server (recommended)

```powershell
cd C:\Users\User\.gemini\antigravity\scratch\dinner-reservation-app
node server.js
```

Then open http://127.0.0.1:4173 in your browser.

### Option 2: Direct file open

Double-click `index.html` — all booking features work offline via browser `localStorage`.

## Accessibility & Performance

- Semantic landmarks, single `<h1>`, logical heading hierarchy, and skip link.
- Keyboard-trapped modals with `Escape` closing and focus restoration.
- `>= 44–48px` tap targets, visible `:focus-visible` outlines, and WCAG AA contrast.
- Respects `prefers-reduced-motion` and uses local optimized assets with explicit dimensions for zero layout shift.
