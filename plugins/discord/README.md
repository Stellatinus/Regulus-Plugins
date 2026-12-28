# Discord

Push notification channel plugin implementing `notify.channel@1` for [Regulus](https://github.com/Stellatinus/Regulus).

## What it does

- Delivers alerts, automation notifications, and relayed notifications to a Discord channel via webhook.
- Enforces HTTPS-only webhook URLs (`SEC-7`), rejects credentials or query parameters in the URL, and disables HTTP redirects.
- Treats the webhook URL as a sealed secret and sanitizes all delivery errors so URLs and tokens never appear in logs or responses (`SEC-6`, `SEC-12`).
- Supports `minimal` mode (sends only a generic notice without details, `SEC-13`), severity embed colors (`info`, `warning`, `critical`), and UTF-8 boundary truncation (`ENG-6`).

## Verification

- Tested with `go test ./...` against an in-process `httptest.NewTLSServer` (`ENG-1`: not yet run against a real Discord webhook).
