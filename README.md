# Eden ChromaMath

**From The Omegai Group.** Version 2.2.0, 2026-12-26.

Every digit from 0 to 9 gets a color. Type a rule like `3^n`, and patterns in whole numbers show up before you have read a single one.

![The last digits of 3^n in solid columns](docs/sequence.png)

## Use it

Download one file, [`dist/chromamath-racked.html`](dist/chromamath-racked.html), and open it in Chrome. No installation, no account, no internet. Nothing you type or load leaves your computer.

The name is part of the idea: "ChromaMath" has ten letters, one for each digit. The C has the color of 0, the last h the color of 9, in whatever palette you pick.

## What is in it

| Part | What you get |
|---|---|
| Sequence | Any whole-number rule or list as colored bubbles. Drag the line length until the colors stand in columns. |
| Snap to resonance | A strip with one bar for every line length. Yellow spikes are the lengths that make stripes. Click one and the grid snaps there. |
| Satellite zoom | From numbered bubbles out to the whole picture, and on until it is a speck: a million cells, 4 billion cells where the rule allows it, or a pyramid of 2 billion rows (2 x 10^18 cells) seen whole. Drawn by WebGPU, by WebGL2 if there is none, by the processor if there is neither. |
| Ulam spiral | Any rule or list wound round the middle, up to 401 x 401 cells. Buttons for the primes and for Euler's 40 primes in a row (n^2 + n + 41). |
| 2D wave grid | Every cell becomes the sum of its four neighbors, mod m. For 2, 3, 5 and 7 the picture turns into four exact copies of itself after m steps, added together. Draw your own start with the mouse or the keyboard. |
| Tables, sum pyramid, orbit ring | Times and plus tables, Pascal's triangle by remainder, and the path of one number round a ring. |
| Six palettes | One where all ten digits are equally bright, so a pattern comes from the math and not from one loud color. Two are made for red-green and blue-yellow color blindness, checked with a simulation. The sixth is **My colors**. |
| My colors | Turn the whole wheel (you pick the color of 0, the other nine follow in order), or pick a color for each digit. The page tells you which digits look almost the same, also for people with red-green or blue-yellow color blindness, and works that out again for every change. One button makes your ten colors color-blind safe: it keeps the hues and changes how light they are. Your colors go into the share code. |
| Sound | Each digit is a note, a low note marks each new line. Off until you press it. |
| Formula bar and share code | Rules (`3^n`, `x^2 + 1`, `x + p`, `isprime(n)`), lists, long numbers. The whole setup, with your drawing, goes into one code you can send. |
| Load a file | A list from a .txt, .csv or .json file. A number is taken as it stands or not at all: 3.14 never becomes 3 and 14. If something is left out, the page says so. |

