# Changelog

## 0.2.0-alpha.2

- **S.M.A.R.T. health and metrics** via `inventory.disk_health`: shows S.M.A.R.T. health verdict and metrics on each disk card and in the section pill.
- **Virtual disk marker** and section renamed to **Disks** / **Dischi**, with section counts shown as pills.
- **Identity explanation tooltip**: moved behind an `[i]` button on each card.
- **Manifest i18n**: bilingual EN/IT manifest and permission descriptions.

## 0.2.0-alpha.1

The tab is rebuilt to look as the maintainer's design v3.2 draws the Disks part
of the node window (issue #25). Nothing else changes: the same data, the same
two read-only operations, the same permission.

- **Section heads** as the design's `ws-section-head`: a small upper-case title,
  a line under it and the count of disks on the right; the moves are a part of
  their own with the same head.
- **Cards** as `.disk-card`: radius 16, the design's padding and shadow, the
  device in bold mono with the interface as a cyan pill, model and serial under
  it, and a **status pill with its dot** (pulsing while the disk is present,
  and not when the user asks for reduced motion).
- **Four boxes** as `.disk-metrics-grid`: size, identity type, first seen, last
  seen; the identity key sits in the footer row where the design has its
  buttons. Two boxes per row below 960 px, one card per row.
- The moves are a table in a card, scrolling sideways on a narrow frame.
- Colours come only from the dashboard's theme variables, so the light theme
  works; the interface pill uses `--chart-disk` and the shadow `--shadow-card`
  when the dashboard passes them, and falls back to the design's values.
- Still **not drawn**, as before: the design's used-space bar, temperature,
  wear, hours, reallocated sectors, health and test buttons (no data, Regulus#149;
  no node commands). The note says so.
- New text: "Identity type" / "Tipo di identità" (the Italian is a draft).

## 0.1.0-alpha.1

First alpha. Adds a **Disks** tab (**Dischi** in Italian) to the node window,
with what the **Physical disks** panel of the core shows: for each disk its
device, model, serial, size, identity key and kind (WWN, EUI-64, NGUID, or model
and serial), and its state (present, not reported now, not identifiable with the
reason, or in conflict with another server that reports the same disk); and the
moves of disks to and from the server.

- Each disk is a **card** as the maintainer's design v3.2 draws it (device and
  how it is attached, model, serial, state, size, first and last seen, identity),
  with a note that says why the **S.M.A.R.T.** values of the design (health,
  temperature, wear, hours, reallocated sectors) and its test buttons are not
  there: the hub has no such data (Regulus#149) and no command can be sent to a
  node. Nothing is shown rather than an invented value.
- UI only: no program. The core still collects the identities and stores the
  history; the tab reads it through the dashboard, read-only.
- Needs the permission `disks.read`, granted to whoever holds `inventory.read`.
  Needs no other plugin.
- English and Italian. The Italian of the texts that the core's panel did not
  have (no permission, waiting for the dashboard) is a draft.
- **Not tried on a real hub yet.** An alpha: offered only to hubs that follow
  `alpha`.
