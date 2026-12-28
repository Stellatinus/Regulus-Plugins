package ntfy

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const testTopic = "regulus-0123456789abcdef"

func TestDeliverSendsTopicInBodyAndTokenInHeader(t *testing.T) {
	var gotAuth string
	var gotPayload payload
	var gotPath string

	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		gotPath = r.URL.Path
		if err := json.NewDecoder(r.Body).Decode(&gotPayload); err != nil {
			t.Fatal(err)
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	err := Deliver(context.Background(), srv.Client(), Request{
		Subject:  "Disk full",
		Body:     "Node web1 /var is at 95%",
		Level:    "critical",
		Language: "en",
		Settings: Settings{Server: srv.URL},
		Secrets:  Secrets{Topic: testTopic, Token: "tk_secret-123"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if gotAuth != "Bearer tk_secret-123" || gotPath != "/" {
		t.Fatalf("auth=%q path=%q", gotAuth, gotPath)
	}
	if gotPayload.Topic != testTopic || gotPayload.Priority != 5 || gotPayload.Title != "Disk full" {
		t.Fatalf("payload = %+v", gotPayload)
	}
}

func TestValidateServerEnforcesHTTPSAndNoCredentials(t *testing.T) {
	for _, bad := range []string{
		"http://ntfy.example.org",
		"https://user:pass@ntfy.example.org",
		"https://ntfy.example.org/?auth=1",
		"not-a-url",
	} {
		if err := ValidateServer(bad, false); err == nil {
			t.Errorf("expected error for %q", bad)
		}
	}
	if err := ValidateServer("http://ntfy.lan:8080", true); err != nil {
		t.Errorf("expected allow_http to succeed: %v", err)
	}
}

func TestMinimalAndErrorSanitization(t *testing.T) {
	p := BuildPayload(Request{
		Subject:  "SecretHost",
		Body:     "SecretDetail",
		Level:    "warning",
		Language: "en",
		Settings: Settings{Minimal: true},
		Secrets:  Secrets{Topic: testTopic},
	})
	if strings.Contains(p.Title+p.Message, "Secret") || p.Priority != 4 {
		t.Fatalf("minimal leaked detail or wrong priority: %+v", p)
	}

	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer srv.Close()

	err := Deliver(context.Background(), srv.Client(), Request{
		Subject:  "Test",
		Body:     "Body",
		Settings: Settings{Server: srv.URL},
		Secrets:  Secrets{Topic: testTopic, Token: "tk_secret-xyz"},
	})
	if err == nil {
		t.Fatal("expected error on 500")
	}
	for _, secret := range []string{srv.URL, testTopic, "tk_secret-xyz"} {
		if strings.Contains(err.Error(), secret) {
			t.Fatalf("error leaked %q: %v", secret, err)
		}
	}
}

func TestDeliverDisablesRedirects(t *testing.T) {
	target := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		t.Fatal("redirect target must not be called")
	}))
	defer target.Close()

	redir := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, target.URL, http.StatusFound)
	}))
	defer redir.Close()

	err := Deliver(context.Background(), redir.Client(), Request{
		Subject:  "Test",
		Body:     "Body",
		Settings: Settings{Server: redir.URL},
		Secrets:  Secrets{Topic: testTopic},
	})
	if err == nil {
		t.Fatal("expected redirect to be refused")
	}
}