| Fractal pyramid, mod 5 | Euler's 40 primes | Wave grid, mod 7 |
|---|---|---|
| ![Pascal's triangle mod 5](docs/satellite.png) | ![Ulam spiral from 41](docs/spiral.png) | ![Neighbor sums mod 7 at step 20](docs/wave.png) |

## How it works

- **Nothing is stored that can be worked out.** A million cells of 3^n are kept as the four digits that repeat. The graphics chip reads every cell straight from that recipe, without unpacking it.
- **"Proved" means proved.** The page shows it only when the exact same situation came up twice, so the digits have to go round forever. Rules with a minus sign get an extra exact argument first: from which step on the sign can never change again. Everything else says "Measured, not proved".
- **Pyramid cells at any depth** are worked out from row and place alone (Lucas and Granville, joined with the Chinese remainder theorem), so row 2 billion costs no more memory than row 2.
- **The wave grid jumps instead of walking.** For a prime p, p steps equal four shifted copies added up (then p x p steps, and so on), so any step up to 9,999 takes at most 27 moves. The slow way and the shortcut check each other.
- **The spiral has no table.** Where a number stands and which number stands there both come from a short formula, checked against a walk over 641,601 cells.
- **No false waves.** Far out, each pixel is the average of the cells under it, not one cell picked out of many.
- **The whole pyramid of 2 billion rows at once.** One pixel then covers 29 trillion cells. The pyramid is made of blocks that repeat, so a small table says what is inside every block, however big. Nearly all of those cells are 0, so the other digits get more light, like a long exposure, and the page says how much.

None of this mathematics is new. The Ulam spiral, the prime copies of the neighbor-sum grid and the theorems above are all known; the page puts them where you can see and touch them.

## The rack

The page is built as 20 modules with a health check each. Press **Rack** to see them, check them, and turn the optional ones off.

| Rack part | Where |
|---|---|
| Light RACK v1.0 | inside the page: the flat list of modules |
| Ultra-Light RACK v0.1.0, browser runtime | inside the page: the same modules grouped in four racks inside one rack |
| EDEN Help module v0.1.0 | inside the page: Help and the self-scan |
| Ultra-Light `.ulrack.zip` | `rack/eden-chromamath.ulrack.zip`: the page with its whole source, packed by the lab's compiler and restored byte for byte (`rack/ULTRA-PROOF.json`) |

The rack parts are never edited. `build.py` stops if one of them has changed by a single byte.
In this public copy, one comment line in each of two of them names the account AiProphet13 where the lab copy has another name. No line of code differs.

## Build and test

You need Python 3 and Node. Nothing else is installed or downloaded.

```
python -B build.py             build the page (stops if a rack part changed, or if the page points anywhere outside)
python -B build.py check       is the page current?
node --test test/*.test.js     the math, the proofs, the share codes, the palettes, the file loader
```

In real Chrome on Windows, without a window or sound (`FILE` = the full file:/// address of `dist/chromamath-racked.html`):

```
node test/chrome-file.js FILE test/page-1.browser.js,test/page-2.browser.js     26 page checks, a reload, then what was remembered
node test/chrome-file.js FILE test/page-5.browser.js,test/page-6.browser.js     62 checks of My colors, a reload, then what was remembered
node test/chrome-file.js FILE test/page-7.browser.js                            63 checks: zooming all the way out, and every view whole from phone to big screen
node test/chrome-file.js FILE test/page-3.browser.js                            41 checks: spiral, wave grid, file loader
node test/chrome-file.js FILE test/page-4.browser.js                            48 checks with real mouse, touch and key events, from 360 to 1,400 pixels wide
node test/chrome-file.js FILE test/slices.browser.js                            the painter for computers without a graphics chip
node test/chrome-file.js FILE test/notes.browser.js "" 1366 950 --autoplay-policy=no-user-gesture-required     every bubble sounds at top speed
```

`test/painters.browser.js` compares the three painters pixel by pixel (paste it into the page's console, then `await comparePainters()`). `rack/rack_up.py` packs the rack; it needs the lab's own compiler, which is not in this folder.

## What was checked on 2026-12-26

- 49 of 49 math tests and 240 of 240 page checks, all on one Windows PC in Chrome.
- WebGPU and WebGL2 against the processor on 72 views each, down to row 2 billion and out to a speck: never more than 1 of 255 apart.
- The block tables of the pyramid against counting 5.9 million cells one by one: no difference. The far picture against true averages: 0.3 % of the light apart on average.
- AI reviewers looked for bugs in five rounds. One ran about 26,000 random rules: no false "Proved". Together they found more than 60 different defects, from page freezes to a file loader that cut 1,234 into 1 and 234. All of those are fixed. The last fixes were tested, but not reviewed again.

## Limits

- A rule without a proved repeat stops at 1,048,576 cells.
- `n^n`, and `2^(n^2)` or a factorial minus something, stop when the numbers pass about 6,000 digits. Add `% 10` and most of them go on.
- A share code holds a list of up to about 4,000 characters and a drawing of up to 255 dots. Beyond that the page says so and makes no code.
- A link made from a file on your computer opens only on your computer. Send the file and the code instead.
- From 24 x 24 cells per pixel on (earlier for the larger pyramids), the pyramid is averaged in blocks, right to about an eighth of a pixel. Mod 6 and mod 10 are then a very close estimate, because their two primes are averaged apart. 4 billion cells of a sequence are averaged from 12 whole lines per pixel. The page says so when it does the last two.
- On a big, sharp screen a slow graphics chip draws the pyramid and the tables half as sharp while they move, and sharp again a moment after they stop.
- A very long thin strip (4 billion cells at a short line length) stops at 2 pixels wide, so it does not fit whole.
- The color-blind check is a simulation of the full forms (no red, green or blue cones). Seeing no color at all is not covered. Ten nearly identical colors lose some of their strength when they are made safe.
- The file loader reads plain lists, simple tables and JSON. It names the column it took and says what it left out, so look at that line before you trust a list.
- In the sequence, the tables and the pyramid, reading a single cell needs a mouse or a finger.
- Not tried: Firefox, Safari, a real phone, a screen reader. Nobody has listened to the sound.
- No human has reviewed the code.

## Who made it

The Omegai Group (AiProphet13): the idea, the rack parts and the direction. The code was written with Claude. The spiral, the wave grid and the file loader were proposed by Gemini, which also wrote a first version of each; they were rewritten here after testing. The first version of the page is in `original/`; unlike this one, it loads its styling from the internet.

## License

MIT, see `LICENSE`.
