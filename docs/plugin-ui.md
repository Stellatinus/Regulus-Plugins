# Plugin tab conventions

Every plugin that adds a tab to the dashboard (`components.ui.node_tab`) lives inside the same window as the core tabs and the other plugins. A person moves between them, so every tab follows the same rules.

Principles applied: `UX-1` (English and Italian, text nodes only), `UX-2` (never fake), `UX-3` (explain to administrators without cluttering), `UX-5` (follow the design), `UX-6` (accessible by keyboard, mouse, and touch), `UX-7` (confirm in proportion).

## The nine rules

1. **Nothing is repeated.**
   The core already draws the tab's name in the tab bar; the plugin does not repeat that name as a section title. A section title says what the section holds, not what the tab is.
   *Disks example:* the tab is **Disks** (`Dischi`); the sections are **Physical disks** (`Dischi fisici`) and **Moves of disks** (`Spostamenti di dischi`).

2. **Say it only when it is needed every time.**
   Ask of every line: does a person need to read this on **every** visit? If not, it goes behind an **[i]** (reachable on hover, keyboard focus, and tap) next to the word it explains, or into the documentation. Test for a new sentence: if the page works without it, it belongs in an `[i]`.
   *Disks example:* the explanation *"The identity follows the drive, not the device name: it stays the same when the disk is moved to another server."* belongs behind an `[i]` next to **Identity** on each card, not at the top of the section (#38).

3. **Counts are pills.**
   Show a section's count as a plain number inside a `.pill` next to the section title, not as a sentence (*"1 disk reported"*). A plain number needs no translation and is read cleanly by screen readers.
   *Disks example:* `Physical disks [2]` instead of `2 disks reported` (#37).

4. **Missing data is one short neutral line.**
   Where data is not yet available, show one short neutral line where the data will go. Never invent a value, never draw empty metric boxes, and never add a long explanation of why the hub does not have it yet.
   *Disks example:* when S.M.A.R.T. data is absent, each card shows one neutral line (*"S.M.A.R.T.: not collected yet"*) instead of four empty boxes (#40).

5. **No internal references in text a person reads.**
   Never put issue numbers (`#149`, `Regulus#149`) or internal status (*"Regulus does not have this yet"*) in user-facing text. Those belong in code comments and `decisions.md`.
   *Disks example:* the S.M.A.R.T. note previously quoted `Regulus#149` and explained what the core lacked; that text is replaced by a neutral status (#40).

6. **Facts about one thing live on that thing.**
   Per-item facts (such as a disk's health, temperature, or wear) belong on that item's card, not in a banner below all cards. A summary across all items is at most one line in the section head.
   *Disks example:* S.M.A.R.T. status and metrics live inside each disk's `.disk-card` (#40).

7. **Every text in English and Italian, as text nodes, never markup.**
   All user-facing strings live in `TEXTS.en` and `TEXTS.it` with identical keys (tested in `plugins/<id>/test/*.test.js`). Data from the hub is always inserted as text nodes, never HTML markup. Every empty state says what would fill it (for example, *"No disk has moved to or from this server."*).
   *Disks example:* `disks.test.js` verifies that `TEXTS.en` and `TEXTS.it` have identical keys and that HTML-like strings from the hub are escaped.

8. **Actions say what they do.**
   A button that changes something states clearly what it does, is disabled with a reason when it cannot run, and never performs a destructive change without the guards of the underlying node operation (`UX-7`).
   *Disks example:* Disks is read-only and has no action buttons yet; future S.M.A.R.T. tests (#29) will follow this rule.

9. **A plugin with a companion automation says so once.**
   If a plugin has an automation that pairs with it, show one quiet line leading to the Store, and make sure the plugin works without that automation.
   *Disks example:* scheduled S.M.A.R.T. tests (#41) will link quietly to the automation without requiring it.

## Mechanical checks

`pluginctl check` inspects UI modules (`components.ui.module`) for:
- User-facing `TEXTS` strings containing internal issue references (`#123` or `Regulus#...`) — refused as an error.
- A `TEXTS` `title` string that repeats `components.ui.node_tab.title` (`en` or `it`) — reported as a warning until existing drafts are updated.

## Existing plugins

| Plugin | Status against these conventions | Open issues |
|---|---|---|
| [`disks`](../plugins/disks/README.md) | Section head still has the `intro` sentence and text count; S.M.A.R.T. note is still below the cards | #37, #38, #40 |
| [`speedtest`](../plugins/speedtest/README.md) | Repeats the tab title (`Speed Test` / `Test velocità`) as its section title; shows an `intro` sentence on every visit; missing `sec-title` / count pill conventions | To be filed |
| [`hello-world`](../plugins/hello-world/README.md) | No UI component | — |
