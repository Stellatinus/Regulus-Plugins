package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const goodManifest = `id: hello-world
version: 0.1.0-alpha.1
name: Hello World
api: 1
components:
  hub:
    command: bin/hello
`

func writePlugin(t *testing.T, root, name, manifestYAML string, extra map[string]string) string {
	t.Helper()
	dir := filepath.Join(root, name)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "plugin.yaml"), []byte(manifestYAML), 0o644); err != nil {
		t.Fatal(err)
	}
	for rel, content := range extra {
		p := filepath.Join(dir, rel)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

func TestParseManifestAllowsUnknownKeys(t *testing.T) {
	const raw = `
id: demo
version: 0.1.0-alpha.1
name: Demo
api: 1
kind: ui
audience: admin
components:
  ui:
    module: ui/demo.js
`
	m, err := parseManifest(strings.NewReader(raw))
	if err != nil {
		t.Fatalf("parseManifest refused unknown keys: %v", err)
	}
	if m.ID != "demo" || m.Version != "0.1.0-alpha.1" {
		t.Fatalf("unexpected manifest: %+v", m)
	}
}

func TestCheckPluginRepoRules(t *testing.T) {
	root := t.TempDir()
	ok := filepath.Join(root, "demo")
	if err := os.MkdirAll(filepath.Join(ok, "ui"), 0o755); err != nil {
		t.Fatal(err)
	}
	write := func(rel, content string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(ok, rel), []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("plugin.yaml", "id: demo\nversion: 0.1.0-alpha.1\nname: Demo\napi: 1\ncomponents:\n  ui:\n    module: ui/demo.js\n")
	write("ui/demo.js", "export function mount() {}\n")
	write("README.md", "# Demo\n")
	write("CHANGELOG.md", "## 0.1.0-alpha.1\n\nFirst alpha.\n")
	write("decisions.md", "# Decisions\n")

	if p := checkPlugin(ok, ""); len(p) != 0 {
		t.Fatalf("expected no problems, got %v", p)
	}
	if p := checkPlugin(ok, "0.1.0-alpha.1"); len(p) != 0 {
		t.Fatalf("expected no problems for matching release, got %v", p)
	}
	if p := checkPlugin(ok, "0.1.0-alpha.2"); len(p) != 1 || !strings.Contains(p[0], "plugin.yaml says version 0.1.0-alpha.1") {
		t.Fatalf("expected version mismatch, got %v", p)
	}

	noNotes := filepath.Join(root, "nonotes")
	if err := os.MkdirAll(noNotes, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(noNotes, "plugin.yaml"), []byte("id: nonotes\nversion: 0.1.0-alpha.1\nname: No notes\napi: 1\ncomponents:\n  hub:\n    command: bin/run\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(noNotes, "README.md"), []byte("# No notes\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(noNotes, "CHANGELOG.md"), []byte("## 0.1.0-alpha.1\n\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(noNotes, "decisions.md"), []byte("# Decisions\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if p := checkPlugin(noNotes, "0.1.0-alpha.1"); len(p) != 1 || !strings.Contains(p[0], "no notes") {
		t.Fatalf("expected missing changelog notes, got %v", p)
	}

	bare := filepath.Join(root, "bare")
	if err := os.MkdirAll(bare, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(bare, "plugin.yaml"), []byte("id: bare\nversion: 0.1.0\nname: Bare\napi: 1\ncomponents:\n  hub:\n    command: bin/run\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if p := checkPlugin(bare, ""); len(p) != 3 {
		t.Fatalf("expected 3 missing files (README.md, CHANGELOG.md, decisions.md), got %v", p)
	}

	wrong := filepath.Join(root, "wrong")
	if err := os.MkdirAll(wrong, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(wrong, "plugin.yaml"), []byte("id: other\nversion: 0.1.0\nname: Wrong\napi: 1\ncomponents:\n  hub:\n    command: bin/run\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(wrong, "README.md"), []byte("# Wrong\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(wrong, "CHANGELOG.md"), []byte("# Changelog\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(wrong, "decisions.md"), []byte("# Decisions\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if p := checkPlugin(wrong, ""); len(p) != 1 || !strings.Contains(p[0], "not named after the id") {
		t.Fatalf("expected directory name mismatch, got %v", p)
	}

	if p := checkPlugin(filepath.Join(root, "missing"), ""); len(p) != 1 || !strings.Contains(p[0], "no plugin.yaml") {
		t.Fatalf("expected missing plugin.yaml, got %v", p)
	}
}
