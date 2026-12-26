# kryo.dev

My portfolio: a terminal-style project list, and a Minecraft-style world where each project is an arcade machine.

**https://kryo.dev**

![The plaza in kryo's world at sunset](public/images/world-sunset.webp)

## World controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| `Space` | Jump |
| `Space` twice | Fly |
| `Left Shift` | Sprint |
| `Left Ctrl` | Sneak |
| `E` | Inspect a machine |
| `X` | Zoom |
| `R` | Restart parkour |
| `Esc` | Pause |

On a phone or tablet the world has touch controls:

| Touch | Action |
| --- | --- |
| Left stick | Move, push it far forward to sprint |
| Drag the screen | Look around |
| Up button | Jump, twice to fly |
| Diamond button | Sneak, or go down while flying |
| Tap a machine | Inspect it |

## Run it

You need [Bun](https://bun.sh).

```bash
bun install
bun run dev
```

`bun run build` writes the static site to `dist/`, and `bun run preview` serves it.
