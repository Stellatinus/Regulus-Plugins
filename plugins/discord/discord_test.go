package discord

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestValidate(t *testing.T) {
	validSec := Secrets{WebhookURL: "https://discord.com/api/webhooks/123456/secret-token"}
	if err := Validate(Settings{Username: "Regulus"}, validSec); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := Validate(Settings{}, Secrets{WebhookURL: "http://discord.com/api/webhooks/123456/secret"}); err == nil {
		t.Fatal("expected error for plain HTTP webhook URL")
	}
	if err := Validate(Settings{}, Secrets{WebhookURL: "https://user:pass@discord.com/api/webhooks/1/2"}); err == nil {
		t.Fatal("expected error for credentials in URL")
	}
	if err := Validate(Settings{}, Secrets{WebhookURL: "https://discord.com/api/webhooks/1/2?wait=true"}); err == nil {
		t.Fatal("expected error for query in URL")
	}
	if err := Validate(Settings{Username: "bad\nname"}, validSec); err == nil {
		t.Fatal("expected error for newline in username")
	}
}

func TestBuildPayloadMinimalAndTruncation(t *testing.T) {
	minReq := Request{
		Subject:  "Secret host down",
		Body:     "192.168.1.10 unreachable",
		Level:    "critical",
		Language: "it",
		Settings: Settings{Minimal: true, Username: "Regulus"},
	}
	p := BuildPayload(minReq)
	if len(p.Embeds) != 1 {
		t.Fatalf("expected 1 embed, got %d", len(p.Embeds))
	}
	if p.Embeds[0].Title != "Regulus" || strings.Contains(p.Embeds[0].Description, "192.168.1.10") {
		t.Fatalf("minimal mode leaked details: %+v", p.Embeds[0])
	}
	if p.Embeds[0].Color != 0xef4444 {
		t.Fatalf("unexpected critical color: %x", p.Embeds[0].Color)
	}

	longBody := strings.Repeat("à", maxDescriptionBytes)
	trunc := BuildPayload(Request{Subject: "Alert", Body: longBody, Level: "warning"})
	if len(trunc.Embeds[0].Description) > maxDescriptionBytes {
		t.Fatalf("description exceeded %d bytes", maxDescriptionBytes)
	}
}

func TestDeliverSuccessAndSanitization(t *testing.T) {
	var got payload
	var gotContentType string
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotContentType = r.Header.Get("Content-Type")
		b, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(b, &got)
		w.WriteHeader(http.StatusNoContent)
	}))
	defer srv.Close()

	req := Request{
		Subject:  "Disk almost full",
		Body:     "Node nas1 is at 92%",
		Level:    "warning",
		Language: "en",
		Settings: Settings{Username: "Regulus Alerts"},
		Secrets:  Secrets{WebhookURL: srv.URL + "/api/webhooks/123/supersecret"},
	}
	if err := Deliver(context.Background(), srv.Client(), req); err != nil {
		t.Fatalf("Deliver failed: %v", err)
	}
	if gotContentType != "application/json" {
		t.Fatalf("unexpected content type: %q", gotContentType)
	}
	if got.Username != "Regulus Alerts" || len(got.Embeds) != 1 || got.Embeds[0].Title != "Disk almost full" {
		t.Fatalf("unexpected payload: %+v", got)
	}
}

func TestDeliverRefusesRedirectAndSanitizesErrors(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "https://example.com", http.StatusFound)
	}))
	defer srv.Close()

	secretURL := srv.URL + "/api/webhooks/123/super-secret-token"
	err := Deliver(context.Background(), srv.Client(), Request{
		Subject: "Test",
		Body:    "Body",
		Secrets: Secrets{WebhookURL: secretURL},
	})
	if err == nil {
		t.Fatal("expected error on redirect")
	}
	if strings.Contains(err.Error(), "super-secret-token") || strings.Contains(err.Error(), srv.URL) {
		t.Fatalf("error leaked secret URL: %v", err)
	}
}
