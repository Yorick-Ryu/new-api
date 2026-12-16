package service

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"time"

	"github.com/QuantumNous/new-api/common"
)

const academicSkillsSource = "https://raw.githubusercontent.com/kael-odin/awesome-academic-research-skills/main/data/"

// One immutable snapshot keeps the two documents together across restarts.
// The task runner owns writes. Readers can continue using the old snapshot.
type AcademicSkillsStore struct {
	path    string
	baseURL string
	current atomic.Pointer[skillsSnapshot]
}

type skillsSnapshot struct {
	Rankings     common.RawMessage `json:"rankings"`
	History      common.RawMessage `json:"history"`
	generated    time.Time
	repos        int
	rankingsETag string
	historyETag  string
}

type AcademicSkillsResult struct {
	Updated     bool      `json:"updated"`
	Repos       int       `json:"repos"`
	GeneratedAt time.Time `json:"generated_at"`
}

func NewAcademicSkillsStore(build fs.FS, path string) *AcademicSkillsStore {
	store := &AcademicSkillsStore{path: path, baseURL: academicSkillsSource}
	var bundled, saved skillsSnapshot
	bundled.Rankings, _ = fs.ReadFile(build, "web/dist/skills-data/rankings.json")
	bundled.History, _ = fs.ReadFile(build, "web/dist/skills-data/history.json")
	if bundled.validate() == nil {
		store.current.Store(&bundled)
	}
	if raw, err := os.ReadFile(path); err == nil && common.Unmarshal(raw, &saved) == nil && saved.validate() == nil {
		if current := store.current.Load(); current == nil || saved.generated.After(current.generated) {
			store.current.Store(&saved)
		}
	}
	return store
}

func (s *AcademicSkillsStore) ServeFile(w http.ResponseWriter, r *http.Request) bool {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		return false
	}
	current := s.current.Load()
	if current == nil {
		return false
	}
	var body []byte
	var etag string
	switch r.URL.Path {
	case "/skills-data/rankings.json":
		body, etag = current.Rankings, current.rankingsETag
	case "/skills-data/history.json":
		body, etag = current.History, current.historyETag
	default:
		return false
	}
	w.Header().Set("Cache-Control", "public, no-cache")
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("ETag", etag)
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(body))
	return true
}

type academicSkillTag struct{ ID, Zh, En string }

func (t academicSkillTag) valid() bool {
	return t.ID != "" && t.Zh != "" && t.En != ""
}

func (s *skillsSnapshot) validate() error {
	var rankings struct {
		Metadata struct {
			GeneratedAt time.Time `json:"generated_at"`
			Total       int
		}
		Items []struct {
			Repo, URL       string
			Rank            int
			Stars           *int
			Category, Trend academicSkillTag
			Agents, Topics  []string
		}
	}
	var history struct {
		Metadata map[string]any
		Series   map[string][]struct {
			Date  string
			Stars *int
		}
	}
	if common.Unmarshal(s.Rankings, &rankings) != nil || rankings.Metadata.GeneratedAt.IsZero() ||
		len(rankings.Items) == 0 || len(rankings.Items) != rankings.Metadata.Total {
		return errors.New("invalid academic skills rankings")
	}
	if common.Unmarshal(s.History, &history) != nil || history.Metadata == nil || len(history.Series) == 0 {
		return errors.New("invalid academic skills history")
	}
	for repo, points := range history.Series {
		if !strings.Contains(repo, "/") {
			return errors.New("invalid skills history repository")
		}
		for _, p := range points {
			if _, err := time.Parse(time.DateOnly, p.Date); err != nil || p.Stars == nil || *p.Stars < 0 {
				return errors.New("invalid skills history point")
			}
		}
	}
	day := rankings.Metadata.GeneratedAt.UTC().Format(time.DateOnly)
	seen := make(map[string]bool, len(rankings.Items))
	for _, item := range rankings.Items {
		if seen[item.Repo] || item.Rank < 1 || item.Stars == nil || *item.Stars < 0 ||
			!item.Category.valid() || !item.Trend.valid() || item.Agents == nil || item.Topics == nil ||
			!(strings.HasPrefix(item.URL, "https://") || strings.HasPrefix(item.URL, "http://")) {
			return errors.New("invalid academic skills repository")
		}
		seen[item.Repo] = true
		series := history.Series[item.Repo]
		if len(series) == 0 || series[len(series)-1].Date != day || *series[len(series)-1].Stars != *item.Stars {
			return errors.New("academic skills rankings and history do not match")
		}
	}
	s.generated = rankings.Metadata.GeneratedAt
	s.repos = len(rankings.Items)
	s.rankingsETag = fmt.Sprintf(`"%x"`, sha256.Sum256(s.Rankings))
	s.historyETag = fmt.Sprintf(`"%x"`, sha256.Sum256(s.History))
	return nil
}

