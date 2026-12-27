# Plan: a desert world in the style of the Dune films

This file is the brief for a Claude Code cloud session. Read it fully, then do the stages in order. The owner's reference photos are attached to the first message of the session. If you cannot see them, say so and wait before stage 2.

## Goal

`/world` is a voxel world where a visitor walks around and opens the owner's projects. Today it is a green island at a pink sunset with eight arcade machines. Replace it with a world in the style of the Dune films (all three parts), and store the map in a better way than today's JSON.

The photos show the **style**, not a list of things to copy. What you build is up to you: a palace, dunes, rocks, a landing field, something huge half buried in the sand. Play with it. The result should make someone stop and look around.

## Rules

- Base branch: `cloud`. Each stage is its own branch and its own pull request into `cloud`. You may merge those yourself once the checkpoint passes, but the one from stage 2 only after the owner's OK. **Never push to `master` and never merge into it: every push there deploys to production.** Do not run the deploy workflow or rewrite history.
- **Stop after stage 2 and wait for the owner's answer.** See "Stop and ask".
- One-line commit messages with `feat:`, `fix:`, `style:`, `test:` or `chore:`. No AI co-author or attribution lines in commits or pull requests.
- Write code without comments.
- Talk to the owner in Polish, short and concrete. Code, commits and pull requests are in English.
- Look up current docs before you use a library API.
- Mention unrelated problems in the pull request, do not fix them.
- If a decision is missing here, choose yourself and list it in the pull request.
- If `bun install` fails behind the session's proxy, install with `npm install --no-package-lock` and keep running everything with Bun.
- Few tests, only at the checkpoints. No benchmarks beyond the one budget check below.

## Decisions already made

- The new world **replaces** the island. The island is kept as the git tag `map-backup-island`, so its generator, edits, tests and unused textures can go.
- The map comes from two sources: **code** that builds it, and a small **text file with the owner's own edits** from build mode. No `.schem`, no Blender, no binary map in git.
- The owner's edits must survive your later changes to the building. See stage 1.
- The arcade machines become **carved stone tables with a hologram** of the project floating above them.
- The sky is the **eclipse from Part Two**: orange sky and dust, a low sun with a bite taken out of it, everything washed in orange. One fixed time, no day and night.
- The look stays blocky: 1 m blocks for the architecture, and detail made of **small cubes, down to 1/8 of a block** (lattices, reliefs, furniture, lamps, tables). No smooth models.
- Small-cube details are finished pieces. In build mode the owner places them like any other block. There is no chiselling of single cubes in the game.
- TypeScript, React, three.js, React Three Fiber, Vite and Bun stay. No new runtime dependencies unless there is no sane way without one.
- The movement stays exactly as it is: do not change `physics/mc189.ts`, `physics/types.ts` or `tests/physics/vectors.json`. New collision boxes belong in `physics/world.ts`.
- The parkour plates and timer stay. Do not build a course: the owner does that.
- This is a public site. Everything in it is original work in that style. No film stills, logos, or names from the books and films in the repo or on the page. Never commit the reference photos. Draw textures with a script, or use CC0 ones (ambientCG, Kenney) and name the source in the pull request.

## The style

What the photos and films have in common. Use it as a checklist when you look at your own screenshots:

- **Mass.** Thick walls, huge plain surfaces, overhanging blocks, stepped and tapered forms, deep doorways. People look tiny. Brutalism, ziggurats, bunkers.
- **Few openings, strong light.** Dark rooms, and one bright source: a lattice window, a slit, an opening in the roof. Light falls in shafts and lands on the floor.
- **Lattices.** A wide low arch, three round windows in a row, a full-height screen between two curved buttresses. Geometric patterns of squares, circles and stars, seen as a silhouette against the light.
- **One rich detail per plain room.** A bronze relief with a sun and flowing lines, a metal panel with fish, a carved door, a long patterned carpet. Everything around it stays quiet.
- **Materials.** Rough stone blocks with visible courses, ribbed and board-marked concrete, sand-coloured plaster, dark carved wood, hexagonal or star-patterned floors, aged bronze and gold.
- **Lamps.** Rare: glowing rings and floating globes, warm and small.
- **Colour.** Indoors sand, umber and near-black with warm light. Outdoors orange on orange, long soft dunes, dark rocks, haze that swallows the horizon.

Three things the interviews explain, worth using:

