package router

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/stretchr/testify/assert"
)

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
	assets := WebAssets{IndexPage: []byte("application"), HomePage: []byte("independent home")}
	assert.Equal(t, "independent home", string(assets.document(req)))
	assert.Equal(t, "application", string(assets.document(httptest.NewRequest(http.MethodGet, "https://newapi.tofly.app/plans", nil))))
	assert.Equal(t, "application", string((WebAssets{IndexPage: assets.IndexPage}).document(req)))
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
