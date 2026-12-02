# Santa Barbara Surf Platformer

## Project Overview
- **Name**: webapp (repo: santa-barbara-platformer)
- **Goal**: A 2D pixel-art side-scrolling platformer set on a repeating Santa Barbara State Street block, where a surfer can throw his board.
- **Features**:
  - Side-view surfer with run, jump, and board throw
  - Repeating street tile (shops, awnings, palms, heaters, café tables, sidewalk brick)
  - Parallax mountain backdrop
  - Throw cooldown HUD bar (0.25 s)

## Controls
- **A / D**: move left / right
- **W or Space**: jump (short input buffer and coyote time for responsive jumps)
- **Left click**: throw surfboard. The board flies forward, bounces, and spins. A 0.25 s cooldown applies before the next throw.

## URLs
- **Local dev**: http://localhost:3000/
- **Sandbox preview**: served through the sandbox port 3000 URL
- **GitHub**: https://github.com/lanVegaa/santa-barbara-platformer

## Project Structure
- `src/index.tsx`: Hono route that renders the page and canvas
- `src/renderer.tsx`: JSX HTML shell
- `public/static/game.js`: game loop, physics, input, rendering (canvas, no dependencies)
- `public/static/style.css`: page and canvas styling

## Data Architecture
- **Data Models**: None. All state lives in memory in the browser.
- **Storage Services**: None required.

## Features Not Yet Implemented
- Enemies, collectibles, or a goal/score system
- Multiple levels or a scrolling end point
- Board retrieval after a throw (the board is currently always in hand)
- Art based directly on the reference photo (the sprite is a simple placeholder)
- Named shop signs from the street reference

## Recommended Next Steps
1. Replace the placeholder sprite with a hand-drawn pixel sprite of the reference surfer
2. Add obstacles and collectibles (wax bars, bells) for gameplay goals
3. Add a mobile touch layout
4. Add a title screen and a pause key

## Deployment
- **Platform**: Cloudflare Pages (Hono + Vite build)
- **Status**: Local build passes. Not yet deployed to Cloudflare.
- **Last Updated**: 2026-12-02