- Rooms get their light through **light wells**: channels and slits in the thick walls and roof that bounce sunlight in, often in a row along one side of a long hall.
- The lattices come from Indo-Islamic jali and mashrabiya screens. The stepped volumes and fine lines come from Carlo Scarpa.
- The forms come from ziggurats, World War II bunkers, Egyptian, Maya and Aztec buildings, and Brazilian and Soviet brutalism. Part Three adds an inverted pyramid that dominates the city. Sloped walls answer the storms.

The owner may paste links to interviews in the first message. Read those first. If there are none, start with these:

- https://www.pushing-pixels.org/?p=19278
- https://theasc.com/articles/dune-fear-is-the-mind-killer
- https://parametric-architecture.com/dune-part-three-architecture-design/

Also useful: https://en.wikipedia.org/wiki/Mashrabiya for lattice patterns, and https://0fps.net/2018/02/21/voxel-lighting/ for sky light in voxel worlds.

## Stage 1: the map format

Pull request 1. The island may still be there at the end of this stage, or already be replaced by a flat placeholder. Pick what is simpler.

Today `worldgen/world-edits.json` has 34,937 rows (890 KB) of "put or remove a block". It is a log: it only grows, the order matters, and the generator slices it at fixed row numbers. Visitors never load it. They get `public/world/world.bin`, baked at build time, 174 KB after brotli. Keep that part.

1. The world is built from named **parts** (a hall, a courtyard, a rock), each with an origin and a bounding box, written in its own local coordinates. Moving a part means changing its origin.
2. The owner's edits live in one text file, sorted, at most one entry per cell, block names instead of numeric codes, and nothing in it that equals the generated world. Two people editing different places must merge without conflicts. You choose the exact syntax.
3. Each edit belongs to the part it stands in, in that part's local coordinates, so **moving a part moves the owner's additions with it**. Edits outside every part are stored in world coordinates.
4. Each edit also remembers what the generator had in that cell. When the world is baked, check every edit: the remembered block still matches, and no group of added blocks that used to touch something now hangs in the air. **On a mismatch the bake fails** and prints the part, the coordinates and the blocks. Whoever changed the building then fixes the entries. Add a script that runs only this check.
5. Build mode (`B`, development only) keeps its Save, Discard and Keep building dialog. Save now writes the difference between the current and the generated world, instead of appending rows. Placing a block and removing it again must leave the file unchanged.
6. The physics tests use the island as their playground: `terrain.test.mjs` tests only the island, and `adapter.test.mjs`, `parkour.test.mjs` and `bake.test.mjs` generate it. Give them a small fixture world of their own, so that the map can change freely. Keep every movement check. Delete the checks that only describe the island.
7. Add a short test for points 3 and 4: move a part and the edit follows; change a wall and the bake names the hanging blocks.

**Checkpoint 1.**

## Stage 2: a sample

Pull request 2, into `cloud`, on top of stage 1. A small piece that shows the final quality, not a draft of the whole world:

1. The eclipse sky, the sun, the haze and the light outdoors.
2. A patch of dunes and rocks that runs into the horizon. The map ends at 196 blocks from the centre, so what lies beyond has to be a cheap backdrop.
3. One finished hall with at least one lattice made of small cubes, one relief, a carpet and lamps.
4. One hologram table with a real project: its screenshot, name and status, a highlight when the player is near, `E` or a tap opens the existing project panel.
5. The indoor light. See "What the engine does today".

**Checkpoint 2, then stop.**

### Stop and ask

Push everything first, because an idle session can lose files that exist only there. Then send the owner 6 to 8 screenshots in the session (`SendUserFile`): outdoors towards the sun and away from it, the outside of the building, the hall from both ends, the lattice, the table up close, and one phone-sized view. Add one sentence per screenshot at most. Then ask what to change. Do not start stage 3 before the owner says the style is right.

## Stage 3: the whole world

Pull request 3, or several if it gets large. Build the rest in the approved style. It needs:

- a start point with a strong first view, and a hologram table in sight straight ahead of it;
- all eight projects from `src/projects.ts`, spread so that finding them is a walk through the world, and none hidden;
- something to see from the air, because players can fly;
- no holes to the void, no spot a player cannot get out of, no doorway lower than two blocks.

Look at your own work. After every larger piece take screenshots from eye height, compare them with the style list, and fix what looks empty, noisy or flat. Do this at least twice per place.

**Checkpoint 3.**

## Stage 4: finish

Pull request 4.

