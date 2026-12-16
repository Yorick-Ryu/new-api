package model

import (
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
)

const CampusTopOfferFileEnvKey = "CAMPUS_TOP_OFFER_FILE"

type CampusTopOfferStyle struct {
	Theme    string `json:"theme,omitempty"`
	Badge    string `json:"badge,omitempty"`
	Title    string `json:"title,omitempty"`
	Subtitle string `json:"subtitle,omitempty"`
	CtaLabel string `json:"cta_label,omitempty"`
}

type CampusTopOfferUserStat struct {
	ViewedAt  int64 `json:"viewed_at,omitempty"`
	ClickedAt int64 `json:"clicked_at,omitempty"`
}

type CampusTopOfferFileConfig struct {
	Enabled    bool                `json:"enabled"`
	CampaignID string              `json:"campaign_id,omitempty"`
	Style      CampusTopOfferStyle `json:"style,omitempty"`
	UserIDs    []int               `json:"user_ids"`
}

type CampusTopOfferStatsFile struct {
	Campaigns map[string]map[string]CampusTopOfferUserStat `json:"campaigns"`
}

type CampusTopOfferStatus struct {
	Eligible   bool                `json:"eligible"`
	Rank       int                 `json:"rank"`
	CampaignID string              `json:"campaign_id,omitempty"`
	Style      CampusTopOfferStyle `json:"style,omitempty"`
}

var campusTopOfferStatsMu sync.Mutex

func campusTopOfferStatsPath(configPath string) string {
	ext := filepath.Ext(configPath)
	if ext != "" {
		return strings.TrimSuffix(configPath, ext) + ".stats" + ext
	}
	return configPath + ".stats.json"
}

func normalizeCampusTopOfferStyle(style CampusTopOfferStyle) CampusTopOfferStyle {
	switch strings.ToLower(strings.TrimSpace(style.Theme)) {
	case "blue", "emerald", "amber":
		style.Theme = strings.ToLower(strings.TrimSpace(style.Theme))
	default:
		style.Theme = "primary"
	}
	style.Badge = strings.TrimSpace(style.Badge)
	style.Title = strings.TrimSpace(style.Title)
	style.Subtitle = strings.TrimSpace(style.Subtitle)
	style.CtaLabel = strings.TrimSpace(style.CtaLabel)
	return style
}

func readCampusTopOfferFile(path string) (*CampusTopOfferFileConfig, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(string(data)) == "" {
		return nil, nil
	}
	var cfg CampusTopOfferFileConfig
	if err := common.Unmarshal(data, &cfg); err != nil {
		return nil, err
	}
	if strings.TrimSpace(cfg.CampaignID) == "" {
		cfg.CampaignID = "v1"
	}
	cfg.Style = normalizeCampusTopOfferStyle(cfg.Style)
	return &cfg, nil
}

func readCampusTopOfferStatsFile(path string) (*CampusTopOfferStatsFile, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) || strings.TrimSpace(string(data)) == "" {
		return &CampusTopOfferStatsFile{
			Campaigns: make(map[string]map[string]CampusTopOfferUserStat),
		}, nil
	}
	if err != nil {
		return nil, err
	}
	var stats CampusTopOfferStatsFile
	if err := common.Unmarshal(data, &stats); err != nil {
		return nil, err
	}
	if stats.Campaigns == nil {
		stats.Campaigns = make(map[string]map[string]CampusTopOfferUserStat)
	}
	return &stats, nil
}

func writeCampusTopOfferStatsFile(path string, stats *CampusTopOfferStatsFile) error {
	raw, err := common.Marshal(stats)
	if err != nil {
		return err
	}
	data, err := common.IndentJson(raw)
	if err != nil {
		return err
	}
	data = append(data, '\n')
	dir := filepath.Dir(path)
	tmp, err := os.CreateTemp(dir, ".top-offer-stats-*.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmp.Name()
	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	if err := os.Rename(tmpPath, path); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	return nil
}

func isCampusTopOfferUserActive(userID int) (bool, error) {
	var count int64
	err := DB.Model(&User{}).
		Where("id = ? AND status = ?", userID, common.UserStatusEnabled).
		Count(&count).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return false, nil
	}
	return count > 0, err
}

func CampusGetTopOffer(userID int) CampusTopOfferStatus {
	var status CampusTopOfferStatus
	if userID <= 0 || DB == nil {
		return status
	}
	path := strings.TrimSpace(os.Getenv(CampusTopOfferFileEnvKey))
	if path == "" {
		return status
	}

	cfg, err := readCampusTopOfferFile(path)
	if err != nil {
		common.SysError(common.LogText("Failed to load campus top offer config: %v", err))
		return status
	}
	if cfg == nil || !cfg.Enabled {
		return status
	}

	rank := slices.Index(cfg.UserIDs, userID) + 1
	if rank == 0 {
		return status
	}
	active, err := isCampusTopOfferUserActive(userID)
	if err != nil {
		common.SysError(common.LogText("Failed to check campus top offer user status: %v", err))
		return status
	}
	if !active {
		return status
	}
	status.Eligible = true
	status.Rank = rank
	status.CampaignID = cfg.CampaignID
	status.Style = cfg.Style
	return status
}

func CampusRecordTopOfferEvent(userID int, action string, campaignID string) error {
	action = strings.ToLower(strings.TrimSpace(action))
	if action != "view" && action != "click" {
		return common.NewMessage("Invalid parameters")
	}
	if userID <= 0 || DB == nil {
		return nil
	}
	path := strings.TrimSpace(os.Getenv(CampusTopOfferFileEnvKey))
	if path == "" {
		return nil
	}

	cfg, err := readCampusTopOfferFile(path)
	if err != nil || cfg == nil || !cfg.Enabled {
		return err
	}
	if !slices.Contains(cfg.UserIDs, userID) {
		return nil
	}
	campaignID = strings.TrimSpace(campaignID)
	if campaignID != "" && campaignID != cfg.CampaignID {
		return nil
	}
	active, err := isCampusTopOfferUserActive(userID)
	if err != nil || !active {
		return err
	}

	statsPath := campusTopOfferStatsPath(path)
	campusTopOfferStatsMu.Lock()
	defer campusTopOfferStatsMu.Unlock()

	stats, err := readCampusTopOfferStatsFile(statsPath)
	if err != nil {
		return err
	}
	campaignStats := stats.Campaigns[cfg.CampaignID]
	if campaignStats == nil {
		campaignStats = make(map[string]CampusTopOfferUserStat)
		stats.Campaigns[cfg.CampaignID] = campaignStats
	}
	key := strconv.Itoa(userID)
	stat := campaignStats[key]
	now := time.Now().Unix()
	changed := false
	if stat.ViewedAt == 0 {
		stat.ViewedAt = now
		changed = true
	}
	if action == "click" && stat.ClickedAt == 0 {
		stat.ClickedAt = now
		changed = true
	}
	if !changed {
		return nil
	}
	campaignStats[key] = stat
	if err := writeCampusTopOfferStatsFile(statsPath, stats); err != nil {
		common.SysError(common.LogText("Failed to write campus top offer stats: %v", err))
		return err
	}
	return nil
}
