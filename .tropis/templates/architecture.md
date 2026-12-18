<!-- The architecture page: how this project is built, for someone joining it and for
     every session about to make a structural change. Setup drafts it from
     .tropis/templates/architecture.md; delete this comment once the prose is filled.

     Two kinds of content, kept apart:
     - The prose is hand-written and says what lasts: the layers, the main flows, who the
       product calls the platform as, the path from a commit to a running site, and
       pointers into the decision record. Update it in the change that alters one of
       those. Every path in backticks must exist and every decision id it names must be
       in the decision record, or the framework checks fail.
     - What exists is written from the code, between generated markers, by
       pipeline/architecture.mjs: run `npm --prefix .tropis run architecture` and commit
       this page. Never edit between the markers; the checks fail when a region differs
       from a fresh render.

     Diagrams: start every flowchart with the init line below, so labels are SVG text
     (HTML labels were seen cut off on GitHub), give every node a class named for its
     layer, and colour the classes only with the palette in this template, which reads
     in GitHub's light and dark modes: light fills, dark text, darker strokes.

     This page stays in the repository. Never move it into docs/user/, which is
     published: the checks fail on a page there carrying generated regions. -->

# Architecture

<One paragraph: what the product is and the shape of the whole, in words a newcomer
can hold.>

## Layers

<Each layer in a sentence: what it owns, and what it may call. Name each layer's folder
in backticks.>

```mermaid
%%{init: {"htmlLabels": false, "flowchart": {"htmlLabels": false}}}%%
flowchart TB
  classDef ui fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
  classDef logic fill:#dcfce7,stroke:#15803d,color:#0f172a
  classDef data fill:#fef3c7,stroke:#b45309,color:#0f172a
  classDef platform fill:#e2e8f0,stroke:#475569,color:#0f172a
  screens["Screens"]:::ui --> services["Services"]:::logic
  services --> store[("Storage")]:::data
  services --> host["Platform"]:::platform
```

<!-- The palette, one entry per layer, the same class name and colours in every diagram:
       fill:#dbeafe,stroke:#1d4ed8,color:#0f172a   blue
       fill:#dcfce7,stroke:#15803d,color:#0f172a   green
       fill:#fef3c7,stroke:#b45309,color:#0f172a   amber
       fill:#fce7f3,stroke:#be185d,color:#0f172a   pink
       fill:#ede9fe,stroke:#6d28d9,color:#0f172a   violet
       fill:#e2e8f0,stroke:#475569,color:#0f172a   slate -->

## Main flows

<The two or three journeys that matter most, each as a short numbered list of the
modules it passes through, with a diagram where the order is not obvious.>

## Who it calls the platform as

<The identity the product acts as when it calls its host or outside services: an app,
a user, a service account; and what that identity may do.>

## From a commit to a running site

<The path a change takes: the pipeline's stages, where each environment is deployed and
by whom, and what promotes a release. Name the pipeline scripts in backticks.>

## Decisions

<Pointers into the decision record: the id and one line for each decision that shaped
this page, such as "D-3: storage is per tenant". No reasoning here; it lives in the
record.>

## What exists

Written from the code by `pipeline/architecture.mjs`. Do not edit below this line by
hand: run `npm --prefix .tropis run architecture` and commit the page.

### Modules

<!-- generated: modules begin -->
<!-- generated: modules end -->

### Permissions

<!-- generated: permissions begin -->
<!-- generated: permissions end -->

### Storage

<!-- generated: storage begin -->
<!-- generated: storage end -->

### Interfaces

<!-- generated: interfaces begin -->
<!-- generated: interfaces end -->

### Outside APIs called

<!-- generated: outside-apis begin -->
<!-- generated: outside-apis end -->

### Libraries

<!-- generated: libraries begin -->
<!-- generated: libraries end -->

### Source units

<!-- generated: source-units begin -->
<!-- generated: source-units end -->

### Workflows

<!-- generated: workflows begin -->
<!-- generated: workflows end -->
