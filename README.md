# Santa Barbara Surf Platformer

## Project Overview
- **Name**: webapp (repo: santa-barbara-platformer)
- **Goal**: A pixel-art side-scrolling game on a repeating State Street block. The surfer throws his board at robbers who run in waves.
- **Features**:
  - Side-view surfer with run, jump, and mouse-aimed board throw
  - Board physics: the throw follows the mouse direction, then bounces and spins
  - Robber waves of 4 to 7, which get faster and come more often as waves go on
  - Three lives with brief invulnerability after a hit
  - Score (robbers stopped) and wave counter
  - Detailed pixel city: Spanish stucco and tile roofs, peach arcades, cafés with umbrellas and patio heaters, bookstore, Old Town clock tower, blue banner, string lights, palms, sycamores, lamps, brick sidewalk
  - Parallax mountain backdrop
  - Throw cooldown bar (0.25 s) and aim reticle with a dotted trajectory preview

## Controls
- **A / D**: move left / right
- **W or Space**: jump (short input buffer and coyote time)
- **Mouse**: aim. The surfer faces the cursor and the board follows the aim line.
- **Left click**: throw the surfboard. A 0.25 s cooldown applies before the next throw.
- **R, click, or Space**: restart after a game over

## URLs
- **Local dev**: http://localhost:3000/
- **Sandbox preview**: served through the sandbox port 3000 URL
- **GitHub**: https://github.com/lanVegaa/santa-barbara-platformer

## Project Structure
- `src/index.tsx`: Hono route that renders the page and canvas
- `src/renderer.tsx`: JSX HTML shell
- `public/static/game.js`: game loop, physics, AI, input, and procedural pixel art (canvas, no dependencies)
- `public/static/style.css`: page and canvas styling

## Data Architecture
- **Data Models**: None. All state lives in memory in the browser.
- **Storage Services**: None. No high scores are saved yet.

## Features Not Yet Implemented
- Saved high scores
- Multiple levels or a scrolling end point
- Board retrieval after a throw (the board is currently always in hand)
- Sprites traced directly from the reference photos. The city is drawn procedurally in the style of those photos.
- Mobile touch controls

## Recommended Next Steps
1. Hand-pixel the surfer and robber sprites at higher resolution
2. Add a title screen and a pause key
3. Add high-score storage (D1 for the hosted version)
4. Add touch controls for mobile

## Deployment
- **Platform**: Cloudflare Pages (Hono + Vite build)
- **Status**: Local build passes. Not yet deployed to Cloudflare.
- **Last Updated**: 2026-12-02
