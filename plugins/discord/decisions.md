# Decisions for discord

- **Principles:** `ECO-2`, `ECO-4`, `ECO-8`, `SEC-6`, `SEC-7`, `SEC-11`, `SEC-12`, `SEC-13`, `ENG-1`, `ENG-6`.
- **Separate plugin per channel (`ECO-2`, `ECO-8`, Regulus#718):** Discord delivery lives in its own `notify.channel@1` plugin rather than in `internal/notify` or a monolithic multi-provider plugin, keeping secrets and process failure isolated.
- **HTTPS only (`SEC-7`):** Discord webhooks are always HTTPS; plain HTTP, URL credentials, query parameters, fragments, and HTTP redirects are refused.
- **Webhook URL as secret (`SEC-6`, `SEC-12`):** because Discord webhook URLs embed the authorization token in the path, `webhook_url` is declared `secret: true` and delivery errors are sanitized so the URL never appears in logs or responses.
- **Commented `notify_channel` in `plugin.yaml`:** kept commented until `tools/regulus-version` is updated to a Regulus release that includes Regulus#718.
