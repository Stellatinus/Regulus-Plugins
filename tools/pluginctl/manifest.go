package main

// The rules of plugin.yaml, written here ONLY because Regulus has no command
// that checks a manifest yet. They copy internal/plugin/manifest.go of Regulus
// (ParseManifest, Validate, ParseRange) as it is today: the real fix is a
// `regulus plugin check` command in Regulus that CI runs, so the rules live in
// one place. Until then, change them here only when Regulus changes them.

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"gopkg.in/yaml.v3"
)

const maxManifest = 64 << 10

// maxTabTitle copies Regulus (internal/plugin/manifest.go): a tab label, in characters.
const maxTabTitle = 24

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

// nodeTab is the tab a plugin adds to the node window (Regulus accepts it as
// components.ui.node_tab). Only English and Italian have titles: the dashboard
// is bilingual and an unknown language key is refused like any unknown key.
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

var (
	idRE   = regexp.MustCompile(`^[a-z][a-z0-9]*(-[a-z0-9]+)*$`)
	permRE = regexp.MustCompile(`^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$`)
)

// proposedKeys are keys of the store design that Regulus does not accept yet.
var proposedKeys = []string{"kind", "audience", "needs"}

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
	dec.KnownFields(true)
	if err := dec.Decode(&m); err != nil {
		if errors.Is(err, io.EOF) {
			return manifest{}, errors.New("plugin.yaml is empty")
		}
		msg := err.Error()
		for _, k := range proposedKeys {
			if strings.Contains(msg, "field "+k+" not found") {
				msg += fmt.Sprintf(" (%q is in the design of the store but Regulus does not accept it yet: keep it as a comment)", k)
			}
		}
		return manifest{}, fmt.Errorf("plugin.yaml: %s", msg)
	}
	if err := m.validate(); err != nil {
		return manifest{}, err
	}
	return m, nil
}

func (m manifest) validate() error {
	if len(m.ID) < 2 || len(m.ID) > 40 || !idRE.MatchString(m.ID) {
		return fmt.Errorf("id %q must be 2 to 40 lower-case letters, digits and single hyphens, starting with a letter", m.ID)
	}
	if _, err := parseVersion(m.Version); err != nil || strings.HasPrefix(m.Version, "v") {
		return fmt.Errorf("version %q must be a SemVer version without a leading v, such as 0.1.0", m.Version)
	}
	if strings.TrimSpace(m.Name) == "" {
		return errors.New("name must not be empty")
	}
	if m.TestOnly && !strings.Contains(strings.ToLower(m.Name), "test only") {
		return errors.New(`a test_only plugin must say so in its name ("... (test only)"), so nobody takes it for a real one`)
	}
	if m.API == 0 {
		return errors.New("api must name the plugin API version the plugin speaks (1)")
	}
	if err := rangeOK(m.Requires); err != nil {
		return fmt.Errorf("requires: %w", err)
	}
	c := m.Components
	if c.Agent == nil && c.Hub == nil && c.UI == nil {
		return errors.New("components must name at least one of agent, hub and ui")
	}
	if c.Agent != nil {
		if err := checkRelative(c.Agent.Command); err != nil {
			return fmt.Errorf("components.agent.command: %w", err)
		}
	}
	if c.Hub != nil {
		if err := checkRelative(c.Hub.Command); err != nil {
			return fmt.Errorf("components.hub.command: %w", err)
		}
	}
	if c.UI != nil {
		if err := checkRelative(c.UI.Module); err != nil {
			return fmt.Errorf("components.ui.module: %w", err)
		}
		if !strings.HasSuffix(c.UI.Module, ".js") {
			return errors.New("components.ui.module must be a .js module")
		}
		if t := c.UI.NodeTab; t != nil {
			if len(t.ID) < 2 || len(t.ID) > 40 || !idRE.MatchString(t.ID) {
				return fmt.Errorf("components.ui.node_tab.id %q must be 2 to 40 lower-case letters, digits and single hyphens, starting with a letter", t.ID)
			}
			if strings.TrimSpace(t.Title.EN) == "" {
				return errors.New("components.ui.node_tab.title.en must not be empty")
			}
			for lang, title := range map[string]string{"en": t.Title.EN, "it": t.Title.IT} {
				if utf8.RuneCountInString(title) > maxTabTitle {
					return fmt.Errorf("components.ui.node_tab.title.%s is longer than %d characters", lang, maxTabTitle)
				}
				for _, r := range title {
					if unicode.IsControl(r) {
						return fmt.Errorf("components.ui.node_tab.title.%s must not contain control characters", lang)
					}
				}
			}
		}
	}
	seen := map[string]bool{}
	for _, p := range m.Permissions {
		if !permRE.MatchString(p.ID) || !strings.HasPrefix(p.ID, m.ID+".") {
			return fmt.Errorf("permission %q must start with the plugin id and a dot (%s.something)", p.ID, m.ID)
		}
		if seen[p.ID] {
			return fmt.Errorf("permission %q is listed twice", p.ID)
		}
		seen[p.ID] = true
		if strings.TrimSpace(p.Description.EN) == "" {
			return fmt.Errorf("permission %q needs an English description: it is what the administrator reads before allowing it", p.ID)
		}
	}
	return nil
}

func checkRelative(p string) error {
	switch {
	case p == "":
		return errors.New("must not be empty")
	case strings.HasPrefix(p, "/"):
		return fmt.Errorf("%q must be relative to the plugin directory", p)
	case strings.ContainsRune(p, '\\') || strings.ContainsRune(p, 0):
		return fmt.Errorf("%q is not a plain path", p)
	}
	clean := path.Clean(p)
	if clean != p || clean == "." || clean == ".." || strings.HasPrefix(clean, "../") {
		return fmt.Errorf("%q must be a clean path inside the plugin directory", p)
	}
	return nil
}

// checkPlugin checks one plugin directory and returns every problem found.
// release is the version a release is being made for ("" for a plain CI run).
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
