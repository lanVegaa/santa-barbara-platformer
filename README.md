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
  - Title screen with PLAY and CUSTOMIZE (hat, shirt, legs, and board; saved locally)
  - Three levels: State Street, Beach, and Santa Barbara Pier
  - Throw cooldown bar (0.25 s) and aim reticle with a dotted trajectory preview
  - Victory card after State Street, then a surf ride along the coast to the Beach
  - Pier cutscene: Chad celebrates, the boss tackles him, the board flies off, and they crash into the aquarium
  - Hand-to-hand boss fight in the aquarium with SF2-style health bars and a round timer
  - Painted, outlined robbers and fighters; procedural beach wave sets and pier pilings with sunset glints

## Title Screen and Customize
- **Title screen**: PLAY starts the game. CUSTOMIZE opens the look screen.
- **Customize**: the base surfer is shown with four rows: HAT, SHIRT, LEGS and BOARD. Use the `<` `>` arrows (or A/D) to change a style, and the colour swatches (or Q/E) to change the colour.
  - **Hat**: None, Sombrero, Forward Cap, Backward Cap (colourable)
  - **Shirt**: Shirtless, Tee, Long Sleeve, Hoodie (colourable)
  - **Legs**: Jeans, Solid Shorts, Sport Shorts with white side stripes (colourable)
  - **Board**: surfboard colour
  - **Colours**: White, Black, Gray, Navy, Denim, Blue, Red, Green, Yellow
- Choices are saved in the browser's localStorage under `sbsurf-look-v2` and persist across reloads.
- **Esc** during play returns to the title screen.

## Levels
1. **State Street**: 30 robbers in waves of 4 to 7
2. **Beach**: 60 robbers in waves of 4 to 7, at a faster pace
3. **Santa Barbara Pier**: 70 robbers in scaling waves. Wave 1 has 3 robbers, and each wave adds one more, up to 10 per wave. At dusk.

A level is cleared when all of its robbers have come out and been stopped.
- **After State Street**: a "VICTORY!" card, then the surfer rides a wave along the coast to the Beach.
- **After the Beach**: a "BEACH CLEAR" banner, then the Santa Barbara Pier starts. There is no victory card here.
- **After the Pier's robbers**: a cutscene. Chad raises his arms, the Crime Boss runs in from off-screen and tackles him, the board flies away, and both crash into the aquarium. The screen then switches to the boss fight.
- **Boss fight**: Chad vs Crime Boss. Each has a 100-point health bar and a 99-second round timer. Beating the boss wins the game. If time runs out, the fighter with more health wins.

## Controls
- **A / D**: move left / right
- **W or Space**: jump (short input buffer and coyote time)
- **Mouse**: aim. The surfer faces the cursor and the board follows the aim line.
- **Left click**: throw the surfboard. The hand stays empty until the 0.25 s cooldown ends.
- **Menu**: W/S or arrow keys to select, Enter or click to choose, A/D to change a style, Q/E to change a colour
- **R, click, or Space**: restart after a game over

### Boss fight controls
- **Left click**: punch (high, short reach)
- **Right click (hold)**: block. Blocked hits do 20% damage.
- **Space (hold)**: duck. Ducking dodges high punches. Sweeps are low and still hit a ducking fighter.
- **A / D**: step toward or away from the boss
- The Crime Boss punches, hooks, sweeps, blocks, and ducks. He reacts to punches that start close to him.

### SECRET level select
- **SECRET button** (bottom-left corner of the game screen) opens a level select panel.
- Options: 1. State Street, 2. Beach, 3. Santa Barbara Pier, 4. Boss Fight.
- Pick with the digit keys 1-4 or by clicking an option. Escape or a click outside the panel closes it.
- Choosing an option starts a fresh run at that level. The boss fight option jumps to the aquarium fight.
- The button is hidden during the victory card, the surf ride and the pier cutscene.

### Fighter looks
- **Chad**: shirtless, blue jeans, bare feet, short dark hair with a red headband. Loosely based on the reference sprite the owner shared. Drawn procedurally, not copied pixel for pixel.
- **Crime Boss**: horizontal black and white sleeveless jumpsuit with bare muscular arms.

## URLs
- **Local dev**: http://localhost:3000/
- **Sandbox preview**: served through the sandbox port 3000 URL
- **GitHub**: https://github.com/lanVegaa/santa-barbara-platformer

## Project Structure
- `src/index.tsx`: Hono route that renders the page and canvas
- `src/renderer.tsx`: JSX HTML shell
- `public/static/game.js`: game loop, physics, AI, input, menus, level flow, cutscene, boss fight, and procedural pixel art (canvas, no dependencies)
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
1. Upgrade the platformer surfer and the State Street background to the same detail level as the robbers and fighters
2. Add a pause key
3. Add high-score storage (D1 for the hosted version)
4. Add touch controls for mobile

## Deployment
- **Platform**: Cloudflare Pages (Hono + Vite build)
- **Status**: Local build passes. Not yet deployed. Deploy path (Cloudflare BYOK or Genspark hosted) is waiting on the owner's choice.
- **Last Updated**: 2026-12-04 (game.js v=21, style.css v=6)
