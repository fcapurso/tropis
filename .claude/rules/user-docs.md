---
paths: ["docs/user/**"]
---
# User documentation rules
<!-- layer: framework -->

These fire when someone writes or changes text the product's users read: the pages of
`docs/user/`, and any other text for them whose path the project added to this rule's
area, such as email templates or a video's narration.

- **Write to the person using the product, never to its makers.** That reader cannot
  open the repository, so how the product is built, planned or decided only stands in
  their way. Leave out source files, modules, backlog items, plans and the reasons behind
  the code, unless the reader handles that thing themselves. Say "you", and call each
  thing what the product's own screens call it.
- **One task per page, and a short one.** Readers arrive in the middle of doing
  something. Title the page with what they want to do, open with what they will have
  at the end, then number the steps, one action in each, and say what they see when it
  worked. A second task gets its own page; a guide for a role gives each task a section, or
  links to its page. What people look up rather than follow, such as settings or limits,
  goes in the reference.
- **Change a page in every language in the same change.** Each folder of `docs/user/` named
  for a language code, such as `nl/`, holds every page again. Add, rename or remove a page
  in all of them: the project's checks fail while one lacks it. Carry what you change in a
  page directly in `docs/user/` into each translation.
  `node .tropis/scripts/user-docs.mjs check` names each translation older than its page,
  with the command that shows what changed. Where that needs no translating, as after a
  spelling fix, and only after comparing the two, say so in the translation's front matter:
  `translationChecked: "2026-12-23, spelling only"`.
- **Sound like the platform the product lives in.** Readers move between its help and
  yours, and a second name for the same thing reads as a second thing. Inside a
  host platform, use its own terms, its way of naming buttons and menus and its level of
  formality, read from its current help and not from memory. Elsewhere, write in plain
  everyday words.
- **The project's own style goes in `.claude/rule-additions/user-docs.md`, and wins where
  it differs from this.** When the developer agrees or corrects how such text should read,
  write it there in the same change, as an instruction with an example, and run
  `npm --prefix .tropis run rules`. Left in a plan or the conversation, it never reaches
  the next agent. Where that text lives outside this rule's area, add its path to
  `user-docs` in `.claude/rule-areas.json` first.
- **Reread what you wrote before this arrived.** An area's rule is delivered with the
  first touch of a file in it, so a new page may already be written by then.

## Being found by search

For the published pages of `docs/user/`. The build adds the links to the newest version and
between languages, and the sitemap: write none of them.

- **Give each page a title no other page could carry.** In search results it stands alone:
  "Export a report as PDF", not "Exporting". Where newcomers use another word than the
  product does, work it once into the opening sentence, and never list synonyms. Make each
  heading say what its section holds. A section's first page may keep its plain name, such
  as "Troubleshooting": the site adds the product's name to every title.
- **Write each page its own `description` in its front matter.** Search results may show it
  under the title. In a sentence or two, say what the reader can do here and what could
  rule them out, such as "Needs an administrator account".
- **Name the file in a few plain words joined by hyphens, then leave it alone.**
  `export-report.md`, not `page2.md`. The path is the page's address, so moving or renaming
  it breaks bookmarks and search results; a reworded title is no reason to. If you must,
  rename it in every language, update the links to it, and have the host redirect the old
  address for good. Where the host cannot, keep the name.
- **Make link text name what it opens.** It should make sense read alone: "set up single
  sign-on", not "read more".
- **Write alt text that says what the picture tells the reader here.** "Export menu with PDF
  selected", not "screenshot". Explain a drawing in the text beside it and keep its alt text
  short; an inline SVG takes a `<title>` that its `aria-labelledby` names. Write a picture
  that is only decoration as `<img src="./…" alt="">`: without the `./` the build fails.
- **Translate everything the reader sees**, title, description, link text, alt text and the
  words inside drawings included, in the words people search with in that language. File
  names stay the same.
- **Review page by page what no check can judge.** `node .tropis/scripts/user-docs.mjs check`
  finds a missing title, not a vague one. Ask whether the title and description fit only
  this page, each link opens what it promises, the alt text matches the picture as it is
  now, and each translation reads naturally.
<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:7e4b0306ebbdbcf3f03f510642e523132f9a2cfbf6790ff98c3b5a6c33892e3b -->
