package discord

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	maxTitleBytes       = 256
	maxDescriptionBytes = 4096
	maxUsernameLen      = 80
)

// Settings holds the non-secret configuration of a Discord webhook channel.
type Settings struct {
	Username string `json:"username,omitempty"`
	Minimal  bool   `json:"minimal"`
}

// Secrets holds the decrypted secrets passed only at delivery time (SEC-6).
// WebhookURL contains the Discord webhook token in its path, so it is treated
// as a secret and never logged or returned in errors.
type Secrets struct {
	WebhookURL string `json:"webhook_url"`
}

// Request is one notification delivery request.
type Request struct {
	Subject  string
	Body     string
	Level    string // "info", "warning", "critical"
	Language string
	Settings Settings
	Secrets  Secrets
}

type embed struct {
	Title       string `json:"title,omitempty"`
	Description string `json:"description"`
	Color       int    `json:"color,omitempty"`
}

type payload struct {
	Username string  `json:"username,omitempty"`
	Embeds   []embed `json:"embeds"`
}

// Validate checks settings and secrets before sending.
func Validate(s Settings, sec Secrets) error {
	if err := ValidateWebhookURL(sec.WebhookURL); err != nil {
		return err
	}
	if len(s.Username) > maxUsernameLen || strings.ContainsAny(s.Username, "\r\n\x00") {
		return errors.New("invalid discord username")
	}
	return nil
}

// ValidateWebhookURL enforces HTTPS (SEC-7) and rejects credentials, query
// parameters, and fragments.
func ValidateWebhookURL(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || strings.ContainsAny(raw, " \r\n\x00") {
		return errors.New("invalid discord webhook URL")
	}
	if u.Scheme != "https" {
		return errors.New("discord webhook URL must use https")
	}
	if u.User != nil {
		return errors.New("discord webhook URL must not contain credentials")
	}
	if u.RawQuery != "" || u.Fragment != "" {
		return errors.New("discord webhook URL must not contain query or fragment")
	}
	return nil
}

// BuildPayload constructs the Discord webhook JSON body, applying minimal mode
// (SEC-13), severity color mapping, and UTF-8 boundary truncation (ENG-6).
func BuildPayload(req Request) payload {
	p := payload{
		Username: strings.TrimSpace(req.Settings.Username),
	}
	e := embed{
		Color: colorFor(req.Level),
	}
	if req.Settings.Minimal {
		e.Title = "Regulus"
		if req.Language == "it" {
			e.Description = "Qualcosa richiede la tua attenzione."
		} else {
			e.Description = "Something needs your attention."
		}
		p.Embeds = []embed{e}
		return p
	}
	e.Title = truncateUTF8(req.Subject, maxTitleBytes)
	e.Description = truncateUTF8(req.Body, maxDescriptionBytes)
	p.Embeds = []embed{e}
	return p
}

func colorFor(level string) int {
	switch level {
	case "critical":
		return 0xef4444
	case "warning":
		return 0xf59e0b
	default:
		return 0x3b82f6
	}
}

func truncateUTF8(s string, maxBytes int) string {
	if len(s) <= maxBytes {
		return s
	}
	for maxBytes > 0 && !utf8.RuneStart(s[maxBytes]) {
		maxBytes--
	}
	return s[:maxBytes]
}

// Deliver sends req to the configured Discord webhook with redirects disabled
// and sanitized errors (SEC-6, SEC-12).
func Deliver(ctx context.Context, client *http.Client, req Request) error {
	if err := Validate(req.Settings, req.Secrets); err != nil {
		return err
	}
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	c := *client
	c.CheckRedirect = func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	}

	body, err := json.Marshal(BuildPayload(req))
	if err != nil {
		return errors.New("discord encode failed")
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, req.Secrets.WebhookURL, bytes.NewReader(body))
	if err != nil {
		return errors.New("discord request failed")
	}
	httpReq.Header.Set("Content-Type", "application/json")
	resp, err := c.Do(httpReq)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) {
			return errors.New("discord webhook timed out")
		}
		return errors.New("discord delivery failed")
	}
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	_ = resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("discord webhook returned status %d", resp.StatusCode)
	}
	return nil
}
