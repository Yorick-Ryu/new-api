package model

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func setupCampusTopOfferTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&User{}))
	oldDB := DB
	DB = db
	t.Cleanup(func() {
		DB = oldDB
	})
	return db
}

func TestCampusTopOfferStandaloneConfigAndSplitStats(t *testing.T) {
	db := setupCampusTopOfferTestDB(t)

	users := []User{
		{Id: 1, Username: "eligible-1", Status: common.UserStatusEnabled, Role: common.RoleCommonUser},
		{Id: 2, Username: "eligible-2", Status: common.UserStatusEnabled, Role: common.RoleRootUser},
		{Id: 3, Username: "disabled", Status: common.UserStatusDisabled, Role: common.RoleCommonUser},
		{Id: 4, Username: "not-in-list", Status: common.UserStatusEnabled, Role: common.RoleCommonUser},
	}
	for _, user := range users {
		user.AffCode = fmt.Sprintf("AFF%03d", user.Id)
		require.NoError(t, db.Create(&user).Error)
	}

	// Unconfigured env -> nobody eligible.
	t.Setenv(CampusTopOfferFileEnvKey, "")
	assert.Equal(t, CampusTopOfferStatus{}, CampusGetTopOffer(1))

	dir := t.TempDir()
	cfgPath := filepath.Join(dir, "top-offer.json")
	raw := `{
  "enabled": true,
  "campaign_id": "top10-v1",
  "style": { "theme": "emerald", "title": "自定义标题" },
  "user_ids": [1, 2, 3],
  "custom_note": "keep untouched"
}`
	require.NoError(t, os.WriteFile(cfgPath, []byte(raw), 0o600))
	t.Setenv(CampusTopOfferFileEnvKey, cfgPath)

	wantStyle := CampusTopOfferStyle{Theme: "emerald", Title: "自定义标题"}
	assert.Equal(t, CampusTopOfferStatus{Eligible: true, Rank: 1, CampaignID: "top10-v1", Style: wantStyle}, CampusGetTopOffer(1))
	assert.Equal(t, CampusTopOfferStatus{Eligible: true, Rank: 2, CampaignID: "top10-v1", Style: wantStyle}, CampusGetTopOffer(2))
	assert.Equal(t, CampusTopOfferStatus{}, CampusGetTopOffer(3))
	assert.Equal(t, CampusTopOfferStatus{}, CampusGetTopOffer(4))

	// View & click tracking write to sibling .stats.json without modifying top-offer.json.
	require.NoError(t, CampusRecordTopOfferEvent(1, "view", "top10-v1"))
	statsPath := campusTopOfferStatsPath(cfgPath)
	stats, err := readCampusTopOfferStatsFile(statsPath)
	require.NoError(t, err)
	firstViewed := stats.Campaigns["top10-v1"]["1"].ViewedAt
	assert.Greater(t, firstViewed, int64(0))
	assert.Zero(t, stats.Campaigns["top10-v1"]["1"].ClickedAt)

	require.NoError(t, CampusRecordTopOfferEvent(1, "click", "top10-v1"))
	stats, err = readCampusTopOfferStatsFile(statsPath)
	require.NoError(t, err)
	assert.Equal(t, firstViewed, stats.Campaigns["top10-v1"]["1"].ViewedAt)
	assert.Greater(t, stats.Campaigns["top10-v1"]["1"].ClickedAt, int64(0))

	// Mismatched campaign_id is ignored so stale tabs cannot pollute a new campaign.
	require.NoError(t, CampusRecordTopOfferEvent(2, "click", "old-campaign"))
	stats, err = readCampusTopOfferStatsFile(statsPath)
	require.NoError(t, err)
	_, hasUser2 := stats.Campaigns["top10-v1"]["2"]
	assert.False(t, hasUser2)

	// Invalid action rejected; original config file remains byte-for-byte untouched.
	assert.Error(t, CampusRecordTopOfferEvent(1, "unknown", "top10-v1"))
	afterRaw, err := os.ReadFile(cfgPath)
	require.NoError(t, err)
	assert.Equal(t, raw, string(afterRaw))
}
