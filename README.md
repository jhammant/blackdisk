# Black Disk

An interactive explainer for one of the strangest small objects found in the distant universe: a dark lump of about **1.13 million solar masses**, about 10 billion light-years away. It was found by the dent it leaves in the gravitationally lensed arcs of the radio source B1938+666.

**Live:** https://blackdisk.hammantlabs.com

## What's on the page

1. **Lens playground.** A real-time ray tracer for a lens galaxy plus a dark clump. Drag the clump onto an arc and watch it dent. Switch between a point mass, the measured "compact core + flat disk" shape and a soft cold-dark-matter-like lump. Compare a single dish, Keck and an Earth-sized radio array. Show only the change the clump makes, which is the residual gravitational imaging looks for.
2. **A telescope the size of the Earth.** Diffraction-limit maths (1.22 λ / D) for a dish the width of a whole array.
3. **How far, how long ago.** Why "10 billion light-years" and "light left when the universe was 6.5 billion years old" are both right.
4. **Mass ladder.** A log scale from the Sun to the Milky Way, with the earlier dark-clump detections.
5. **The shape problem.** A schematic profile of the measured structure against what cold dark matter predicts.
6. **The suspects.** Black hole, globular cluster, ultra-compact dwarf, cold dark matter, warm dark matter, self-interacting dark matter, each with the verdict the sources give.
7. **Reading the headlines.** Claims from news coverage checked against the discovery abstract, the full follow-up paper and the Max Planck release.

## Accuracy

Every figure on the page comes from one of the primary sources below, or is labelled as a rough figure, a schematic or "as reported in coverage". The page and table references in the claims list point to the [full follow-up paper and its supplement](https://arxiv.org/pdf/2601.02466). A claim can be stronger than the evidence even when the numbers match.

The playground is roughly to scale. The arc width, clump Einstein radius, 139-parsec disk and telescope resolutions use published values and a Planck-like cosmology. The lens galaxy is a singular isothermal sphere with mild shear, and the source is a simple two-lobed blob.

## Sources

- Powell et al., *Nature Astronomy* (2025), [doi:10.1038/s41550-025-02651-2](https://doi.org/10.1038/s41550-025-02651-2), [arXiv:2510.07382](https://arxiv.org/abs/2510.07382)
- Vegetti et al., *Nature Astronomy* (2026), [doi:10.1038/s41550-025-02746-w](https://doi.org/10.1038/s41550-025-02746-w), [arXiv:2601.02466](https://arxiv.org/abs/2601.02466)
- [Max Planck Society press release](https://www.mpg.de/25518363/mysterious-dark-object-in-space), 14 Jan 2026

## Run it locally

No build step. ES modules need a local server:

```bash
cd public && python3 -m http.server 8000
# open http://localhost:8000
```

Tests for the maths, claims and sharing (Node 22+):

```bash
npm test
```

The share picture, `public/og.png`, is drawn by the page's own ray tracer and styles. To make it again after changing either (Node 22+ and Chrome or Chromium; set `CHROME` to the program's path if it isn't found):

```bash
npm run og
```

## Files

```text
public/index.html   page and copy
public/style.css    styles
public/lens.js      ray tracing, clump profiles, diffraction limit (pure functions)
public/ember.js     colour scale for the simulated images
public/app.js       interactive pieces
public/og.png       share picture, made by tools/og.mjs
tools/              the share picture's layout and the script that renders it
test/               node:test checks for the maths, the claims, the share tags and the picture
```

## Licence

MIT. Not affiliated with the researchers or the Max Planck Society. All images are simulations made in your browser.
