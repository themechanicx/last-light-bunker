# LAST LIGHT: AI BUNKER

> **It hears everything.** A 3D browser survival horror game featuring **live real-life microphone noise detection**, **2–4 player online co-op with spatial proximity voice chat**, a **92m × 92m underground bunker**, **multi-stage escape routes**, and a **colossal adaptive AI Titan hunter**.

Built with **Next.js (App Router, TypeScript)**, **React Three Fiber / Three.js**, **Tailwind CSS**, **Web Audio API**, **PeerJS (WebRTC)**, and **PWA** installability—requiring **zero external 3D models, zero external audio files, and zero dedicated game backend server**.

---

## Live Architecture & Zero-Backend Hosting

- **Frontend + Serverless API:** Deployed 24/7 on **Vercel over HTTPS** so you can play on mobile, tablet, or PC even when your computer is turned off. HTTPS also unlocks **real-time browser microphone access** on phones and tablets.
- **Health Endpoint:** `GET /api/health` returns live service status.
- **Online Co-op & Voice Chat:** Powered by **PeerJS (WebRTC P2P)** with host-authoritative 30Hz state sync and Web Audio `PannerNode` (HRTF) 3D proximity voice chat that muffles behind bunker walls and cuts out with radio static when a teammate is caught.

---

## Core Story & Two Escape Routes

You are trapped inside **Facility Sector 07**—a sprawling 8-sector underground AI bunker hunted by **The Listener**, a towering, heavily armored Titan warlord drawn to every sound you make. You have **300 seconds (5:00)** before oxygen fails.

### Route A: Main North Exit Blast Door
1. Locate **3 randomized Energy Fuses** across the 8 bunker sectors.
2. Hack **1 Security Override Terminal** (in **Mainframe Vault** or **Comms & Radar Hub**—hold `E` / `Space` / `USE` for 3 seconds).
3. Insert the fuses into the **Central Reactor Core** and hold `E` for 5 seconds to power up and open the **North Exit Blast Door**.

### Route B: West Service Vent Hatch (*Granny*-style Alternate Escape)
1. Find the **Crowbar** in the **Bio-Containment Lab**.
2. Find the **Gold Keycard** in the **Power Substation**.
3. Pry open the **West Service Ventilation Hatch** to escape silently without powering the Reactor.

---

## Key Features

- **Colossal Adaptive Titan AI ("The Listener"):**
  - Powered by a **1.0m prop-aware 8-directional A\* navigation grid** across the 92m × 92m bunker so he smoothly navigates around walls, crates, tables, consoles, server racks, and the Reactor.
  - **3-Ray Whisker Steering + Anti-Stuck Watchdog**, **Predictive Intercept Flanking**, and a **Dual-Brain AI Director**.
  - **4-State Sensory Machine:** `PATROL`, `INVESTIGATE`, `HUNT`, and `SEARCH_MEMORY` (actively checks hiding spots used 2+ times).
  - **Dynamic Interactions:** Rushes to crush thrown **Sonic Decoys**, **smashes through sealed Bulkhead Doors** with seismic punches, and drops staggered/stunned for 4.6s when hit by an **EMP Pulse**.
- **Live Microphone Noise Detection:** Real-time RMS decibel meter (`AnalyserNode`). Speaking, laughing, or gasping past the threshold sends an expanding **3D red sonar wave** from your character directly alerting The Listener. Includes a lobby **Sensitivity Slider** and `[V]`/`[H]`/`SONAR` fallback for playing without a mic.
- **Tactical Stealth, Traps & Gadgets:**
  - **Color-Coded Keycards (`RED` / `BLUE` / `GOLD`)** unlocking Armory & Comms sectors and the West Vent Hatch.
  - **4 Slam-Shut Bulkhead Doors** to stall the Titan for 8 seconds while escaping.
  - **Interactive Steel Hiding Lockers** (*Outlast*-style slatted peek view shielding you from visual detection).
  - **Broken Glass Floor Traps** (crouch to sneak silently; walking crunches loudly at 82dB!).
  - **Night Vision (`[N]`)**, **Sonic Decoy Flares (`[G]`)**, **EMP Stun Pulse (`[X]`)**, **Stamina + Sprint FOV Kick**, **Periodic Steam Hazard Vents**, **Dynamic Facility Blackouts**, **Collectible Supplies** (`O2`, `Battery + EMP`, `Decoy`), **Alien-style Motion Tracker Radar**, and **3-Strike Solo Attempts**.
