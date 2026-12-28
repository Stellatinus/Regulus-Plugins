# Decisions for ntfy

- **Principles:** `ECO-2`, `ECO-4`, `ECO-8`, `SEC-6`, `SEC-7`, `SEC-11`, `SEC-12`, `SEC-13`, `ENG-1`, `ENG-6`.
- **Moved out of Regulus core (`ECO-8`, Regulus#1047, Regulus#1232):** ntfy delivery lives in this plugin rather than `internal/notify`, while the hub keeps sealed secrets and retries (`notify.channel@1`, Regulus#718).
- **HTTPS by default (`SEC-7`):** plain HTTP is refused unless `allow_http` is explicitly `true`. Credentials and query parameters in the server URL are always refused, and HTTP redirects are disabled.
- **No secret leakage (`SEC-6`, `SEC-12`):** topic is sent in the JSON body (never the URL), access token is sent in the `Authorization` header, and delivery errors are sanitized so server URLs, topics, and tokens never appear in logs or responses.
- **Commented `notify_channel` in `plugin.yaml`:** kept commented until `tools/regulus-version` is updated to a Regulus release that includes Regulus#718.
