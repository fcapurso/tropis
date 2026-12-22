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
