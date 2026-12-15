package router

import (
	"embed"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
)

// WebAssets holds the embedded dashboard frontend assets.
type WebAssets struct {
	Skills    *service.AcademicSkillsStore
	BuildFS   embed.FS
	IndexPage []byte
	HomePage  []byte
}

func (assets WebAssets) document(req *http.Request) []byte {
	if len(assets.HomePage) > 0 && useNativeHome(req) {
		return assets.HomePage
	}
	return assets.IndexPage
}

func useNativeHome(r *http.Request) bool {
	if r.URL.Path != "/" || (r.Method != http.MethodGet && r.Method != http.MethodHead) || !constant.Setup {
		return false
	}
	common.OptionMapRWMutex.RLock()
	native := common.OptionMap["HomePageContent"] == "" && strings.TrimSpace(common.SystemName) == ""
	site, allowed := system_setting.SiteAddress, system_setting.SiteAllowedOrigins
	common.OptionMapRWMutex.RUnlock()
	if !native {
		return false
	}

	host := r.Host
	if name, _, err := net.SplitHostPort(host); err == nil {
		host = name
	}
	switch strings.ToLower(host) {
	case "localhost", "127.0.0.1", "::1":
		return true
	}

	// Match the configured business site, never the API address or an unrelated
	// brand that happens to share the same backend.
	origin, err := common.NormalizeOrigin(site)
	if err != nil {
		return false
	}
	main, err := url.Parse(origin)
	if err != nil {
		return false
	}
	requestOrigin, err := common.NormalizeOrigin(main.Scheme + "://" + r.Host)
	if err != nil {
		return false
	}
	if requestOrigin == origin {
		return true
	}
	// A www/apex alias must also be explicitly allowed, just as in isMainSite.
	alias, ok := strings.CutPrefix(main.Host, "www.")
	if !ok {
		alias = "www." + main.Host
	}
	if requestOrigin != main.Scheme+"://"+alias {
		return false
	}
	origins, err := system_setting.ParseSiteOrigins(allowed)
	return err == nil && slices.Contains(origins, requestOrigin)
}

func SetWebRouter(router *gin.Engine, assets WebAssets, pluginDispatcher gin.HandlerFunc) {
	frontendFS := common.EmbedFolder(assets.BuildFS, "web/dist")
	compress := gzip.Gzip(gzip.DefaultCompression)

	router.NoRoute(
		pluginDispatcher,
		middleware.RouteTag("web"),
		func(c *gin.Context) {
			// ServeFrontendFiles sends build files already compressed.
			if !frontendFS.Exists("/", c.Request.URL.Path) {
				compress(c)
			}
		},
		middleware.AccessTokenAudit(),
		middleware.GlobalWebRateLimit(frontendFS),
		middleware.Cache(),
		func(c *gin.Context) {
			if assets.Skills != nil && assets.Skills.ServeFile(c.Writer, c.Request) {
				c.Abort()
			}
		},
		middleware.ServeFrontendFiles(frontendFS),
		func(c *gin.Context) {
			if strings.HasPrefix(c.Request.RequestURI, "/v1") || strings.HasPrefix(c.Request.RequestURI, "/api") || strings.HasPrefix(c.Request.RequestURI, "/assets") {
				controller.RelayNotFound(c)
				return
			}
			c.Header("Cache-Control", "no-cache")
			c.Data(http.StatusOK, "text/html; charset=utf-8", assets.document(c.Request))
		},
	)
}
