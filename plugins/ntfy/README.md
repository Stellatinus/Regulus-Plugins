# ntfy

Push notification channel plugin implementing `notify.channel@1` for [Regulus](https://github.com/Stellatinus/Regulus) (Stellatinus/Regulus-Plugins#77, Regulus#718, Regulus#1232).

## What it does

- Delivers alerts, automation notifications, and relayed notifications to an ntfy server.
- Enforces HTTPS-only by default (plain HTTP requires explicit `allow_http: true`, `SEC-7`), rejects credentials or query parameters in the server URL, and disables HTTP redirects.
- Sends the topic in the JSON request body (never in the URL) and passes the optional access token via `Authorization: Bearer` without logging or returning secrets (`SEC-6`, `SEC-12`).
- Supports `minimal` mode (sends only a generic notice without details, `SEC-13`) and truncates title/body on UTF-8 boundaries (`ENG-6`).

## Verification

- Tested with `go test ./...` against an in-process `httptest.Server` (`ENG-1`: not yet run against a real ntfy server or a real phone).
