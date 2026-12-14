package console_setting_test

import (
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/console_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestAnnouncementCharacterLimits(t *testing.T) {
	tests := []struct {
		name    string
		content string
		extra   string
		wantErr string
	}{
		{name: "500 ASCII characters", content: strings.Repeat("a", 500)},
		{name: "500 Chinese characters", content: strings.Repeat("公", 500)},
		{name: "500 emoji", content: strings.Repeat("😀", 500)},
		{name: "Markdown and newlines count toward 500", content: "## 公告\n" + strings.Repeat("公", 494)},
		{name: "501 ASCII characters", content: strings.Repeat("a", 501), wantErr: "Announcement #1 content cannot exceed 500 characters"},
		{name: "501 Chinese characters", content: strings.Repeat("公", 501), wantErr: "Announcement #1 content cannot exceed 500 characters"},
		{name: "501 emoji", content: strings.Repeat("😀", 501), wantErr: "Announcement #1 content cannot exceed 500 characters"},
		{name: "empty content", wantErr: "Announcement #1 is missing the content field"},
		{name: "200 Chinese notes characters", content: "公告", extra: strings.Repeat("注", 200)},
		{name: "200 emoji notes", content: "公告", extra: strings.Repeat("😀", 200)},
		{name: "201 notes characters", content: "公告", extra: strings.Repeat("注", 201), wantErr: "Announcement #1 note cannot exceed 200 characters"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			data, err := common.Marshal([]map[string]string{{
				"content": tt.content, "extra": tt.extra,
				"publishDate": "2026-09-11T12:00:00+08:00", "type": "default",
			}})
			require.NoError(t, err)
			err = console_setting.ValidateConsoleSettings(string(data), "Announcements")
			if tt.wantErr != "" {
				assert.EqualError(t, err, tt.wantErr)
				return
			}
			assert.NoError(t, err)
		})
	}
}

func TestAnnouncementLengthErrorIdentifiesNinthItem(t *testing.T) {
	announcements := make([]map[string]string, 9)
	for i := range announcements {
		announcements[i] = map[string]string{
			"content": "公告", "publishDate": "2026-09-11T12:00:00+08:00",
		}
	}
	announcements[8]["content"] = strings.Repeat("公", 501)
	data, err := common.Marshal(announcements)
	require.NoError(t, err)
	assert.EqualError(t, console_setting.ValidateConsoleSettings(string(data), "Announcements"), "Announcement #9 content cannot exceed 500 characters")
}

func TestAnnouncementPopupOptionSurvivesSettingsRoundTrip(t *testing.T) {
	settings := console_setting.GetConsoleSetting()
	previous := settings.Announcements
	t.Cleanup(func() { settings.Announcements = previous })
	data, err := common.Marshal([]map[string]interface{}{
		{"id": 1, "content": "重要公告", "publishDate": "2026-09-11T12:00:00+08:00", "popup": true},
		{"id": 2, "content": "普通公告", "publishDate": "2026-09-10T12:00:00+08:00", "popup": false},
	})
	require.NoError(t, err)
	require.NoError(t, console_setting.ValidateConsoleSettings(string(data), "Announcements"))
	settings.Announcements = string(data)
	announcements, targeted := console_setting.GetAnnouncements()
	assert.False(t, targeted)
	require.Len(t, announcements, 2)
	assert.Equal(t, true, announcements[0]["popup"])
	assert.Equal(t, false, announcements[1]["popup"])
}

func TestAnnouncementTargeting(t *testing.T) {
	settings := console_setting.GetConsoleSetting()
	previous := *settings
	t.Cleanup(func() { *settings = previous })
	settings.AnnouncementsEnabled = true
	private := `{"id":100,"audience":"selected","targetUserIds":[42,73],"popup":true,"popupTitle":" 专属邀请 ","content":"private","applicationContent":"![QR](https://example.org/test.png)","publishDate":"2026-01-01T00:00:00Z"}`
	settings.Announcements = `[{"content":"public","publishDate":"2025-01-01T00:00:00Z"},` + private + `,` + strings.ReplaceAll(strings.Replace(private, "100,", "101,", 1), "2026-", "2027-") + `]`
	require.NoError(t, console_setting.ValidateConsoleSettings(settings.Announcements, "Announcements"))
	var checked []int
	require.NoError(t, console_setting.ValidateAnnouncements(settings.Announcements, func(ids []int) error {
		checked = ids
		return nil
	}))
	assert.Equal(t, []int{42, 73}, checked)
	public, hasPrivate := console_setting.GetAnnouncements()
	require.True(t, hasPrivate)
	require.Len(t, public, 1)
	assert.Equal(t, "public", public[0]["content"])
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, id := range []int{0, 4, 72} {
		assert.Empty(t, console_setting.TargetedPopups(id, now))
	}
	for _, id := range []int{42, 73} {
		items := console_setting.TargetedPopups(id, now)
		require.Len(t, items, 1)
		assert.EqualValues(t, 100, items[0].ID)
		assert.Equal(t, "专属邀请", items[0].PopupTitle)
		assert.Equal(t, "![QR](https://example.org/test.png)", items[0].ApplicationContent)
		data, err := common.Marshal(items)
		require.NoError(t, err)
		assert.NotContains(t, string(data), "targetUserIds")
	}
	settings.AnnouncementsEnabled = false
	assert.Empty(t, console_setting.TargetedPopups(42, now))
	settings.AnnouncementsEnabled = true
	for _, invalid := range []string{
		strings.Replace(private, "[42,73]", "[]", 1),
		strings.Replace(private, "[42,73]", "[42,-1]", 1),
		strings.Replace(private, "[42,73]", "[42,1.5]", 1),
		strings.Replace(private, "[42,73]", "null", 1),
		strings.Replace(private, "selected", "all", 1),
		strings.Replace(private, `"audience":"selected",`, "", 1),
		strings.Replace(private, `"targetUserIds":[42,73],`, "", 1),
		strings.Replace(private, "true", "false", 1),
		strings.Replace(private, "![QR]", strings.Repeat("x", 501), 1),
	} {
		settings.Announcements = "[" + invalid + "]"
		require.Error(t, console_setting.ValidateConsoleSettings(settings.Announcements, "Announcements"))
		public, _ := console_setting.GetAnnouncements()
		assert.Empty(t, public)
		assert.Empty(t, console_setting.TargetedPopups(42, now))
	}
}

