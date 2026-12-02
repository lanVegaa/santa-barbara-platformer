import { Hono } from 'hono'
import { renderer } from './renderer'

const app = new Hono()

app.use(renderer)

app.get('/', (c) => {
  return c.render(
    <main id="game-page">
      <h1>Santa Barbara Surf Platformer</h1>
      <canvas id="game" width={480} height={270} tabIndex={0}></canvas>
      <p id="controls">A / D move · W or Space jump · Mouse aim · Left click throw surfboard (0.25s cooldown) · Stop the robber waves</p>
      <script src="/static/game.js?v=4"></script>
    </main>
  )
})

export default app
