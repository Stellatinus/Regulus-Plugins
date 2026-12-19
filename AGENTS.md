# Notes for AI coding agents

## Principles come first

[`docs/principles.md` in Regulus](https://github.com/Stellatinus/Regulus/blob/main/docs/principles.md) is binding on this repository too: it is the single source of truth for the whole Regulus ecosystem (Regulus, Regulus-Apps, Regulus-Automations, Regulus-Plugins). Read it before anything else.

- Nothing here (a plugin, a workflow, a script, a decision) may contradict it. Cite the principles you apply by id (for example `ECO-3`) in the decision and the pull request.
- If a task cannot be done without contradicting a principle, stop and ask the maintainer; do not work around it or add a local exception.
- It is changed only in Regulus, and only with the maintainer's explicit approval (Stellatinus/Regulus#980). Never propose an edit of it from this repository.

## This repository

This repository holds **only plugins** and what builds and releases them. The store (the client that reads an index and installs plugins), the plugin API, the SDK, the runtime and the manifest format are in [Stellatinus/Regulus](https://github.com/Stellatinus/Regulus); do not add them here.

Read before starting, in Regulus: `AGENTS.md`, `CONTRIBUTING.md`, `docs/plugins/README.md`, `docs/plugins/manifest.md`, `docs/plugins/runtime.md` and **`docs/plugins/store.md`** (the design this repository follows). Then this repository's `README.md`.

- One pull request per issue, `Closes #N`, English only, Conventional Commits. Issues about the store client belong in Regulus; issues about a plugin or about this repository's CI belong here.
- A manifest may only use keys the Regulus parser accepts today (it refuses unknown keys). Keys that are only proposed (`kind`, `audience`, `needs`, versioned `provides`) stay as comments until Regulus accepts them.
- Never delete or move a release or a tag. Do not say a part is verified unless it ran; the workflows have not run on GitHub yet and nothing here has run on a real hub (README.md, "What is verified").
- Before pushing, run `make test`, `make check` and `make lint` (actionlint and shellcheck on the PATH). A workflow that parses is not a workflow that works.
- Every action in a workflow is pinned to a commit (`scripts/pin-actions.sh --check`). Jobs that must not be skipped by name are not matrices (see the header of `ci.yml`). `tools/pluginctl/manifest.go` copies the manifest rules of Regulus: change it only when Regulus changes them. CI also runs `regulus plugin check` of the release named in `tools/regulus-version` (`scripts/regulus-plugin-check.sh`), which is the real rule; once that file names a release, the copy is removed (`docs/decisions.md`, "The manifest is checked by Regulus").
- If you learn something that matters and it is not written down, add it to the right file in the same pull request (design decisions go to `docs/decisions.md` in Regulus).
- **A new plugin directory, a draft too, needs three things in the same pull request:** a row in `plugins/README.md` (`scripts/check-plugin-list.sh` fails CI without it), its own `README.md` and `decisions.md` (`pluginctl check` fails without them), and an issue label named after the plugin's id. The label cannot be a file: create it on GitHub and say so in the pull request; if you cannot, list the missing labels in the pull request. Put the label on every issue that is about the plugin.
- **Write decisions down where they apply.** Every decision about one plugin goes in that plugin's `plugins/<id>/decisions.md`; every decision that concerns several plugins or this repository goes in `docs/decisions.md` (what was decided, why, what follows, and what is still open). Read them before changing a plugin or the CI: they are the quickest way to know why it is the way it is.
- **A plugin may be only a UI** (`components.ui`, no program). Keep its module dependency-free, with tests in `plugins/<id>/test/*.test.js` run by `scripts/test-ui.sh` (`make test`), and follow [`docs/plugin-ui.md`](docs/plugin-ui.md) for tab conventions.
