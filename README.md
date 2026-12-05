# Worlds Mayhem — 4-Player Party Edition

A real-time 4-player multiplayer web game inspired by **LoLdle's Worlds Mayhem**. Draft 5-player League of Legends World Championship dream rosters spanning **2013–2025**, manage your rerolls and roster synergies, and battle through a live Best-of-5 Worlds simulation for the Summoner's Cup.

## Features

- **Play Online/LAN (2–4 Friends)** via Socket.IO Room Codes & invite links (`?room=XXXX`), or fill empty seats with **AI Rivals**.
- **Couch / Discord Pass & Play** mode for sharing one screen.
- **2 Multiplayer Draft Formats:**
  - **Simultaneous Seed:** All players start from the same 3 Worlds teams each round with hidden picks until everyone locks in.
  - **Snake Steal Draft:** 1-2-3-4-4-3-2-1 turn order where drafted pros are permanently locked out for the rest of the lobby.
- **LoLdle Mechanics:** Pure LoLdle-style simulation using role-weighted ratings (`MID` / `BOT` carry emphasis), Star Carry bonuses, Weak Link penalties, and map-by-map lane matchup variance — plus 3 personal rerolls and Era/Challenge filters (`No Worlds Champions`, `2020–2025`, `2013–2019`), with power rankings hidden so rosters aren't spoiled!
- **2 Friends-Only Tournament Formats:** **Friends League** (everyone plays everyone + Bo5 Playoffs) or **Direct Playoffs** (Friend vs Friend Bo5 Bracket + 3rd Place match), with Game-by-Game playback, MVPs, upsets, reverse sweeps, Game 5 **Silver Scrapes** highlights, party chat, emotes, and Discord-ready recap export.

## Getting Started

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3000` in your browser (or share the printed LAN URL with friends on the same network).

### Development & Tests

```bash
# Run unit & 4-client Socket.IO integration tests
npm test

# Run server + Vite dev client in separate terminals
npm run dev:server
npm run dev:client
```
