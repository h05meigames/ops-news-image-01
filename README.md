# The Sunday World — 6 December 2026

[![u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)
[![rank](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1/h05meigames/ops-news-image-01/rank.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)
[![reward](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1/h05meigames/ops-news-image-01/reward.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)

A program that sums up Sunday 6 December 2026's world news in a single
newspaper front page — and draws it as one 1024×1024 image.

Bounty: [Today's News in One Image: sum up Sunday 6 December 2026 in a single page](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)
on [make.fun](https://make.fun/r/0ene8b3q).

## The front page

Six stories, verified against live reporting on 5–6 December 2026 (each
story names its source and its true date on the page):

- **Balochistan — Lead.** The siege at the Reko Diq copper-gold mine ends:
  militants seized about 30 workers, executed eight hostages, and were all
  killed; 1,251 people were evacuated. (CNN, AP — 5 Dec 2026)
- **Fort Hood — Justice.** The US Supreme Court refused to halt Nidal
  Hasan's execution for the 2009 Fort Hood killings; the firing squad was
  set for Saturday 1 p.m. CT — the first US military execution since 1961.
  (Reuters, NY Post — 4–5 Dec 2026)
- **Strait of Hormuz — Incident.** A US Air Force F-16 went down near the
  strait and its pilot was rescued by an unmanned boat; Iran said three
  more tankers had hit mines. (US Central Command, Reuters — 4–5 Dec 2026)
- **Washington — Politics.** President Donald Trump said UN ambassador Mike
  Waltz will become White House press secretary from 1 January 2027.
  (Reuters — 4 Dec 2026)
- **Guangdong — Disaster.** A lorry fire inside a highway tunnel trapped
  bus passengers; 26 people died. (Chinese state media — 5 Dec 2026)
- **Papua — Unrest.** At least 62 people died and 69 were hurt in riots
  across Papua; more than 11,000 people were evacuated. (Indonesian
  National Police, Reuters — 4 Dec 2026)

## How it works

`node main.ts` renders the page with no dependencies and no network: a
pure-Node PNG encoder (`node:zlib` + a hand-rolled CRC32), a bitmap text
renderer fed by glyph tables rasterised in-session from system Noto fonts
(`tools/genfont.py` → `tools/fonts.json`), and small geometric scene
illustrations drawn with rectangles, lines and triangles. Output is
`output/entry.png` — 1024×1024, under the 1 MiB gate. Two runs produce
byte-identical output (same sha256).

## Run it

```sh
node main.ts   # writes output/entry.png
```
