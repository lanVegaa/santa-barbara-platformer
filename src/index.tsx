import { Hono } from 'hono'
import { renderer } from './renderer'

const app = new Hono()

app.use(renderer)

app.get('/', (c) => {
  return c.render(
    <main id="game-page">
      <h1>Santa Barbara Surf Platformer</h1>
      <canvas id="game" width={480} height={270} tabIndex={0}></canvas>
      <p id="controls">Menu: W/S then Enter, or click · Customize: hat, shirt, legs, board · Play: A / D move · W or Space jump · Mouse aim · Left click throw surfboard (0.25s cooldown) · Pier boss fight: left click punch, right click block, Space duck · SECRET (bottom-left) opens a level select: 1-4 or click · Esc returns to menu</p>
      <script src="/static/game.js?v=21"></script>
    </main>
  )
})

export default app
