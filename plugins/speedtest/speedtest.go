package speedtest

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const maxSamples = 500

// Sample is one speed test measurement from the hub.
type Sample struct {
	At           time.Time `json:"at"`
	LatencyMs    float64   `json:"latency_ms"`
	DownloadMbps float64   `json:"download_mbps"`
	UploadMbps   float64   `json:"upload_mbps"`
	Error        string    `json:"error,omitempty"`
}

// Store measures hub network speed and persists bounded history in JSON.
type Store struct {
	mu       sync.Mutex
	file     string
	samples  []Sample
	client   *http.Client
	pingURL  string
	downURL  string
	upURL    string
	upBytes  int
}

// Config configures a Store.
type Config struct {
	DataDir     string
	PingURL     string
	DownloadURL string
	UploadURL   string
	UploadBytes int
	Client      *http.Client
}

// NewStore creates a Store and loads any existing history from DataDir/history.json.
func NewStore(cfg Config) *Store {
	if cfg.Client == nil {
		cfg.Client = &http.Client{Timeout: 30 * time.Second}
	}
	if cfg.PingURL == "" {
		cfg.PingURL = "https://speed.cloudflare.com/__down?bytes=0"
	}
	if cfg.DownloadURL == "" {
		cfg.DownloadURL = "https://speed.cloudflare.com/__down?bytes=10000000"
	}
	if cfg.UploadURL == "" {
		cfg.UploadURL = "https://speed.cloudflare.com/__up"
	}
	if cfg.UploadBytes <= 0 {
		cfg.UploadBytes = 2 << 20
	}
	file := ""
	if cfg.DataDir != "" {
		file = filepath.Join(cfg.DataDir, "history.json")
	}
	s := &Store{
		file:    file,
		client:  cfg.Client,
		pingURL: cfg.PingURL,
		downURL: cfg.DownloadURL,
		upURL:   cfg.UploadURL,
		upBytes: cfg.UploadBytes,
	}
	s.load()
	return s
}

func (s *Store) load() {
	if s.file == "" {
		return
	}
	b, err := os.ReadFile(s.file)
	if err != nil {
		return
	}
	var loaded []Sample
	if json.Unmarshal(b, &loaded) == nil {
		if len(loaded) > maxSamples {
			loaded = loaded[len(loaded)-maxSamples:]
		}
		s.samples = loaded
	}
}

func (s *Store) saveLocked() {
	if s.file == "" {
		return
	}
	_ = os.MkdirAll(filepath.Dir(s.file), 0o700)
	b, err := json.Marshal(s.samples)
	if err != nil {
		return
	}
	_ = os.WriteFile(s.file, b, 0o600)
}

// History returns a copy of all stored samples (oldest first).
func (s *Store) History() []Sample {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]Sample, len(s.samples))
	copy(out, s.samples)
	return out
}

// Measure runs one latency + download + upload test, appends it to history, and returns it.
func (s *Store) Measure(ctx context.Context) Sample {
	now := time.Now().UTC()
	sample := Sample{At: now}

	// 1. Latency
	t0 := time.Now()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.pingURL, nil)
	if err == nil {
		resp, err := s.client.Do(req)
		if err != nil {
			sample.Error = err.Error()
		} else {
			_, _ = io.Copy(io.Discard, resp.Body)
			_ = resp.Body.Close()
			sample.LatencyMs = float64(time.Since(t0).Microseconds()) / 1000.0
		}
	}

	// 2. Download
	if sample.Error == "" {
		t1 := time.Now()
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.downURL, nil)
		if err == nil {
			resp, err := s.client.Do(req)
			if err != nil {
				sample.Error = err.Error()
			} else {
				n, _ := io.Copy(io.Discard, resp.Body)
				_ = resp.Body.Close()
				dur := time.Since(t1).Seconds()
				if dur > 0 {
					sample.DownloadMbps = (float64(n) * 8) / (dur * 1e6)
				}
			}
		}
	}

	// 3. Upload
	if sample.Error == "" {
		payload := make([]byte, s.upBytes)
		t2 := time.Now()
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.upURL, bytes.NewReader(payload))
		if err == nil {
			resp, err := s.client.Do(req)
			if err != nil {
				sample.Error = err.Error()
			} else {
				_, _ = io.Copy(io.Discard, resp.Body)
				_ = resp.Body.Close()
				dur := time.Since(t2).Seconds()
				if dur > 0 {
					sample.UploadMbps = (float64(len(payload)) * 8) / (dur * 1e6)
				}
			}
		}
	}

	s.mu.Lock()
	s.samples = append(s.samples, sample)
	if len(s.samples) > maxSamples {
		s.samples = s.samples[len(s.samples)-maxSamples:]
	}
	s.saveLocked()
	s.mu.Unlock()
	return sample
}
