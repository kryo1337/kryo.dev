# Plan: get kryo.dev ready to be pinned on GitHub

This file is the brief for a Claude Code cloud session. Read it fully, then do the stages in order.

## Goal

The repo should look good to someone who opens it from the GitHub profile: clear structure, readable code, a short README, no leftovers. The site and the world must look and behave as they do today.

## Rules

- Work on this branch, or on the branch the session gives you, based on `cloud`. **Never push to `master`: every push there deploys to production.** Do not run the deploy workflow, merge, or rewrite history.
- Finish with a **draft** pull request into `master`.
- One or a few commits per stage. One-line messages with `feat:`, `fix:`, `style:`, `test:` or `chore:`. No AI co-author or attribution lines in commits or in the pull request.
- Write code without comments.
- Do not change `physics/mc189.ts`, `physics/types.ts`, `tests/physics/SPEC.md`, `vectors.json` or the shader code, except for import paths.
- Mention unrelated problems in the pull request, do not fix them.
- Look up current docs before using Vite, Bun, React Compiler or Playwright APIs.
- **Few tests, only at the three checkpoints below.** Between them, `tsc` is enough to catch broken imports. Do not benchmark.
- If a decision is missing here, pick the simplest option and list it in the pull request.

## Decisions already made

- TypeScript, React, Three.js and React Three Fiber stay. No rewrite in another language.
- Next.js goes. Vite replaces it, as a static build with two pages (`/` and `/world`).
- Bun replaces npm and Node everywhere: install, scripts, tests, build, CI, Docker.
- The hand-made map edits move from `.ts` to one JSON file. No Blender and no `.schem`.
- Build mode saves to that file by itself. The `G` export goes away.
- README is minimal. No licence file.
- Dependencies: newest versions inside the current ranges, plus `sharp` 0.35. Keep `three` on 0.182, `eslint` on 9 and `typescript` on 5.9 (`typescript-eslint` does not support 7 yet).

## Stage 1: Bun and Vite, Next.js out

1. Check `bun --version` and `bun install`. Cloud sessions have known proxy problems with Bun. If `bun install` fails, install with `npm install --no-package-lock`, keep using Bun to run everything, and say in the pull request that `bun.lock` still has to be generated locally.
2. Replace `package-lock.json` with `bun.lock`. Set `packageManager`. Run the scripts with the Bun runtime (`bun --bun`).
3. Remove `next`, `eslint-config-next`, `jiti`, `clsx`, `tailwind-merge`, `baseline-browser-mapping`, and `tailwindcss-animate` and `@tailwindcss/typography` after confirming that no class uses them. Bun imports `.ts` directly, so `scripts/` and `tests/physics/` need no `jiti`.
4. Set up Vite with `@vitejs/plugin-react`, `@tailwindcss/vite` and React Compiler (`reactCompilerPreset` with `@rolldown/plugin-babel`). Output goes to `dist/`. ESLint uses `typescript-eslint` and `eslint-plugin-react-hooks`.
5. Eleven files import from `next`. Replace:
   - `next/image` with `<img>` (it runs unoptimized today; `fill` is `absolute inset-0 h-full w-full`; keep the priority of the hero image and lazy loading elsewhere);
   - `next/link` with `<a>`, `next/dynamic` with `lazy` and `Suspense`;
   - `next/font` with self-hosted `@fontsource/press-start-2p` and `@fontsource/vt323` (latin, 400), still exposed as `--font-minecraft` and `--font-tui`;
   - `robots.ts` and `sitemap.ts` with static files that have the same content.
