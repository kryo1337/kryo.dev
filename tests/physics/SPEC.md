# Minecraft Java 1.8.9 player movement: implementation spec

**How solid this is.** Every formula below was checked against two sources.
- **mcpk.wiki.** I read the raw wikitext of 38 pages through `index.php?title=<Page>&action=raw`, so nothing passed through a summarizer.
- **Decompiled 1.8.9 client.** I read the MCP 1.8.9 source in the third-party repo Marcelektro/MavenMCP-1.8.9, commit `6bc307e9f937728886d3859987c0d3b441d14557`. It is a decompilation, not Mojang's code. Every code snippet that mcpk.wiki quotes (jump, sprint, sneak guard, 45° strafe, ladder, soul sand, web, slime, water detection) matches it.
- **Test vectors.** I generated them with a small tick simulator I wrote myself. It emulates Java's 32-bit float arithmetic and the `MathHelper` sine lookup table. It reproduces the mcpk jump-height table to 4 decimals and the Minecraft Wiki speeds of 4.317, 5.612, 1.3 and 7.127 m/s.

**Source keys** (each key is a URL):
- **[MCPK:X]** = `https://www.mcpk.wiki/wiki/X`, where X is the page name with spaces as underscores.
- **[MCP f#Lx-y]** = `https://github.com/Marcelektro/MavenMCP-1.8.9/blob/6bc307e9f937728886d3859987c0d3b441d14557/src/main/java/net/minecraft/` + `f#Lx-Ly`.
- **[MCW:X]** = `https://minecraft.wiki/w/X`. These pages were read through a summarizing fetch tool, so treat them as secondary.

**Conventions.**
- 1 tick = 50 ms, 20 ticks per second. 1 m = 1 block.
- Minecraft axes: +X east, +Z south, Y up. Yaw 0° faces +Z and yaw 90° faces −X [MCPK:Movement_Formulas].
- "dz" is the displacement in one tick. Tick 1 is the jump tick. "y after tick k" is the height after that tick's move.
- In the mcpk Tiers table, row n is the height at the *start* of tick n, which is my "y after tick n−1".
- **Gap vs travel:** "Nb" in parkour notation is the block gap. The player's centre has to travel N − 0.6 m [MCPK:Longest_Jumps] [MCPK:Parkour_Nomenclature].
- In mcpk jump distances, travel counts ticks 0 to T−1. Tick 0 is the last ground tick, which still counts as on-ground [MCPK:Nonrecursive_Movement_Formulas].

---

## 0. Float-precision conventions (for a TypeScript port)

Java mixes `float` (32-bit) and `double` (64-bit). In TypeScript, a JS `number` is a double. Wrap every float32 operation result in `Math.fround`, and widen a float to double only where Java does. `fr(x)` below means `Math.fround(x)`. The simulator behind `vectors.json` follows these rules exactly.

**Double (plain JS number):**
- Position, the player box, and motion vx/vy/vz.
- All collision math: clipping, the sneak guard back-off of 0.05, step height `fr(0.6)` = 0.6000000238418579 used as a double.
- The momentum threshold `|v| < 0.005`.
- Gravity: `vy -= 0.08`, then `vy *= 0.9800000190734863`.
- Friction: `vx *= f4` and `vz *= f4`, where f4 is float32, widened.
- Water: multiply vx, vy, vz by 0.800000011920929, then `vy -= 0.02`. Hop sets `vy = 0.30000001192092896`. Hop test offset is `vy + 0.6000000238418579 − (posY − startY)`.
- Water jump: `vy += 0.03999999910593033`.
- Ladder:
  - clamp vx and vz to ±`fr(0.15)` = ±0.15000000596046448;
  - clamp vy to at least −0.15 (exact double);
  - set `vy = 0.2` after the move.
- Slime walk multiplier `0.4 + |vy|*0.2`.
- Landing-block probe `posY − 0.20000000298023224`.
- Movement-speed attribute: base 0.10000000149011612; sprinting = base × (1 + 0.30000001192092896). It is cast to float only where used: `fr(attr)`.
- Jump `vy = fr(0.42)` = 0.41999998688697815.

**Float32 (`Math.fround` after every operation):**
- `yaw` is stored as float32.
- Input: `forward` and `strafe` start as `fr(±1|0)`. Sneak: `fr(v * 0.3)`, multiplied in double then rounded. Then `fr(v * fr(0.98))`. The sprint check compares against `fr(0.8)`.
- Friction multiplier: `f4 = fr(slip * fr(0.91))`. slip is `fr(0.6)`, `fr(0.8)` or `fr(0.98)`; in the air `f4 = fr(0.91)`.
- Ground acceleration factor: `acc = fr(fr(0.16277136) / fr(fr(f4*f4)*f4))`, then `f5 = fr(fr(attr) * acc)`.
- Air factor (stored from the previous tick): `fr(0.02)`. Sprinting: `fr(fr(0.02) + fr(0.02)*0.3)`, where the inner add and multiply are in double.
- Input acceleration (`moveFlying`):
  - `d = fr(fr(s*s) + fr(f*f))`. If `d >= fr(1e-4)`:
  - `d = fr(Math.sqrt(d))`; if `d < 1` then `d = 1`.
  - `k = fr(friction/d)`; `s = fr(s*k)`; `f = fr(f*k)`.
  - `r = fr(fr(yaw * fr(Math.PI)) / 180)`; `S = mcSin(r)`; `C = mcCos(r)`.
  - `vx += fr(fr(s*C) - fr(f*S))`; `vz += fr(fr(f*C) + fr(s*S))`. The float result is added to the double motion.
- Sprint-jump boost: `a = fr(yaw * fr(0.017453292))`; `vx -= fr(mcSin(a) * fr(0.2))`; `vz += fr(mcCos(a) * fr(0.2))`.
- Player box: half-width `fr(0.3)` = 0.30000001192092896 and height `fr(1.8)` = 1.7999999523162842, both used as doubles. After each move, `pos = ((minX+maxX)/2, minY, (minZ+maxZ)/2)` in double.

**Sine table:**
- `SIN = new Float32Array(65536)`, filled with `SIN[i] = Math.sin(i * 2 * Math.PI / 65536)`. The Float32Array store rounds to float32.
- `mcSin(v) = SIN[Math.trunc(fr(v * fr(10430.378))) & 65535]`
- `mcCos(v) = SIN[Math.trunc(fr(fr(v * fr(10430.378)) + 16384)) & 65535]`
- Java truncates toward zero, and `& 65535` behaves the same on negative ints in JS (`(x|0) & 65535`). Java saturates out-of-range float-to-int casts; this only matters for |yaw| above about 2^31/10430 rad.

## 0b. Machine-readable test vectors

`vectors.json` holds 26 vectors, 735 ticks in total, at full double precision with tolerance 1e-6.
- `conventions` at the top describes the block layout format (inclusive cell ranges of `full`, `ice`, `slime`, `slabBottom`, `slabTop`, `water`, `ladder` + facing), the inputs, the setup state and the expected fields.
- Each vector gives a `setup` (state plus `blocks` plus a `derivation`), per-tick `inputs` and per-tick `expected` values {x,y,z,vx,vy,vz,onGround,sprinting}.
- `expected` velocity is the motion after gravity, drag and friction, i.e. at the start of the next tick, *before* the 0.005 threshold.
- The vectors are produced by `gen_vectors.py`, an independent Python simulator with full AABB collision in Y→X→Z order, stepping, the sneak guard, ladder, water and slime, following sections 1–9. Running it rewrites `vectors.json`.

---

## 1. Tick model and order of operations

**Timing and rendering**
- Physics runs at 20 ticks per second [MCPK:Ticks] [MCP client/Minecraft.java#L223] (`new Timer(20.0F)`).
- Rendering interpolates using `partialTicks`, the fractional tick, capped at 10 elapsed ticks per frame [MCP util/Timer.java#L99-L108].
- The camera position is interpolated between the previous and current tick, then raised by the eye height [MCP client/renderer/EntityRenderer.java#L634-L743]:
  ```
  camPos = prevPos + (pos - prevPos) * partialTicks + (0, eyeHeight, 0)
  ```
- `prevPos` is saved at the start of every tick [MCP entity/Entity.java#L420-L425].
- `eyeHeight` is read instantly each frame, so there is no smoothing when sneaking in 1.8. The Minecraft Wiki agrees ("14w06a: smooth transition no longer applied") [MCW:Sneaking].
- Mouse look is applied **per frame**, not per tick. `setAngles` shifts both `rotationYaw` and `prevRotationYaw`, so rotation has no interpolation lag [MCP entity/Entity.java#L389-L398].
- Movement reads the yaw as it stands when the tick runs (the "turn tick") [MCPK:Ticks].

**Per-tick order for the local player.** Sources: [MCP client/entity/EntityPlayerSP.java#L715-L909], [MCP entity/player/EntityPlayer.java#L597-L654], [MCP entity/EntityLivingBase.java#L1948-L2044], [MCP entity/EntityLivingBase.java#L1602-L1749], [MCP entity/Entity.java#L598-L936].

```
// Entity.onEntityUpdate
prevPos = pos; prevYaw = yaw; prevPitch = pitch
inWater = waterCheck(box)                 // section 7; also adds flow push

// EntityPlayerSP.onLivingUpdate
if sprintTicksLeft > 0: if --sprintTicksLeft == 0: sprinting = false   // 600-tick timeout
if sprintToggleTimer > 0: sprintToggleTimer--
prevJumpKey = input.jump; prevSneak = input.sneak; prevFwdOK = input.forward >= 0.8
input.forward = W - S; input.strafe = A - D          // each in {-1, 0, 1}; strafe +1 = left
input.jump = jumpKey; input.sneak = sneakKey
if input.sneak: input.forward *= 0.3; input.strafe *= 0.3
sprint start/stop logic (section 6)       // uses PREVIOUS tick's onGround and collidedH

// EntityLivingBase.onLivingUpdate
if jumpTicks > 0: jumpTicks--
for each axis a in (x, y, z): if |motion[a]| < 0.005: motion[a] = 0
moveForward = input.forward; moveStrafe = input.strafe; isJumping = input.jump
if isJumping:
    if inWater or inLava: motionY += 0.04
    else if onGround and jumpTicks == 0: jump(); jumpTicks = 10   // onGround from LAST tick
else:
    jumpTicks = 0                         // only releasing the key resets the cooldown
moveStrafe *= 0.98; moveForward *= 0.98

// moveEntityWithHeading, normal branch (not in water or lava)
slipMul = onGround ? slipperinessBelow() * 0.91 : 0.91    // start-of-tick position and onGround
accelFactor = onGround ? moveSpeedAttr * (0.16277136 / slipMul^3) : airFactor
addInputAcceleration(moveStrafe, moveForward, accelFactor)   // section 2
if onLadder: ladder clamps (section 8)
moveWithCollision(motionX, motionY, motionZ)  // section 4; may zero motion, set onGround
if collidedH and onLadder: motionY = 0.2
motionY = (motionY - 0.08) * 0.98         // gravity and drag AFTER the move
motionX *= slipMul; motionZ *= slipMul    // friction AFTER the move, start-of-tick slipperiness

// EntityPlayer.onLivingUpdate tail (AFTER moving)
airFactor = sprinting ? 0.026 : 0.02      // so air sprint takes effect one tick late
cameraYaw / cameraPitch bobbing smoothing (section 10)
```

**Answers to the specific questions**
- **Gravity and drag** are applied **after** the position update.
- **Friction** is also applied after the move. The multiplier was computed **before** the move, from the start-of-tick `onGround` and the block under the start-of-tick position [MCP entity/EntityLivingBase.java#L1610-L1635].
- **mcpk's three-step model** ("1. acceleration added, 2. moved, 3. drag") is the same thing [MCPK:Horizontal_Movement_Formulas].
- **The 0.005 threshold** runs at the start of the next tick, before acceleration is added [MCP entity/EntityLivingBase.java#L1974-L1987] [MCPK:Momentum_Threshold].

## 2. Horizontal movement

**Adding input acceleration** [MCP entity/Entity.java#L1224-L1245]. This is the same code mcpk quotes in [MCPK:45_Strafe].

```
// s = moveStrafe, f = moveForward, after the x0.98 (and x0.3 if sneaking)
d = s*s + f*f
if d >= 1e-4:
    d = max(sqrt(d), 1.0)
    k = accelFactor / d
    s *= k; f *= k
    yawRad = yaw * PI / 180
    sinY = mcSin(yawRad); cosY = mcCos(yawRad)
    motionX += s*cosY - f*sinY
    motionZ += f*cosY + s*sinY
```

**What the 0.98 and the normalisation do**
- **One key:** the input magnitude is 0.98, which is below 1, so it isn't normalised and acceleration is ×0.98.
- **Two keys:** the magnitude is 0.98·√2 = 1.386, which gets normalised to exactly 1.0. This is the 45° strafe effect, 1/0.98 times faster [MCPK:45_Strafe].
- **Sneak plus two keys:** the magnitude is 0.294·√2 = 0.416, which is below 1, so it isn't normalised. The factor becomes 0.3 × 0.98√2 [MCPK:Sneaking].

**Trig lookup table.** `mcSin`/`mcCos` use a 65,536-entry table [MCP util/MathHelper.java#L30-L41, #L548] [MCPK:Angles]:
```
SIN[i] = float(sin(i * 2PI / 65536))
mcSin(v) = SIN[int(float(v * 10430.378)) & 65535]
mcCos(v) = SIN[int(float(v * 10430.378) + 16384) & 65535]
```

**Ground and air formulas.** These are mcpk's closed forms [MCPK:Horizontal_Movement_Formulas]. M is the movement multiplier, S the slipperiness and E the effects multiplier (1 with no potions).
```
ground: V_t = V_{t-1} * S_{t-1} * 0.91 + 0.1 * M_t * E_t * (0.6 / S_t)^3
air:    V_t = V_{t-1} * S_{t-1} * 0.91 + 0.02 * M_t      // 0.026 base when sprinting (1.3 is inside M)
jump:   ground formula + 0.2 * (sin/cos of facing) when sprinting
M = {1.3 sprint, 1.0 walk, 0.3 sneak, 0 stop} x {0.98 default, 1.0 45-degree strafe, 0.98*sqrt(2) 45-degree sneak}
```
In code, `0.16277136 / (S*0.91)^3` equals `(0.6/S)^3` because 0.546³ = 0.16277 [MCP entity/EntityLivingBase.java#L1617].

| Constant | Value | Source |
|---|---|---|
| Base movement speed attribute | 0.10000000149 (0.1F) | [MCP entity/player/EntityPlayer.java#L193] |
| Sprint modifier | ×(1 + 0.30000001192), multiplies the total | [MCP entity/EntityLivingBase.java#L56-L57] |
| Sneak input scale | 0.3 on forward and strafe | [MCP util/MovementInputFromOptions.java#L42-L46] |
| Input multiplier | 0.98F | [MCP entity/EntityLivingBase.java#L2031-L2032] |
| Air factor | 0.02F; sprinting 0.02 + 0.02×0.3 = 0.026F, set after the move | [MCP entity/player/EntityPlayer.java#L164, #L627-L632] [MCPK:Sprinting] |
| Ground factor | the attribute read directly, so sprint takes effect the same tick | [MCP entity/player/EntityPlayer.java#L1814-L1817] |
| Air friction | 0.91F | [MCP entity/EntityLivingBase.java#L1610] |
| Slipperiness | default 0.6 (includes air), ice and packed ice 0.98, slime 0.8 | [MCP block/Block.java#L291] [MCP block/BlockIce.java#L23] [MCP block/BlockPackedIce.java#L12] [MCP block/BlockSlime.java#L17] [MCPK:Slipperiness] |
| Negligible-speed threshold | \|v\| < 0.005 → 0, per axis separately (1.9+ uses 0.003) | [MCPK:Momentum_Threshold] [MCPK:Horizontal_Movement_Formulas] |

**Carrying momentum from ground into air**
- **Jump tick:** `onGround` is still true at the start of the jump tick. It gets ground acceleration and the ground friction multiplier S×0.91 (0.546 on normal blocks).
- **First air tick:** carries V×0.546 forward, then switches to 0.91 and the 0.02/0.026 air factor.
- **Landing tick:** treated as air (air acceleration and 0.91).
- These match mcpk's "Jump Speed" terms, where V_{t−1}·S_{t−1} uses the ground S.
- **Running off a ledge:** on the tick after leaving an edge, the player still counts as on ground. The slipperiness then comes from the block below the *current* centre, which is air (0.6). This follows from the code at [MCP entity/EntityLivingBase.java#L1614] and [MCPK:Jumping].

## 3. Jumping

**The jump function** [MCP entity/EntityLivingBase.java#L1559-L1584], also quoted in [MCPK:Jumping]:
```
jump():
    motionY = 0.42F                       // 0.41999998688697815 as a double
    if sprinting:
        a = yaw * 0.017453292F
        motionX -= mcSin(a) * 0.2F
        motionZ += mcCos(a) * 0.2F        // along facing, whatever keys are pressed
```

**Rules**
- **Boost condition:** the boost only checks `isSprinting()`. Sprinting itself is cancelled earlier in the same tick if forward input is below 0.8, so releasing W or sneaking on the jump tick means no boost.
- **Who can jump:** the jump needs `onGround` from the previous tick [MCPK:Jumping].
- **Cooldown:** holding jump sets `jumpTicks = 10`, which counts down once per tick.
  - With the key held, jumps happen at most every 10 ticks (tick 1, then tick 11 or later).
  - The cooldown resets only when the key is **released**, not on landing.
  - A flat jump lasts 12 ticks, so holding jump on flat ground re-jumps on the first ground tick. A +1 jump lands on tick 9, so the next auto-jump waits until tick 11 [MCP entity/EntityLivingBase.java#L1950-L1953, #L2008-L2027] [MCPK:Jumping].
- **Each tick after the jump:** `vy = (vy − 0.08) × 0.98`, with the momentum threshold applied before use [MCPK:Vertical_Movement_Formulas].
- **Terminal velocity:** −3.92 m/t [MCPK:Vertical_Movement_Formulas].
- **Peak:** 1.2492 in 1.8 (1.252 in 1.9+). The vertical speed at the peak is about 0.00302, which the threshold zeroes, giving a one-tick hover [MCPK:Momentum_Threshold] [MCPK:Tiers].
- **Airtime by situation** [MCPK:Vertical_Movement_Formulas]:

| Situation | Ticks |
|---|---|
| Flat | 12 |
| 3-block ceiling | 11 |
| +0.5 | 10 |
| +1 | 9 |
| 2.5-block ceiling | 6 |
| 2-block ceiling | 3 |
| 1.8125-block ceiling | 2 |

I reproduced all of these.

## 4. Collision

**Player box**
- `setSize(0.6F, 1.8F)` [MCP entity/player/EntityPlayer.java#L580]. Half-width is the float 0.3 (0.300000012) and height is the float 1.8 (1.79999995) [MCP entity/Entity.java#L375-L383]. The position is the bottom centre [MCPK:Collisions].
- Eye height is 1.62, or 1.54 when sneaking (1.62 − 0.08) [MCP entity/player/EntityPlayer.java#L2326-L2341].
- **Sneaking in 1.8 does not shrink the box.** The 1.65 m sneak height arrived in 1.9 and 1.5 m in 1.14 [MCPK:Version_Differences] [MCW:Sneaking].

**Moving with collision** [MCP entity/Entity.java#L598-L936]:
```
moveWithCollision(dx, dy, dz):
    if inWeb: inWeb = false; dx *= 0.25; dy *= 0.05; dz *= 0.25; motion = 0
    sneak edge guard (section 5)
    reqX, reqY, reqZ = dx, dy, dz
    boxes = solid boxes intersecting box.expandTowards(dx, dy, dz)
        // block Y range starts one cell lower, so 1.5-tall fences are found
    oldBox = box
    dy = clip each box in Y;  box += (0, dy, 0)        // Y FIRST
    canStep = onGround or (dy != reqY and reqY < 0)    // onGround here = previous tick
    dx = clip in X;  box += (dx, 0, 0)                 // then X
    dz = clip in Z;  box += (0, 0, dz)                 // then Z (1.14+ changes this order)
    if canStep and (dx != reqX or dz != reqZ): stepping (below)
    pos = (box centre x, box.minY, box centre z)
    collidedH = (reqX != dx) or (reqZ != dz)
    collidedV = (reqY != dy)
    onGround  = collidedV and reqY < 0
    landBlock = block at (floor(x), floor(y - 0.2), floor(z))
        // if air, use the block below it when that is a fence, wall or fence gate
    if reqX != dx: motionX = 0
    if reqZ != dz: motionZ = 0
    if reqY != dy: landBlock.onLanded()        // default sets motionY = 0; slime inverts it
    if not (startOnGround and sneaking) and onGround: landBlock.onWalk()   // slime slowdown
    for each cell overlapped by box shrunk by 0.001: cell.onCollide()      // soul sand, web
```

Supporting code:
- Clipping [MCP util/AxisAlignedBB.java#L163-L190].
- Overlap tests are strict, so touching faces don't collide [MCP util/AxisAlignedBB.java#L233-L236].
- Block query range [MCP world/World.java#L1262-L1307].

**What "onGround" means.** The downward move requested this tick was clipped. A player standing still has `motionY = −0.0784` every tick, so the move collides every tick. If `motionY` were exactly 0, `onGround` would become false.

**Ceiling.**
- The upward move is clipped and `collidedV` becomes true. `onLanded` is called on the block 0.2 **below the feet**, which sets `vy = 0` [MCPK:Ceiling_Hover] [MCPK:Jumping].
- On the next tick `vy = −0.0784`.
- If the block below the feet is slime and the player isn't sneaking, `vy > 0` is not reset. This is the "ceiling hover" glitch.

**Walls.**
- Each clipped axis has its motion zeroed, so the next tick's velocity is acceleration only [MCPK:Horizontal_Movement_Formulas].
- `collidedH` cancels sprint on the next tick. Any horizontal collision counts.
- The Minecraft Wiki's ">8° angle" rule describes newer versions, not 1.8 [MCW:Sprinting].

**Stepping** (step height 0.6F [MCP entity/EntityLivingBase.java#L208]; algorithm at [MCP entity/Entity.java#L721-L813]):
```
noStep = (dx, dy, dz, box)
box = oldBox; up = 0.6; boxes2 = solid boxes intersecting oldBox.expandTowards(reqX, up, reqZ)

routeA: riseA = clip(up) against oldBox.expandTowards(reqX, 0, reqZ)
            // the ceiling over the whole horizontal sweep limits the rise
        then X with reqX, then Z with reqZ, from the raised oldBox -> (ax, az, boxA)
routeB: riseB = clip(up) against oldBox alone
        then X, then Z -> (bx, bz, boxB)

if ax^2 + az^2 > bx^2 + bz^2: take A, dy = -riseA
else:                         take B, dy = -riseB
dy = clip(dy) moving down; box += (0, dy, 0)      // 1.8.1+: lower only by the amount raised
if noStep.dx^2 + noStep.dz^2 >= dx^2 + dz^2: revert to noStep
```

Consequences:
- A successful step yields `collidedV`, `onGround` and `vy = 0`, with horizontal speed kept and no sprint cancel. That is "jump-cancel" on 0.42–0.6 steps [MCPK:Jump_Cancel].
- Stepping also runs while falling, which causes "blips" [MCPK:Blip] [MCPK:Stepping].

## 5. Sneaking

**Speed.** Factor 0.3 on input, so ground acceleration is 0.03 × 0.98 = 0.0294. Diagonal sneaking gives 0.0294 × √2 ≈ 0.0416 [MCPK:Sneaking] [MCPK:45_Strafe].

**Edge guard** [MCP entity/Entity.java#L626-L694], identical to [MCPK:Sneaking]. It only runs when `onGround` is true at the start of the tick and the player is sneaking.
```
step = 0.05
while dx != 0 and noBoxes(box.offset(dx, -1.0, 0)):
    dx = (|dx| < step) ? 0 : dx - sign(dx) * step
while dz != 0 and noBoxes(box.offset(0, -1.0, dz)):
    dz = (|dz| < step) ? 0 : dz - sign(dz) * step
while dx != 0 and dz != 0 and noBoxes(box.offset(dx, -1.0, dz)):
    shrink dx and dz by the same rule
```
(`reqX` and `reqZ` take these reduced values, so collision doesn't count the guard as a wall.)
- The probe goes **1.0 down**, so a drop of 1 block or more is blocked. The 0.6 limit is 1.11+ [MCPK:Sneaking] [MCW:Sneaking].
- **Jumping:** sneak does not block jumping. On the jump tick `onGround` is still true, so the guard still limits that tick's horizontal move. From the next tick the player is airborne and free.
- **Other effects:** sneaking on ground skips the slime walking slowdown and doesn't advance `distanceWalked`, so view bobbing doesn't progress [MCP entity/Entity.java#L856].
- **Speed at the edge:** speed is kept while pressed against an edge, which is the "burst" timing [MCPK:Timings].

## 6. Sprinting

**Starting and stopping** [MCP client/entity/EntityPlayerSP.java#L782-L821], matching [MCPK:Sprinting]. The 7-tick double-tap window is confirmed.
```
OK = foodLevel > 6 (ignore), not using an item, not blind
if onGround and !prevSneak and !prevFwdOK and forward >= 0.8 and !sprinting and OK:
    if sprintToggleTimer <= 0 and !sprintKey: sprintToggleTimer = 7      // first tap
    else: sprinting = true                                              // second tap within 7 ticks
if !sprinting and forward >= 0.8 and OK and sprintKey: sprinting = true // works in the air too
if sprinting and (forward < 0.8 or collidedH(prev tick) or !OK): sprinting = false
```

What this means in practice:
- **Sneaking ends sprint** only because forward input becomes 0.3, which is below 0.8.
- **Sprint key held:** sprint turns back on the tick after a collision clears.
- **Sprint while airborne:** delayed one tick, because the air factor is updated after the move [MCPK:Sprinting].
- **Timeout:** 600 ticks, which the sprint key immediately restarts [MCP client/entity/EntityPlayerSP.java#L516-L520].

**Field of view (FOV)**
- Target multiplier: `fovMul = (moveSpeedAttr / walkSpeed + 1) / 2`, which is (0.13/0.1 + 1)/2 = **1.15** while sprinting [MCP client/entity/AbstractClientPlayer.java#L109-L124]. walkSpeed is 0.1F [MCP entity/player/PlayerCapabilities.java#L24].
- Smoothing, once per tick: `fovHand += (target − fovHand) × 0.5`, clamped to [0.1, 1.5] [MCP client/renderer/EntityRenderer.java#L522-L544].
- Per frame: `fov = fovSetting × lerp(prev, cur, pt)`, used as the vertical FOV (default 70) with near plane 0.05 [MCP client/renderer/EntityRenderer.java#L551-L566, #L766].
- Underwater the FOV is ×60/70.

## 7. Water

**Detection** [MCP entity/Entity.java#L1111-L1130] [MCP world/World.java#L2077-L2131]:
- Test box: `box.expand(0, −0.4, 0).contract(0.001)`, which spans y+0.401 to y+1.399 and x/z ±0.299. mcpk writes it as `contract(0.001, 0.401, 0.001)` [MCPK:Water_and_Lava].
- The level test compares the integer upper bound `l` with the water surface, so it is always true. In practice "in water" means that box overlaps any water cell.
- Flow push: the normalised sum of flow vectors × 0.014 is added to motion [MCPK:BlockLiquid].

**Water movement** [MCP entity/EntityLivingBase.java#L1700-L1734]:
```
// isJumping in water already did motionY += 0.04 earlier in onLivingUpdate
startY = posY
addInputAcceleration(s, f, 0.02)          // 0.02 whether sprinting or not; no slipperiness
moveWithCollision(motion)
motionX *= 0.8; motionY *= 0.8; motionZ *= 0.8
motionY -= 0.02                           // drag BEFORE gravity, the opposite of air
if collidedH and boxIsFreeOfSolidsAndLiquid(box.offset(motionX, motionY + 0.6 - (posY - startY), motionZ)):
    motionY = 0.3                         // hop out of water at an edge
```
The free-space check is misnamed `isOffsetPositionInLiquid` in the source [MCP entity/Entity.java#L581-L593]. Lava is the same with 0.5 instead of 0.8. In water, `onGround` doesn't affect movement [MCPK:Water_and_Lava].

## 8. Ladders and vines

[MCP entity/EntityLivingBase.java#L1134-L1141, #L1637-L1662] [MCPK:Ladders_and_Vines]
- **On a ladder:** the block at (floor x, floor minY, floor z), the feet cell, is a ladder or vine.
- **Before the move:** clamp `motionX` and `motionZ` to ±0.15, clamp `motionY` to at least −0.15, and if sneaking with `motionY < 0` set it to 0.
- **After the move:** if there was any horizontal collision (with anything), set `motionY = 0.2`.
  - Gravity then makes the net climb **0.2 → 0.12 → ×0.98 = 0.1176 per tick** (2.352 m/s). Minecraft Wiki gives 2.35 [MCW:Ladder].
  - Descent is −0.15 per tick (3.0 m/s). Minecraft Wiki gives 3.0.
  - In 1.8 there is no climbing by pressing jump; that is 1.14+.
- **Ladder collision box**, 0.125 thick in 1.8 (0.1875 from 1.9) [MCP block/BlockLadder.java] [MCPK:BlockLadder]:

| Facing | Box |
|---|---|
| North | z 0.875–1 |
| South | z 0–0.125 |
| West | x 0.875–1 |
| East | x 0–0.125 |

- **Vines** have no collision [MCPK:BlockVine].

## 9. Special blocks

Coordinates are within the block cell.

| Block | Collision box | Source |
|---|---|---|
| Slab | bottom y 0–0.5; top y 0.5–1; double: full block | [MCP block/BlockSlab.java#L45] [MCPK:Blocks] |
| Stairs | half slab (bottom stairs y 0–0.5, upside-down y 0.5–1) plus a step half in the other Y half on the facing side: E x 0.5–1, W x 0–0.5, S z 0.5–1, N z 0–0.5. Outer corner shrinks the step to a 0.5×0.5 quarter; inner corner adds a quarter (neighbour rules in code) | [MCP block/BlockStairs.java#L80-L90, #L292-L524, #L533-L546] [MCPK:Blocks] |
| Fence | post x,z 0.375–0.625, **height 1.5**. N/S arm box (x 0.375–0.625; z from 0 if N, to 1 if S). E/W arm box (z 0.375–0.625; x from 0 if W, to 1 if E), also used for a lone post. Connects to same-material fences, any fence gate, or opaque full cubes except pumpkin/melon; never barrier. Rendered height is 1.0, shown by the final `setBlockBounds(…,1.0F,…)` | [MCP block/BlockFence.java#L50-L165] [MCPK:Blocks] |
| Glass pane / iron bars | 0.125 thick (0.4375–0.5625). X arm: full 0–1 if both W and E connect or nothing connects; else only the W half (0–0.5) or E half (0.5–1). Z arm likewise. A lone pane is a cross. Connects to full blocks, glass, stained glass, any pane or bars | [MCP block/BlockPane.java#L75-L180] [MCPK:Blocks] |
| Trapdoor | closed bottom y 0–0.1875; closed top y 0.8125–1; open: N z 0.8125–1, S z 0–0.1875, W x 0.8125–1, E x 0–0.1875 (full height) | [MCP block/BlockTrapDoor.java#L84-L125] |
| Carpet | y 0–0.0625 | [MCP block/BlockCarpet.java#L67-L72] [MCPK:Blocks] |
| Ice / packed ice | full block, slipperiness 0.98 | [MCPK:Slipperiness] |
| Slime | full block, slipperiness 0.8. Landing: if sneaking `vy = 0`, else if `vy < 0` then `vy = −vy`. Walking (on ground, not sneaking, \|vy\| < 0.1): horizontal motion ×(0.4 + \|vy\|×0.2), before friction. No fall damage unless sneaking | [MCP block/BlockSlime.java#L28-L69] [MCPK:Slime_Block] |
| Soul sand | height 0.875. Horizontal motion ×0.4 per overlapped soul-sand cell (box shrunk by 0.001), applied at the end of the move, even in the air | [MCPK:Soulsand] [MCPK:BlockSoulSand] |
| Cobweb | no collision. Touching it (box shrunk by 0.001) means the next move is scaled ×0.25 horizontally and ×0.05 vertically, and motion is zeroed | [MCP entity/Entity.java#L612-L621] [MCPK:Cobweb] |

**Which block counts as "below the feet"**
- **For slipperiness:** (floor x, **floor(box.minY) − 1**, floor z), i.e. 1 block under the feet position [MCP entity/EntityLivingBase.java#L1614] [MCPK:Slipperiness]. A slab or carpet on ice is therefore slippery, and soul sand takes the slipperiness of the block under it.
- **For landing and walking effects:** (floor x, floor(y − 0.2), floor z).

## 10. Camera feel

**Mouse** [MCP client/renderer/EntityRenderer.java#L1094-L1123] [MCP entity/Entity.java#L389-L398] [MCPK:Mouse_Movement]:
```
k = sens * 0.6 + 0.2
degPerCount = k^3 * 8 * 0.15              // = 1.2 * (0.6s + 0.2)^3
yaw += dx * degPerCount
pitch = clamp(pitch - dy * degPerCount, -90, 90)
```
Yaw is unbounded.

**View bobbing** [MCP client/renderer/EntityRenderer.java#L615-L629] [MCP entity/player/EntityPlayer.java#L635-L654] [MCP entity/Entity.java#L872]:
```
// per tick
distWalked += horizontal distance moved * 0.6     // skipped while sneaking on ground
bob   += ((onGround ? min(|motionXZ after friction|, 0.1) : 0) - bob) * 0.4
tilt  += ((onGround ? 0 : atan(-motionY * 0.2) * 15) - tilt) * 0.8

// per frame, applied before the camera rotation
p = -(distWalked + (distWalked - prevDistWalked) * pt)
b = lerp(prevBob, bob, pt); t = lerp(prevTilt, tilt, pt)
translate(sin(p*PI) * b * 0.5, -|cos(p*PI) * b|, 0)
rotateZ(sin(p*PI) * b * 3)              // degrees
rotateX(|cos(p*PI - 0.2) * b| * 5)
rotateX(t)
```

## 10b. Creative flight

Read from the decompiled client: [MCP client/entity/EntityPlayerSP.java#L823-L908], [MCP entity/player/EntityPlayer.java#L597-L625], [MCP entity/player/EntityPlayer.java#L1788-L1809], [MCP client/entity/AbstractClientPlayer.java#L109-L119].

- **Toggle:** a new jump press starts a 7-tick timer. Another new press while the timer runs toggles flight. The timer also counts down in the tick of the press, so the second press has to come at most 6 ticks later.
- **Vertical:** jump adds `fr(fr(0.05) * 3)` to vy and sneak subtracts it, before the 0.005 threshold. After the move `vy = vyBeforeMove * 0.6`, which replaces gravity and drag. Top speed is 0.375 per tick (7.5 m/s).
- **Horizontal:** the normal air branch with air factor `fr(0.05)`, or `fr(0.05 * 2)` when sprinting, and 0.91 friction. Top speed is 10.89 m/s, or 21.78 m/s sprinting. Sneak still scales the input by 0.3.
- **Collision** is the same as on foot. Water does not slow a flying player, ladders do.
- **End:** flight stops at the end of any tick that ends on the ground.
- **Camera:** the FOV multiplier is `fr(1.1)` times the sprint one. `distanceWalked` does not grow, so there is no walking bob.

## 11. Test vectors

All come from my simulator (float32-faithful) unless stated otherwise, and were cross-checked against the cited figures. The full-precision, machine-readable versions are in `vectors.json` (section 0b).

1. **Standing jump, y after ticks 1–12:** 0.42, 0.7532, 1.0013, 1.1661, 1.2492, 1.2492, 1.1708, 1.0156, 0.7850, 0.4807, 0.1041, then landing at 0 on tick 12. Exactly mcpk Tiers rows 2–12 [MCPK:Tiers].
2. **Jump dy per tick:** 0.42, 0.3332, 0.248136, 0.164773, 0.083078, **0** (0.00302 cut by the threshold), −0.0784, −0.155232, −0.230527, −0.304317, −0.37663, then a clipped −0.10408 on landing.
3. **Top speeds:**
   - Walk 0.215859 b/t = **4.317 m/s**.
   - Sprint 0.280617 b/t = **5.612 m/s** (0.1274/0.454).
   - Sneak 0.064758 b/t = 1.295 m/s.
   - Diagonal sneak 1.832 m/s.
   - Walk with 45° strafe 0.220264.
   - Sprint with 45° strafe 0.286344. This is mcpk's "~0.286" [MCPK:Sprinting].
   - Minecraft Wiki gives 4.317, 5.612, 1.3 and 1.8 [MCW:Transportation] [MCW:Sneaking].
4. **Sprint from rest, dz per tick:** 0.1274, 0.19696, 0.23494, 0.255677, 0.267, 0.273182, 0.276557, 0.2784, reaching 99% of top speed by tick 8.
5. **Stopping from full sprint (release W), dz:** 0.153217, 0.083656, 0.045676, 0.024939, 0.013617, 0.007435, then 0 (threshold). Total slide 0.32854.
6. **One sprint-jump from full ground sprint** (v0 = 0.280617, W only, yaw 0). Z after ticks 1–12:

   | Tick | z |
   |---|---|
   | 1 | 0.480617 |
   | 2 | 0.768514 |
   | 3 | 1.055980 |
   | 4 | 1.343054 |
   | 5 | 1.629771 |
   | 6 | 1.916164 |
   | 7 | 2.202262 |
   | 8 | 2.488090 |
   | 9 | 2.773675 |
   | 10 | 3.059036 |
   | 11 | 3.344195 |
   | 12 | 3.629170 (landed) |

   - Tick 1 = 0.280617×0.546 + 0.3274. Tick 2 uses 0.546; ticks 3 onward use 0.91 and +0.02548.
   - Landing is tested at the z after tick 11, because Y resolves before X/Z.
   - Travel over ticks 0–11 is **3.624813 m**, which matches mcpk's delayed-jump closed form at 3.624812. That clears gaps below **4.2248 b**, so a flat 4b jump works from ground sprint.
7. **Holding sprint and jump on flat ground:** a 12-tick period, 4.27606 m per cycle, average **7.1268 m/s**. Minecraft Wiki gives 7.127 [MCW:Transportation].
   - Steady-cycle dz: jump tick 0.612183, then 0.359732, 0.352836, …, 0.312949.
8. **Unlimited flat runway** (sprint-jump every landing):
   - **No strafe:** jump travel 4.27606 m (4.876 b gap).
   - **45° strafe in the air** (W only on the jump tick): **4.32259 m** (4.9226 b gap).
   - mcpk's Tier 0 maximum is 4.3227043 m, which also includes an optimal "half angle" (a yaw-rounding quirk worth roughly ×1.00003) [MCPK:Longest_Jumps].
   - The mcpk pages give "1bm 4.375b needs 45° strafe" [MCPK:45_Strafe] and "1bm 4b with a 7-tick timing after a tap" [MCPK:Timings]. I did not simulate those (1bm = only one block of run-up).
9. **Sprint-jump from standstill** (sprint key and W on the jump tick), dz: 0.3274, 0.20424, 0.211339, … Travel over ticks 1–11 is 2.6234 m, so it clears gaps below 3.2234 b.
10. **Ceiling jumps, airtime and y:**
    - 3-block ceiling: 11 ticks, peak clipped at 1.2.
    - 2.5-block ceiling: 6 ticks (0.42, 0.7, 0.6216, …).
    - 2-block ceiling: 3 ticks (0.2, 0.1216, land).
    - 1.8125-block ceiling: 2 ticks.
    - +1 block: 9 ticks; +0.5 block: 10 ticks.
    - All match [MCPK:Vertical_Movement_Formulas].
11. **Ladder:** climb 0.1176 b/t (2.352 m/s) and descend 0.15 b/t (3.0 m/s).
    - *Derived:* from standing at the base pressing into the ladder, height after tick k = 0.1176·(k − 1), so 5 blocks takes 44 ticks.
12. **Water:**
    - Holding jump, dy per tick: 0.04, 0.052, 0.0616, 0.06928, … settling at **0.1 b/t up**.
    - Idle: 0, −0.02, −0.036, … settling at −0.1 b/t.
    - Horizontal: 0.0196, 0.03528, … settling at **0.098 b/t (1.96 m/s)**. Minecraft Wiki gives 1.97 m/s underwater.
13. **Ice** (*derived*): flat walking top speed 0.207862 b/t and sprinting 0.27022 b/t. Both are lower than on normal ground; the speed on ice comes from sprint-jumping.
14. **Mouse:** sensitivity 0.5 (shown as 100%) gives **0.15°/count**; 1.0 gives 0.6144°; 0 gives 0.0096° [MCPK:Mouse_Movement].
15. **FOV while sprinting:** target 1.15 (70 becomes 80.5°). Smoothed per tick: 1.075, 1.1125, 1.13125, 1.140625, …
16. **Slime** (*derived from code, not confirmed in game*):
    - Walking alternates ground and air ticks (on landing `vy` = +0.0784, which after gravity and drag is −0.0016 and gets zeroed by the threshold). Average about 1.36 m/s walking and 1.77 m/s sprinting.
    - After a standing jump on slime with no input, bounce peaks are 1.2492, 0.9617, 0.5684, …

---

## Items not verified from a fetched page

- **Mojang source.** Everything tagged [MCP] comes from a third-party decompilation (MavenMCP-1.8.9 @6bc307e). I can't prove it is unmodified vanilla, although every mcpk excerpt matches it. These parts have no wiki confirmation: the stepping two-route algorithm, the stairs/fence/pane/trapdoor boxes, the order of operations, FOV, view bobbing, camera interpolation, water drag/gravity/hop, and the `onGround` definition.
- **mcpk Water page.** It is marked WIP and says "TODO: X/Z motion". All water horizontal numbers are code-derived. Its "0.998 × 0.598 × 0.998" box description reads as dimensions listed in the wrong order. I used the code instead (0.598 × 0.998 tall × 0.598).
- **Minecraft Wiki pages not fetched:** Hitbox, Entity, Swimming, Ice, Slime Block, Soul Sand, Cobweb, Player. The ones I did fetch (Transportation, Sprinting, Sneaking, Ladder) came through a summarizing tool, and they describe current versions. Their ">8° collision" sprint rule and "ladder friction like ice" claim don't match the 1.8.9 code.
- **Derived by simulation only:** slime alternation and bounce peaks, ladder time to climb N blocks, ice top speeds, the stopping slide, and the 45°-strafe unlimited-runway figure. The last one matches mcpk to 1e-4.
- **Not simulated:** "1bm 4b" and "1bm 4.375b" are only quoted with their stated conditions.
- **Mouse counts.** LWJGL raw mouse counts don't map 1:1 to a browser's `movementX` pixels. The 0.15°/count figure applies to raw deltas; mapping it to browser input is up to the implementation.
- **Not modelled:** the sneak "shift glitch", 1.8.0 vs 1.8.1 stepping differences, potions, Depth Strider, and the `pushOutOfBlocks` nudge (motion set to ±0.1 when inside blocks).
- **vectors.json scope.** The vectors don't exercise double-tap sprint, flowing water, soul sand, cobweb, lava, stairs, fences, panes, trapdoors or carpet. Flowing water, soul sand, cobweb and lava aren't implemented in the vector simulator at all; the remaining blocks aren't in its block set.
