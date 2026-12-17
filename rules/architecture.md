# Architecture page rules
<!-- layer: framework -->

These fire when someone changes the architecture page, `docs/architecture.md`, its
generator, `pipeline/architecture.mjs`, or any file the generator reads: the project
adds those to this rule's area when it fills the generator, and the framework checks
fail while the area leaves one out.

- **What exists is written from the code; run the generator and commit the page.** The
  page's lists of modules, permissions, storage, interfaces, outside APIs called,
  libraries, source units and workflows sit between `<!-- generated: <name> begin -->`
  and `<!-- generated: <name> end -->` markers. After changing anything they are written
  from, run `npm --prefix .tropis run architecture` and commit the page in the same
  change. The framework checks fail on a region that differs from a fresh render, naming
  it.
- **Never edit between the markers.** A hand edit there is overwritten by the next run,
  and fails the checks until then. To change what a region shows, change the code, or
  the renderer in `pipeline/architecture.mjs`; to add a kind of thing, add a region to
  the page and a renderer together. Keep `read()` the only part that reads files and
  `render()` pure, sorted and free of dates, so the same code gives the same bytes.
- **Update the prose in the change that makes it wrong.** The hand-written sections say
  what lasts: a layer and what it may call, a main flow, who the product calls the
  platform as, the path from a commit to a running site, and the decisions behind them.
  A change that adds, removes or moves a layer, a main flow, the identity it calls the
  platform as or the path from a commit to a running site updates that section, and its
  diagram. Name a file or folder in backticks only if it exists, and a decision only by
  an id the decision record holds: the checks fail on either. A name that is not a path
  in the repository, such as a branch or a property, goes without backticks.
- **Colour every diagram node by its layer, from the one palette.** Start each flowchart
  with `%%{init: {"htmlLabels": false, "flowchart": {"htmlLabels": false}}}%%`, so
  labels are SVG text: HTML labels were seen cut off on GitHub, and Mermaid 11.17.2 drew
  HTML labels with only the key under `flowchart`. Do not configure a flowchart with front
  matter or colour a node with `style`: the checks refuse both, and a `style` line naming
  several nodes, which Mermaid draws as one new node. Give every
  node a class named for its layer, and define each class with one entry of the palette
  the template lists, the same class with the same colours in every diagram: light
  fills, dark text and darker strokes read in GitHub's light and dark modes alike.
- **The page stays in the repository.** Never copy it, or any part of it, into
  `docs/user/`: the user documentation is published, and how the product is built is
  for those with access to the repository. The checks fail on a page under `docs/user/`
  carrying generated regions.
