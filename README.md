# Moonbase Craterlight — Tiny Living Village

A procedural 2D top-down lunar settlement where 12 autonomous crew members live, trade, gossip, argue, reconcile, and write diaries from real events — playable **offline** in the browser or **online** with shared rooms and WebRTC proximity voice.

![Moonbase Craterlight Preview](docs/preview.jpg)

---

## Features

- **100% Procedural Canvas 2D Map**: Central lunar plaza, residential habitats, solar farm, comm station, hydroponic greenhouses, crop terrace, rocket landing pad, transparent transit tunnel, craters, crystals, and day/night lighting — drawn with code and zero image textures.
- **12 Living Crew Members**: Indian crew roster (`Ananya Sharma`, `Vikram Deshmukh`, `Meera Nair`, `Rohan Kulkarni`, `Dr. Kavya Iyer`, `Kabir Malhotra`, `Priya Chatterjee`, `Balwinder Singh`, `Nandini Patel`, `Arjun Reddy`, `Zoya Khan`, `Cmdr. Aarav Verma`) with utility AI, needs, jobs, inventories, and A* pathfinding.
- **Emergent Memory, Opinions & Mutating Rumors**: Interactions shift trust/affection/respect, create fading memories, and spawn rumors that exaggerate, drop details, or flip blame with full hop-by-hop lineage.
- **Real-Event Diaries**: End-of-day diaries generated from each villager's memories and believed rumors, linked back to authoritative event IDs.
- **Offline & Online Modes (Shared Pure Engine)**:
  - **Offline Mode**: Runs locally with `localStorage` save/load, JSON export/import, seed replay, speed controls (`Pause`, `1x`, `4x`, `16x`), lunar events, and an optional walkable avatar.
  - **Online Rooms**: Express + WebSocket authoritative server with room codes (`OAK-630`, `LUNA-###`), away summaries, proximity/room chat, host moderation (mute/kick/lock), and peer-to-peer **WebRTC proximity voice** (Open Mic or Push-to-Talk `V`).
- **Sound Effects & Emotes**: Procedural Web Audio emotes (`wave`, `laugh`, `point`, `sparkle`) plus `/faaa.mp3` triggered exclusively on **Bezzati (Insult)**.

---

## Walkthrough

1. **Choose Mode**: On launch, pick **Launch Offline Moonbase** (with any seed) or **Create / Join Online Room** with a callsign, role, and suit color.
2. **Explore & Inspect**:
   - **Drag** to pan, **Scroll** to zoom toward cursor.
   - **Click any villager** to view their needs, opinions of all other crew members, memories, gear, and Sol diaries.
   - **Left Panel**: Switch between **Story** feed, **Web** (relationship graph), **Rumors** (mutation tracer), **Crew**, and **Comms** (online voice/chat).
3. **Walk & Interact**:
   - Click **Walk Avatar** (offline) or join a room (online). Move with **WASD / Arrow keys** or **Right-Click** on the map.
   - Walk near a villager and use Indian-slang avatar interactions: **Gupshup**, **Baksheesh**, **Dhanda**, **Jugaad Help**, **Maafi Maango**, **Bezzati (Insult)**, or **Masala Chugli**.
4. **Voice & Emotes (Online)**:
   - Open **Comms** (or the bottom bar) to toggle **Enable Mic** / **Push-to-Talk (`V`)** and adjust per-player proximity volume.

---

## Run Locally

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3001` (or run `npm run dev:server` and `npm run dev:client` in separate terminals for development).

### Tests

```bash
npm test
npm --workspace=server run test
```
