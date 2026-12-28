# kryo.dev

My portfolio: a project list, and a Minecraft world where each project is a hologram table.

**https://kryo.dev**

<p>
  <img src="public/images/home-hero.avif" alt="The home page: the desert palace drawn with points of light" width="49%">
  <img src="public/images/home-hologram.avif" alt="A project picked from the list, shown as a hologram above its table" width="49%">
  <img src="public/images/home-map.avif" alt="The whole map of the world with the page text hidden" width="49%">
  <img src="public/images/world-loading.avif" alt="The loading screen with the finished map of the world" width="49%">
</p>

<p>
  <img src="public/images/world-sunset.webp" alt="The desert palace at sunset" width="49%">
  <img src="public/images/world-hall.avif" alt="A sandstone hall lit through a patterned window" width="49%">
  <img src="public/images/world-steps.avif" alt="A stepped hall with hologram tables" width="49%">
  <img src="public/images/world-pool.avif" alt="An indoor pool in front of a round window" width="49%">
</p>

## Under the hood

- **A world made of light.** The home page draws the same map as the game with its own 15 kB WebGL2 renderer, without three.js.
- **A whole world in 109 kB.** 400 × 96 × 400 blocks, no model files. Web workers turn them into 3D meshes in your browser.
- **A loading screen that tells the truth.** Each piece of the map lands when that part of the world is ready, drawn off the main thread with OffscreenCanvas.
- **Minecraft 1.8.9 movement.** 20 ticks per second, with the same sprint, jump and sneak numbers.
- **Light you can see.** A shader traces sunbeams through the windows and the dust in every frame.

Built with TypeScript, React 19, three.js, Vite and Bun.