6. Prerender both pages to HTML at build time and hydrate them, as Next.js does now: the project text must be in the HTML of `/`, and the loading screen in the HTML of `/world`.
7. Keep every head tag: title, description, canonical, author, creator, robots, Open Graph, Twitter, icons, the JSON-LD block, the font and image preloads. On `/world` also keep the two `preload as="fetch"` links for `world.bin` and the versioned `textures.png`, with their `media` attribute. Compare with the live pages at https://kryo.dev and https://kryo.dev/world.
8. Keep the URLs: `/`, `/world`, `/opengraph-image.png`, `/icon.png`, `/apple-icon.png`, `/favicon.ico`, `/robots.txt`, `/sitemap.xml`, a 404 page. `/world` must also work in the dev server.
9. Leave `process.env.NODE_ENV` in the world code as it is: Vite replaces it, and the tests and scripts run the same files under Bun.
10. Update `deploy/Dockerfile` (`oven/bun:1-alpine`, `dist/`), `deploy/nginx.conf` (the immutable cache rule for `/_next/static/` moves to Vite's asset folder), `.dockerignore`, `tsconfig.json` and `.github/workflows/ci.yml`. CI also runs the physics tests. Do not change the `deploy` job.
11. Write a short browser smoke test, `tests/smoke.ts`, that runs against `dist/`. See "Smoke test" below.

**Checkpoint 1.**

## Stage 2: structure and readability

1. Drop the `src/components` and `src/app` levels. Target layout:

   ```
   src/
     home/        home page, Hero, HeroTerminal, ProjectBrowser
     ui/          shared by both pages: ImageLightbox, Button, Panel, status, shared styles
     projects.ts  was lib/data.ts
     world/
       World.tsx, WorldClient.tsx, WorldLoader.tsx, LoadingOverlay.tsx, load.ts, quality.ts
       map/       blocks, voxels, layout, fluids, world-data, index (was map.ts)
       worldgen/  arena, trees, terrain (was worldgen-terrain), fountain, noise, generate, bake, edits.ts, world-edits.json
       player/    Player, raycast, camera, controls, input, settings, usePointerLock, parkour
       build/     palette, placement, saving
       machines/  ArcadeMachine, machine-model, NameTag, pixelFont, screens, ProjectPanel
       physics/   unchanged
       render/    existing files, VoxelMap
       scene/     existing files, Decorations, Lanterns, particles, dispose
       ui/        world-only interface
   ```

   Use `git mv` so the history follows the files. Adjust the layout where imports show a better fit.
2. `worldgen.ts`: `buildWorld()` is one function of about 640 lines. Split it into named steps (heights and lake shore, stream, ground, hand-placed terrain, machines, trees, plants) in separate files. Keep the order of operations and every call to the noise functions.
3. `World.tsx`: move out `LoadingOverlay`, the machines, and the build mode state and key handling.
4. `Player.tsx`: move out `raycastVoxel` and the block placement logic, and split the long `useFrame` callback into named steps.
5. Map edits: `world-edits.ts`, `lighthouse-rows.ts` and `spawn-rows.ts` become one `world-edits.json`, one row per line, in the exact order of today's `WORLD_EDITS` array (the lighthouse and spawn rows sit in the middle of it). The order matters: the generator treats rows before index 506 and from index 3067 differently.
6. Delete `public/textures/wood_red.png`. Run `knip` once and remove dead exports, but keep what the tests use.

**Checkpoint 2.**

## Stage 3: build mode saving and README

1. Build mode exists only in development (`BUILD_ENABLED`). New flow:
   - `B` enters build mode. Leaving it without changes just leaves.
   - Leaving it with unsaved changes releases the pointer and opens a dialog in the style of the pause menu: **Save**, **Discard**, **Keep building**.
   - Save sends the rows to a dev-only endpoint in a Vite plugin (`configureServer`), which validates them and appends them to `world-edits.json`. `editExport` already produces the right rows, including flowing water. After a successful save the current world becomes the new starting point, so a later Discard does not undo it. A failed save shows an error and keeps the changes.
   - Discard restores the world as it was at the last save (`resetWorld` does the reverting) and refreshes the meshes.
   - Remove the `G` key, its hint in the HUD and the console output.
   - Writing the JSON file must not reload the open page, but a manual reload must show the saved edits. The plugin's `hotUpdate` hook can return an empty list for that file; check that the module is still invalidated.
   - None of this may end up in the production bundle.
2. `.gitignore`: remove the Next.js, Vercel and Yarn entries, add `/dist/` and `/.claude/`, keep `/public/world/` and `.env*.local`.
3. `README.md`, in English, minimal: name and one or two sentences, a link to https://kryo.dev, the image `public/images/world-sunset.webp`, the world controls (default keys from `settings.ts`), and the commands to run it. The home page is a terminal-style project list, so the words "project grid" must go. No badges, no emoji.
4. Update the description and scripts in `package.json`.

**Checkpoint 3.** Then delete this file in the last commit and open the draft pull request.

## Checkpoints

Run once per checkpoint, and fix what fails:

1. `tsc`, ESLint, `bun audit`.
2. The physics tests. The terrain test must still print the store hash `e7217682f2116945`.
3. The production build. The baked world must not change: `sha256sum public/world/world.bin` is `fdade35f945c6f7d3b4f657c7ef380a7b6a01b356f4e595279a243a51f32a436`. If it differs, the refactor changed the world: find the cause, do not accept the new hash.
4. The smoke test.

Only at checkpoint 3 also:

- In the dev server: enter build mode, place a block, and try Discard, then Save. The row must be in `world-edits.json` and the block must survive a reload. Then restore the file.
- `docker build -f deploy/Dockerfile .` if Docker works in the session. Otherwise the CI job on the pull request covers it.
- Search `dist/` for the save endpoint: it must not be there.

### Smoke test

Keep it short, under a minute: `/` shows 8 projects and the project text is in the raw HTML; arrow keys move the selection; the lightbox opens and Escape closes it; `/world` finishes loading and Play locks the pointer; no console errors and no failed requests on either page.

What was learned by running such a test on the current site without a GPU:

- `playwright-core` with the preinstalled Chrome (`CHROME_PATH`) and `--no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` works.
- The viewport must be at least 768 px wide, otherwise `/world` shows "Desktop only".
- Set `navigator.hardwareConcurrency` to 2 (low quality mode) and turn off `fullscreenOnPlay` in `localStorage` (`kryo.world.settings`, `version: 1`) before the page loads.
- After Play the frames are very slow. Do not take screenshots there, and do not test walking: it was unreliable. For a machine panel, open the dev server at `/world?pose=x,y,z,yaw` next to a machine.

## Known traps

- World data, edits, camera and block state live on `globalThis` in development so that hot reload does not duplicate them. Keep that.
- Every material patched with `onBeforeCompile` needs its own stable `customProgramCacheKey`.
- Tone mapping is a full-frame effect, so `toneMapped={false}` on a material does nothing.
- Panes and bars use one function for both drawing and collision. Keep it shared.
- The physics tests need the plaza patch x -11..11, z -8..-5 empty.
- `allowImportingTsExtensions` in `tsconfig.json` is on purpose.
- The mesh worker is created with `new Worker(new URL('./mesh.worker.ts', import.meta.url), { type: 'module' })`. Check that it is bundled in the production build and that the fallback warning does not appear.

## Pull request

List: what changed per stage, checkpoint results (including anything that failed or was skipped), the home page JavaScript size against today's 218 KB gzip, decisions you made on your own, and unrelated problems you saw.
