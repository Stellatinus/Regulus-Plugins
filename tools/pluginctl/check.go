package main

// Repository-only checks for plugin directories and manifest types shared with
// index.go and ui_check.go. The rules of plugin.yaml itself live in Regulus
// (`regulus plugin check`, run by scripts/regulus-plugin-check.sh); pluginctl
// does not duplicate or enforce them and accepts unknown keys so index.go can
// keep reading proposed design fields.

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"gopkg.in/yaml.v3"
)

const maxManifest = 64 << 10

var idRE = regexp.MustCompile(`^[a-z][a-z0-9]*(-[a-z0-9]+)*$`)

type manifest struct {
	ID          string       `yaml:"id"`
	Version     string       `yaml:"version"`
	Name        string       `yaml:"name"`
	Description i18nText     `yaml:"description"`
	API         uint32       `yaml:"api"`
	Requires    string       `yaml:"requires"`
	Components  components   `yaml:"components"`
	Permissions []permission `yaml:"permissions"`
	TestOnly    bool         `yaml:"test_only"`
	Provides    []string     `yaml:"provides"`
}

type components struct {
	Agent *program  `yaml:"agent"`
	Hub   *program  `yaml:"hub"`
	UI    *uiModule `yaml:"ui"`
}

type program struct {
	Command string   `yaml:"command"`
	Args    []string `yaml:"args"`
}

type uiModule struct {
	Module  string   `yaml:"module"`
	NodeTab *nodeTab `yaml:"node_tab"`
}

type nodeTab struct {
	ID    string   `yaml:"id"`
	Title tabTitle `yaml:"title"`
}

type tabTitle struct {
	EN string `yaml:"en"`
	IT string `yaml:"it"`
}

type i18nText struct {
	EN string `yaml:"en" json:"en"`
	IT string `yaml:"it,omitempty" json:"it,omitempty"`
}

func (t *i18nText) UnmarshalYAML(value *yaml.Node) error {
	if value.Kind == yaml.ScalarNode {
		var s string
		if err := value.Decode(&s); err != nil {
			return err
		}
		t.EN = s
		return nil
	}
	if value.Kind != yaml.MappingNode {
		return errors.New("must be a string or a {en, it} map")
	}
	for i := 0; i+1 < len(value.Content); i += 2 {
		k := value.Content[i].Value
		v := value.Content[i+1]
		switch k {
		case "en":
			if err := v.Decode(&t.EN); err != nil {
				return err
			}
		case "it":
			if err := v.Decode(&t.IT); err != nil {
				return err
			}
		default:
			return fmt.Errorf("unknown language %q (expected en or it)", k)
		}
	}
	return nil
}

type permission struct {
	ID          string   `yaml:"id" json:"id"`
	Description i18nText `yaml:"description" json:"description"`
}

func parseManifest(r io.Reader) (manifest, error) {
	data, err := io.ReadAll(io.LimitReader(r, maxManifest+1))
	if err != nil {
		return manifest{}, err
	}
	if len(data) > maxManifest {
		return manifest{}, fmt.Errorf("plugin.yaml is larger than %d KiB", maxManifest>>10)
	}
	var m manifest
	dec := yaml.NewDecoder(bytes.NewReader(data))
	if err := dec.Decode(&m); err != nil {
		if errors.Is(err, io.EOF) {
			return manifest{}, errors.New("plugin.yaml is empty")
		}
		return manifest{}, fmt.Errorf("plugin.yaml: %s", err)
	}
	return m, nil
}

// checkPlugin checks one plugin directory for the repository's own rules and
// returns every problem found. Manifest validation is left to `regulus plugin
// check`. release is the version a release is being made for ("" for a plain CI
// run).
func checkPlugin(dir, release string) []string {
	var problems []string
	add := func(format string, a ...any) {
		problems = append(problems, fmt.Sprintf("%s: %s", dir, fmt.Sprintf(format, a...)))
	}

	f, err := os.Open(filepath.Join(dir, "plugin.yaml"))
	if err != nil {
		add("no plugin.yaml")
		return problems
	}
	m, err := parseManifest(f)
	f.Close()
	if err != nil {
		add("%v", err)
		return problems
	}
	if m.ID != filepath.Base(filepath.Clean(dir)) {
		add("the directory is not named after the id %q", m.ID)
	}
	for _, name := range []string{"README.md", "CHANGELOG.md", "decisions.md"} {
		if st, err := os.Stat(filepath.Join(dir, name)); err != nil || !st.Mode().IsRegular() {
			add("%s is missing", name)
		}
	}
	if uiErrs, _ := checkPluginUI(dir, m); len(uiErrs) > 0 {
		for _, e := range uiErrs {
			add("%s", e)
		}
	}
	if release != "" {
		if m.Version != release {
			add("plugin.yaml says version %s, the release is %s", m.Version, release)
		} else if _, err := changelogSection(filepath.Join(dir, "CHANGELOG.md"), release); err != nil {
			add("%v", err)
		}
	}
	return problems
}

// changelogSection returns the text under the "## <version>" heading of a
// CHANGELOG.md, up to the next "## " heading. It fails when there is none or
// it is empty: a release without notes is refused.
func changelogSection(file, ver string) (string, error) {
	data, err := os.ReadFile(file)
	if err != nil {
		return "", fmt.Errorf("CHANGELOG.md is missing")
	}
	head := regexp.MustCompile(`^## \[?` + regexp.QuoteMeta(ver) + `\]?(\s.*)?$`)
	var out []string
	in := false
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimRight(line, "\r")
		switch {
		case head.MatchString(line):
			in = true
		case in && strings.HasPrefix(line, "## "):
			in = false
		case in:
			out = append(out, line)
		}
	}
	text := strings.TrimSpace(strings.Join(out, "\n"))
	if text == "" {
		return "", fmt.Errorf("CHANGELOG.md has no notes under a \"## %s\" heading", ver)
	}
	return text, nil
}
