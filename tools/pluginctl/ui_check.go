package main

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

var (
	textsStartRE = regexp.MustCompile(`\bTEXTS\s*=\s*\{`)
	issueRefRE   = regexp.MustCompile(`(?i)(?:\bregulus#\d+|(?:^|[\s(])#\d+\b)`)
	textEntryRE  = regexp.MustCompile(`(?:^|[\n,{]\s*)(?:"([^"]+)"|'([^']+)'|([A-Za-z_][A-Za-z0-9_]*))\s*:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')`)
)

// checkPluginUI runs mechanical checks from docs/plugin-ui.md on a plugin's UI module.
// Internal issue references in TEXTS are errors; repeating node_tab.title as a
// section title is a warning while existing drafts are updated.
func checkPluginUI(dir string, m manifest) (errs, warns []string) {
	if m.Components.UI == nil || m.Components.UI.Module == "" {
		return nil, nil
	}
	modPath := filepath.Join(dir, filepath.FromSlash(m.Components.UI.Module))
	data, err := os.ReadFile(modPath)
	if err != nil {
		return nil, nil
	}
	block := extractTextsBlock(string(data))
	if block == "" {
		return nil, nil
	}
	var tabEN, tabIT string
	if m.Components.UI.NodeTab != nil {
		tabEN = strings.TrimSpace(m.Components.UI.NodeTab.Title.EN)
		tabIT = strings.TrimSpace(m.Components.UI.NodeTab.Title.IT)
	}
	for _, match := range textEntryRE.FindAllStringSubmatch(block, -1) {
		key := match[1]
		if key == "" {
			key = match[2]
		}
		if key == "" {
			key = match[3]
		}
		val := unquoteJS(match[4])
		if issueRefRE.MatchString(val) {
			errs = append(errs, fmt.Sprintf("%s: TEXTS.%s contains an internal issue reference %q (docs/plugin-ui.md)", m.Components.UI.Module, key, val))
		}
		if key == "title" {
			v := strings.TrimSpace(val)
			if (tabEN != "" && strings.EqualFold(v, tabEN)) || (tabIT != "" && strings.EqualFold(v, tabIT)) {
				warns = append(warns, fmt.Sprintf("%s: TEXTS.%s %q repeats components.ui.node_tab.title (docs/plugin-ui.md)", m.Components.UI.Module, key, val))
			}
		}
	}
	return errs, warns
}

func extractTextsBlock(src string) string {
	loc := textsStartRE.FindStringIndex(src)
	if loc == nil {
		return ""
	}
	start := loc[1] - 1
	depth := 0
	var quote byte
	escaped := false
	inLineComment := false
	inBlockComment := false
	for i := start; i < len(src); i++ {
		c := src[i]
		if inLineComment {
			if c == '\n' {
				inLineComment = false
			}
			continue
		}
		if inBlockComment {
			if c == '*' && i+1 < len(src) && src[i+1] == '/' {
				inBlockComment = false
				i++
			}
			continue
		}
		if quote != 0 {
			if escaped {
				escaped = false
				continue
			}
			if c == '\\' {
				escaped = true
				continue
			}
			if c == quote {
				quote = 0
			}
			continue
		}
		if c == '/' && i+1 < len(src) {
			if src[i+1] == '/' {
				inLineComment = true
				i++
				continue
			}
			if src[i+1] == '*' {
				inBlockComment = true
				i++
				continue
			}
		}
		switch c {
		case '"', '\'', '`':
			quote = c
		case '{':
			depth++
		case '}':
			depth--
			if depth == 0 {
				return src[start : i+1]
			}
		}
	}
	return ""
}

func unquoteJS(q string) string {
	if len(q) >= 2 && q[0] == '"' {
		if s, err := strconv.Unquote(q); err == nil {
			return s
		}
	}
	if len(q) >= 2 {
		return q[1 : len(q)-1]
	}
	return q
}
