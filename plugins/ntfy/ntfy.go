package ntfy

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
	maxTitleBytes   = 250
	maxMessageBytes = 4000
	minTopicLen     = 16
	maxTopicLen     = 64
)

// Settings holds the non-secret configuration of an ntfy channel.
type Settings struct {
	Server    string `json:"server"`
	Minimal   bool   `json:"minimal"`
	AllowHTTP bool   `json:"allow_http"`
}

// Secrets holds the decrypted secrets passed only at delivery time (SEC-6).
type Secrets struct {
	Topic string `json:"topic"`
	Token string `json:"token"`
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

type payload struct {
	Topic    string `json:"topic"`
	Title    string `json:"title,omitempty"`
	Message  string `json:"message"`
	Priority int    `json:"priority,omitempty"`
}

// Validate checks settings and secrets before sending.
func Validate(s Settings, sec Secrets) error {
	if err := ValidateServer(s.Server, s.AllowHTTP); err != nil {
		return err
	}
	if len(sec.Topic) < minTopicLen || len(sec.Topic) > maxTopicLen || strings.ContainsAny(sec.Topic, "/ \r\n\x00") {
		return errors.New("invalid ntfy topic")
	}
	if strings.ContainsAny(sec.Token, " \r\n\x00") {
		return errors.New("invalid ntfy access token")
	}
	return nil
}

// ValidateServer enforces HTTPS unless allowHTTP is explicitly true (SEC-7),
// and rejects credentials, query parameters, and fragments.
func ValidateServer(raw string, allowHTTP bool) error {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || strings.ContainsAny(raw, " \r\n\x00") {
		return errors.New("invalid ntfy server URL")
	}
	switch u.Scheme {
	case "https":
	case "http":
		if !allowHTTP {
			return errors.New("plain HTTP requires explicit allow_http acceptance")
		}
	default:
		return errors.New("ntfy server URL must use https")
	}
	if u.User != nil {
		return errors.New("ntfy server URL must not contain credentials")
	}
	if u.RawQuery != "" || u.Fragment != "" {
		return errors.New("ntfy server URL must not contain query or fragment")
	}
	return nil
}

// BuildPayload constructs the ntfy JSON body, applying minimal mode (SEC-13),
// priority mapping, and UTF-8 boundary truncation (ENG-6).
func BuildPayload(req Request) payload {
	p := payload{
		Topic:    req.Secrets.Topic,
		Priority: priorityFor(req.Level),
	}
	if req.Settings.Minimal {
		if req.Language == "it" {
			p.Title = "Regulus"
			p.Message = "Qualcosa richiede la tua attenzione."
		} else {
			p.Title = "Regulus"
			p.Message = "Something needs your attention."
		}
		return p
	}
	p.Title = truncateUTF8(req.Subject, maxTitleBytes)
	p.Message = truncateUTF8(req.Body, maxMessageBytes)
	return p
}

func priorityFor(level string) int {
	switch level {
	case "critical":
		return 5
	case "warning":
		return 4
	default:
		return 3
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

// Deliver sends req to the configured ntfy server with redirects disabled and
// sanitized errors (SEC-6, SEC-12).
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
		return errors.New("ntfy encode failed")
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, req.Settings.Server, bytes.NewReader(body))
	if err != nil {
		return errors.New("ntfy request failed")
	}
	httpReq.Header.Set("Content-Type", "application/json")
	if req.Secrets.Token != "" {
		httpReq.Header.Set("Authorization", "Bearer "+req.Secrets.Token)
	}
	resp, err := c.Do(httpReq)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) {
			return errors.New("ntfy server timed out")
		}
		return errors.New("ntfy delivery failed")
	}
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	_ = resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("ntfy server returned status %d", resp.StatusCode)
	}
	return nil
}