func (s *AcademicSkillsStore) fetch(ctx context.Context, file string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.baseURL+file, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "beiapi-academic-skills-sync/1.0")
	client := http.Client{Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%s: HTTP %d", file, resp.StatusCode)
	}
	const limit = 8 << 20
	raw, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return nil, err
	}
	if len(raw) > limit {
		return nil, fmt.Errorf("%s exceeds size limit", file)
	}
	return bytes.TrimSpace(raw), nil
}

// Keep the same metadata as the bundled snapshots generated by the import script.
func skillsDocument(raw []byte, source string, syncedAt time.Time) ([]byte, error) {
	var doc map[string]common.RawMessage
	if err := common.Unmarshal(raw, &doc); err != nil {
		return nil, err
	}
	var metadata map[string]any
	if err := common.Unmarshal(doc["metadata"], &metadata); err != nil || metadata == nil {
		return nil, errors.New("invalid academic skills metadata")
	}
	metadata["synced_at"] = syncedAt
	metadata["upstream_url"] = source
	encoded, err := common.Marshal(metadata)
	if err != nil {
		return nil, err
	}
	doc["metadata"] = encoded
	return common.Marshal(doc)
}

func (s *AcademicSkillsStore) Sync(ctx context.Context) (AcademicSkillsResult, error) {
	var result AcademicSkillsResult
	rankings, err := s.fetch(ctx, "rankings.json")
	if err != nil {
		return result, err
	}
	history, err := s.fetch(ctx, "history.js")
	if err != nil {
		return result, err
	}
	// Accept only a JSON object or the upstream assignment. Never execute JS.
	if !bytes.HasPrefix(history, []byte("{")) {
		name, body, found := bytes.Cut(history, []byte("="))
		if !found || strings.TrimPrefix(strings.TrimSpace(string(name)), "window.") != "ACADEMIC_SKILLS_HISTORY" {
			return result, errors.New("unexpected academic skills history format")
		}
		history = bytes.TrimSpace(bytes.TrimSuffix(body, []byte(";")))
	}
	stamp := time.Now().UTC().Truncate(time.Second)
	rankings, err = skillsDocument(rankings, s.baseURL+"rankings.json", stamp)
	if err != nil {
		return result, err
	}
	history, err = skillsDocument(history, s.baseURL+"history.js", stamp)
	if err != nil {
		return result, err
	}
	next := &skillsSnapshot{Rankings: rankings, History: history}
	if err := next.validate(); err != nil {
		return result, err
	}
	result.GeneratedAt, result.Repos = next.generated, next.repos
	if current := s.current.Load(); current != nil {
		if next.generated.Before(current.generated) {
			return result, errors.New("refusing older academic skills snapshot")
		}
		if next.generated.Equal(current.generated) {
			return result, nil
		}
	}
	raw, err := common.Marshal(next)
	if err != nil {
		return result, err
	}
	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return result, err
	}
	tmp, err := os.CreateTemp(dir, ".skills-*")
	if err != nil {
		return result, err
	}
	defer os.Remove(tmp.Name())
	if _, err = tmp.Write(raw); err == nil {
		err = tmp.Sync()
	}
	closeErr := tmp.Close()
	if err != nil {
		return result, err
	}
	if closeErr != nil {
		return result, closeErr
	}
	if err := ctx.Err(); err != nil {
		return result, err
	}
	if err := os.Rename(tmp.Name(), s.path); err != nil {
		return result, err
	}
	s.current.Store(next)
	result.Updated = true
	return result, nil
}
