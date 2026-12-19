package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCheckPluginUI(t *testing.T) {
	writeUI := func(t *testing.T, js string) (string, manifest) {
		t.Helper()
		dir := t.TempDir()
		if err := os.MkdirAll(filepath.Join(dir, "ui"), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, "ui", "tab.js"), []byte(js), 0o644); err != nil {
			t.Fatal(err)
		}
		m := manifest{
			Components: components{
				UI: &uiModule{
					Module: "ui/tab.js",
					NodeTab: &nodeTab{
						ID:    "disks",
						Title: tabTitle{EN: "Disks", IT: "Dischi"},
					},
				},
			},
		}
		return dir, m
	}

	t.Run("clean UI passes", func(t *testing.T) {
		dir, m := writeUI(t, `// Regulus#149 in a comment is fine
export const TEXTS = {
  en: { title: "Physical disks", note: "Not collected yet." },
  it: { title: "Dischi fisici", note: "Non ancora raccolto." },
};
const STYLE = ".a { color: #123456; }";
`)
		errs, warns := checkPluginUI(dir, m)
		if len(errs) != 0 || len(warns) != 0 {
			t.Fatalf("unexpected errs=%v warns=%v", errs, warns)
		}
	})

	t.Run("issue reference in TEXTS is refused", func(t *testing.T) {
		dir, m := writeUI(t, `export const TEXTS = {
  en: { title: "Physical disks", note: "Needs Regulus#149." },
  it: { title: "Dischi fisici", note: "Vedi #40." },
};`)
		errs, _ := checkPluginUI(dir, m)
		if len(errs) != 2 {
			t.Fatalf("want 2 errors, got %v", errs)
		}
	})

	t.Run("repeated tab title is warned", func(t *testing.T) {
		dir, m := writeUI(t, `export const TEXTS = {
  en: { title: "Disks" },
  it: { title: "Dischi" },
};`)
		errs, warns := checkPluginUI(dir, m)
		if len(errs) != 0 || len(warns) != 2 || !strings.Contains(warns[0], "node_tab.title") {
			t.Fatalf("errs=%v warns=%v", errs, warns)
		}
	})
}