func TestAnnouncementPopupTitle(t *testing.T) {
	for _, tc := range []struct {
		title any
		valid bool
	}{
		{"", true}, {"   ", true}, {strings.Repeat("🎓", 80), true}, {strings.Repeat("研", 81), false}, {true, false},
	} {
		raw, err := common.Marshal([]map[string]any{{"popupTitle": tc.title, "popup": true, "content": "Details", "publishDate": "2026-01-01T00:00:00Z"}})
		require.NoError(t, err)
		err = console_setting.ValidateConsoleSettings(string(raw), "Announcements")
		if tc.valid {
			assert.NoError(t, err)
		} else {
			assert.Error(t, err)
		}
	}
}

func TestAnnouncementActions(t *testing.T) {
	settings := console_setting.GetConsoleSetting()
	previous := *settings
	t.Cleanup(func() { *settings = previous })
	settings.AnnouncementsEnabled = true
	settings.Announcements = `[
		{"popup":true,"content":"news","publishDate":"2026-01-01T00:00:00Z","popupAction":"link","linkUrl":"/docs?tab=plans"},
		{"popup":true,"content":"help","publishDate":"2026-01-01T00:00:00Z","popupAction":"details","detailsContent":"public details"},
		{"id":18,"audience":"selected","targetUserIds":[42],"popup":true,"content":"private","publishDate":"2026-01-01T00:00:00Z","popupAction":"details","primaryLabel":"Read","cancelLabel":"Later","detailsTitle":"FAQ","detailsContent":" **Private** ","confirmLabel":"Done"}
	]`
	require.NoError(t, console_setting.ValidateAnnouncements(settings.Announcements, nil))
	public, targeted := console_setting.GetAnnouncements()
	require.True(t, targeted)
	require.Len(t, public, 2)
	assert.Equal(t, "/docs?tab=plans", public[0]["linkUrl"])
	assert.Equal(t, "public details", public[1]["detailsContent"])
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	require.Empty(t, console_setting.TargetedPopups(43, now))
	items := console_setting.TargetedPopups(42, now)
	require.Len(t, items, 1)
	assert.Equal(t, console_setting.PopupOptions{
		PopupAction: "details", PrimaryLabel: "Read", CancelLabel: "Later", DetailsTitle: "FAQ", DetailsContent: "**Private**", ConfirmLabel: "Done",
	}, items[0].PopupOptions)
}

func TestAnnouncementActionValidation(t *testing.T) {
	for _, tc := range []struct {
		action, link, body string
		valid              bool
	}{
		{"close", "", "", true}, {"details", "", strings.Repeat("🎓", 500), true}, {"link", "https://example.org/a?x=1", "", true},
		{"details", "", " ", false}, {"details", "", strings.Repeat("🎓", 501), false}, {"close", "", "hidden", false}, {"details", "/docs", "more", false},
		{"other", "", "", false}, {"link", "", "", false}, {"link", "javascript:alert(1)", "", false},
		{"link", "//example.org", "", false}, {"link", "/\\example.org", "", false}, {"link", "https://user@example.org", "", false},
	} {
		raw, err := common.Marshal([]map[string]any{{"content": "News", "publishDate": "2026-01-01T00:00:00Z", "popup": true, "popupAction": tc.action, "linkUrl": tc.link, "detailsContent": tc.body}})
		require.NoError(t, err)
		err = console_setting.ValidateAnnouncements(string(raw), nil)
		assert.Equal(t, tc.valid, err == nil, "%s %s: %v", tc.action, tc.link, err)
	}
}