1. Remove what the island left behind: generator files, blocks, textures, particles, colours and settings that nothing uses. Run `knip` once.
2. Texts: `README.md`, `index.html`, `world.html` and `src/home/Hero.tsx` mention arcade machines, a minecraft hub or show the old picture. It is still a Minecraft-style world, so keep that word.
3. New pictures from the new world, in the same sizes and formats: `public/images/world-sunset.webp` and `public/opengraph-image.png`.
4. Delete this file in the last commit.
5. Open a **draft** pull request from `cloud` into `master` with a summary. The owner merges it.

**Checkpoint 4.**

## Checkpoints

Run once per checkpoint and fix what fails:

1. `bun run typecheck`, `bun run lint`, `bun run test:physics`.
2. `bun run build`. `world.bin` stays under 300 KB after brotli (the bake test checks it).
3. `bun run test:smoke`. Its touch check walks straight ahead from the start point until it reaches a project, so it depends on the layout.
4. From checkpoint 2 on: screenshots, looked at by you.

**Budget for phones.** Before the island goes, read the triangle and draw call counts once at the start point in low quality mode (`renderer.info`). The new world must not need more there. Small-cube details are the risk: merge their faces, share geometry between copies, and draw simpler versions far away.

## What the engine does today

- The map is 400 x 96 x 400 blocks, x and z from -200, y from -8. One byte per cell, so at most 255 block types. 175 are used, many of them only by the island. Small-cube pieces may need a list of their own instead of block types.
- Vertex positions are packed in 1/160 of a block and texture coordinates in 1/80, so 1/8 steps are exact.
- **There is no sky light.** The mesher spreads light only from glowing blocks. The ambient light is the same everywhere, so a closed room is as bright as the desert at noon, apart from corner shading. Dark halls with bright windows need sky light per vertex, spread through the openings, or something equally good.
- The sun has real shadows (two cascades) and god rays in high quality mode. `SUN_DIR` in `scene/sky.ts` points to +x and -z at 14 degrees, so openings that face it get direct light. Shadows of small-cube lattices have to be sharp enough to draw their pattern on the floor.
- God rays start from the sun on the screen. They do not make shafts of light inside a room.
- `render/lamps.ts` holds nine lamp positions that are compiled into the shaders.
- Tied to the island outside `worldgen/`: `SPAWN` in `map/world-data.ts`, `FOUNTAIN_FALLS` in `map/layout.ts`, the colours in `map/chunks.ts`, `scene/LighthouseBeam.tsx`, `scene/particles.ts`, `scene/Decorations.tsx` (plants), the sea in `render/VoxelMap.tsx`, the leaf list in `scene/SunLight.tsx`.
- Low quality mode (`quality.ts`) is used on touch devices and on machines with 4 or fewer cores. It has no god rays and fewer pixels.

## Known traps

- World data, edits, camera and block state live on `globalThis` in development so that hot reload does not duplicate them. After a change to the generator, reload the page fully.
- Every material patched with `onBeforeCompile` needs its own stable `customProgramCacheKey`, and a stand-in in `scene/standIns.ts` so that its shader compiles during loading.
- Tone mapping is a full-frame effect, so `toneMapped={false}` on a material does nothing. Screens use an inverse tone mapping patch (`machines/ArcadeMachine.tsx`). A hologram has to stay readable both in sunlight and in the dark.
- Panes and bars use one function for both drawing and collision. Keep it that way for new pieces.
- `world.bin` is baked by the `predev` and `prebuild` scripts. Plain dev generates the world live. `/world?baked=1` in dev uses the production path.

## Screenshots without a GPU

- Chrome is preinstalled and `CHROME_PATH` points to it. `playwright-core` with `--no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` works. `tests/smoke.ts` shows the setup.
- In the dev server, `/world?pose=x,y,z,yaw[,pitch]` freezes the camera there (feet position; yaw 0 faces +z, 180 faces -z; positive pitch looks down). Take screenshots that way, before Play. After Play the frames are very slow.
- The session has few cores, so the page picks low quality mode. Override `navigator.hardwareConcurrency` and `navigator.deviceMemory` with 8 to see what desktop visitors see, and check both.
- Open one world page at a time.
- Do not commit screenshots to the pull request branches.

## Pull requests

Each one lists: what changed, the checkpoint results including anything that failed or was skipped, decisions you made on your own, and unrelated problems you saw. Frame rate on a real GPU and on a phone cannot be tested in the session, so say that it needs the owner.
