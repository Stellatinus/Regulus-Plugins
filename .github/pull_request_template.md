## Summary

Closes #

## Principles applied

<!-- Cite Regulus principles by ID (e.g. UX-1, UX-2, ECO-2, SEC-8) -->

## Plugin UI checklist (for changes to `ui/*.js` or `node_tab`)

See [`docs/plugin-ui.md`](docs/plugin-ui.md):

- [ ] **Nothing is repeated:** the section title does not repeat `node_tab.title`.
- [ ] **Only what is needed every time:** one-off explanations are behind an `[i]` (hover, keyboard focus, and tap) or in docs.
- [ ] **Counts are pills:** plain numbers in `.pill` next to the section title, not sentences.
- [ ] **Missing data is one short neutral line:** no invented values, no empty metric boxes, no internal excuses.
- [ ] **No internal references in user-facing text:** no `#123` or `Regulus#...` in `TEXTS`.
- [ ] **Facts about one thing live on that thing:** per-item facts are on the item's card.
- [ ] **English and Italian, text nodes only:** `TEXTS.en` and `TEXTS.it` have identical keys; hub data is never markup; empty states say what would fill them.
- [ ] **Actions say what they do:** disabled with a reason when they cannot run; destructive actions keep node operation guards.
- [ ] **Companion automation (if any):** mentioned once quietly, plugin works without it.

## Checks run

- [ ] `make test`
- [ ] `make check`
- [ ] `make lint`