- **Hollywood Procedural Web Audio DSP:** 100% synthesized—master compressor, 2.35s stereo cavern `ConvolverNode` reverb, waterphone drone, distant steel groans, cinematic brass **BRAAAM** hunt horn, stereo-panned Titan stomps, concrete footsteps, radar blips, glass crunch, hydraulic doors, EMP arc discharge, and Titan roar jumpscare.
- **Cinematic 3D Rendering:** Procedural PBR textures (albedo/normal/roughness/metalness), instanced bulkhead walls, planar floor reflections (desktop) + fast wet-sheen PBR fallback (mobile), procedural HDRI lighting, volumetric light shafts & FBM mist, GPU particle systems, and ACES Filmic post-processing (`Bloom`, color grading, proximity `ChromaticAberration`, `Vignette`).
- **Viral 9:16 Story Scorecard:** Auto-generates a downloadable **1080×1920 PNG** summarizing outcome, survival time, fuses installed, **Peak Real-Life Panic Spike (dB)**, MVP & Loudest Teammate badges, and 1-click challenge link sharing.
- **Installable PWA:** Includes web app manifest, crimson radar icons, Apple Web App metadata, and a caching service worker (`public/sw.js`) so you can install **LAST LIGHT** to your phone or desktop home screen.

---

## Controls

| Action | PC Keyboard / Mouse | Mobile / Tablet Touch |
| :--- | :--- | :--- |
| **Move** | `W A S D` / `I J K L` / `Arrow Up/Down` | Left Virtual Analog Joystick |
| **Sprint** | Hold `Shift` | Push Joystick past 82% |
| **Look / Turn** | Drag Mouse, `Arrow Left/Right`, `Q`/`R`, `U`/`O` (or double-click for Pointer Lock) | Drag right half of screen |
| **Interact / Hack / Door / Locker** | `E` / `Space` / `Enter` *(Fuses & supplies auto-pickup)* | `USE` thumb button |
| **Crouch / Sneak over Glass** | Tap `C` or hold `Ctrl` | `HIDE` button |
| **Flashlight** | `F` or `T` | `LIGHT` button |
| **Night Vision** | `N` | `NV` button |
| **Throw Sonic Decoy** | `G` or `1` | `DECOY` button |
| **Fire EMP Stun Pulse** | `X` or `2` | `EMP` button |
| **Cough / Sonar Fallback** | Hold `V` or `H` | Hold `HOLD FOR SONAR` |

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` (or your LAN IP on mobile).

To build for production:

```bash
npm run build
npm start
```

---

## Project Structure

- `src/app/page.tsx` — Minimal A24-style interactive acoustic landing page & lobby
- `src/app/manifest.ts` & `public/sw.js` — PWA manifest & service worker
- `src/app/api/health/route.ts` — Serverless health check endpoint
- `src/lib/bunkerLayout.ts` — 23×23 (92m × 92m) bunker map, 1m A\* pathfinding, interactables & props
- `src/lib/pbrTextures.ts` — Procedural PBR texture & diegetic signage generator
- `src/components/game/GameCanvas.tsx` — Decoupled 3D engine, universal controls & survival simulation
- `src/components/game/BunkerMap.tsx` — Instanced bulkheads, props, doors, terminals, traps & gadgets
- `src/components/game/MonsterAI.tsx` — Titan warlord 3D model & smart sensory AI state machine
- `src/components/game/HUD.tsx` & `TouchControls.tsx` — Motion tracker radar, Night Vision, locker peek & mobile controls
- `src/hooks/useMicDetector.ts` — Real-time RMS dB analyzer & `[V]` cough fallback
- `src/hooks/usePeerMultiplayer.ts` — PeerJS 30Hz sync & HRTF spatial proximity voice chat
- `src/hooks/useProceduralAudio.ts` — Multi-bus Web Audio DSP horror synthesizer
- `src/components/game/ShareCardGenerator.tsx` — 1080×1920 downloadable 9:16 scorecard
