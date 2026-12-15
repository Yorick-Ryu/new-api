package router

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestHomeDocumentPaintsBeforeExternalStyles(t *testing.T) {
	index := []byte(`<html><head><script defer src="/app.js"></script><link rel="icon" href="/logo.svg"><link href="/a.css" rel="stylesheet"><link rel="stylesheet" href="/b.css"></head><body><div id="root"></div></body></html>`)
	shell := []byte(`<style>h1{color:blue}</style><h1>小北科研API</h1>`)
	page := string(homeDocument(index, shell))
	require.Contains(t, page, string(shell))
	for _, url := range []string{"/app.js", "/logo.svg", "/a.css", "/b.css"} {
		assert.Equal(t, 1, strings.Count(page, url))
	}
	assert.Less(t, strings.Index(page, "</h1>"), strings.Index(page, "/a.css"))
	assert.Less(t, strings.Index(page, "/a.css"), strings.Index(page, "/b.css"))
	assert.Less(t, strings.Index(page, "/b.css"), strings.Index(page, `id="root"`))
	assert.NotContains(t, string(index), "小北科研API")
	assert.Nil(t, homeDocument(index, nil))
}

func TestNativeHomeEligibility(t *testing.T) {
	site, allowed := system_setting.SiteAddress, system_setting.SiteAllowedOrigins
	originalSetup, originalName, originalOptions := constant.Setup, common.SystemName, common.OptionMap
	t.Cleanup(func() {
		system_setting.SiteAddress, system_setting.SiteAllowedOrigins = site, allowed
		constant.Setup, common.SystemName, common.OptionMap = originalSetup, originalName, originalOptions
	})
	constant.Setup, common.SystemName, common.OptionMap = true, "", map[string]string{}
	system_setting.SiteAddress = "https://beiapi.top/"
	system_setting.SiteAllowedOrigins = "https://www.beiapi.top,https://www.novapi.cn"
	for _, tc := range []struct {
		url  string
		want bool
	}{
		{"https://www.beiapi.top/?aff=demo", true},
		{"https://beiapi.top/", true},
		{"https://newapi.tofly.app/", false},
		{"https://beiapi.top:8443/", false},
		{"https://newapi.tofly.app/plans", false},
		{"https://api.tofly.app/", false},
		{"http://127.0.0.1:3001/", true},
		{"https://www.beiapi.top/sign-in", false},
		{"https://www.beiapi.top/dashboard/overview", false},
		{"https://www.beiapi.top/plans", false},
		{"https://www.novapi.cn/", false},
		{"https://www.dianapi.cn/", false},
	} {
		assert.Equal(t, tc.want, useNativeHome(httptest.NewRequest(http.MethodGet, tc.url, nil)), tc.url)
	}
	system_setting.SiteAddress = "https://newapi.tofly.app"
	req := httptest.NewRequest(http.MethodGet, "https://newapi.tofly.app:443/?aff=demo", nil)
	assert.True(t, useNativeHome(req))
	assert.False(t, useNativeHome(httptest.NewRequest(http.MethodGet, "https://newapi.tofly.app/plans", nil)))
	assert.False(t, useNativeHome(httptest.NewRequest(http.MethodGet, "https://www.newapi.tofly.app/", nil)))
	assert.False(t, useNativeHome(httptest.NewRequest(http.MethodGet, "https://www.beiapi.top/", nil)))
	system_setting.SiteAddress = ""
	assert.False(t, useNativeHome(req))
	system_setting.SiteAddress = "https://newapi.tofly.app"
	common.OptionMap["HomePageContent"] = "https://example.org/custom"
	assert.False(t, useNativeHome(req))
	common.OptionMap["HomePageContent"] = ""
	common.SystemName = "Another site"
	assert.False(t, useNativeHome(req))
	common.SystemName = ""
	constant.Setup = false
	assert.False(t, useNativeHome(req))
}
