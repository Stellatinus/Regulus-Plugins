package speedtest

import (
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestStoreMeasureAndPersist(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ping":
			w.WriteHeader(http.StatusOK)
		case "/down":
			_, _ = w.Write(make([]byte, 64<<10))
		case "/up":
			_, _ = io.Copy(io.Discard, r.Body)
			w.WriteHeader(http.StatusOK)
		}
	}))
	defer srv.Close()

	dir := t.TempDir()
	st := NewStore(Config{
		DataDir:     dir,
		PingURL:     srv.URL + "/ping",
		DownloadURL: srv.URL + "/down",
		UploadURL:   srv.URL + "/up",
		UploadBytes: 32 << 10,
		Client:      srv.Client(),
	})

	sample := st.Measure(t.Context())
	if sample.Error != "" {
		t.Fatalf("unexpected error: %s", sample.Error)
	}
	if sample.LatencyMs <= 0 || sample.DownloadMbps <= 0 || sample.UploadMbps <= 0 {
		t.Fatalf("expected positive metrics, got %+v", sample)
	}

	// Reload from disk to verify persistence.
	st2 := NewStore(Config{DataDir: dir})
	hist := st2.History()
	if len(hist) != 1 || hist[0].DownloadMbps != sample.DownloadMbps {
		t.Fatalf("persisted history = %+v", hist)
	}
}
