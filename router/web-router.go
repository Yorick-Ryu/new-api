package router

import (
	"bytes"
	"embed"
	"net"
	"net/http"
	"regexp"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
)

// WebAssets holds the embedded dashboard frontend assets.
type WebAssets struct {
	Skills    *service.AcademicSkillsStore
	BuildFS   embed.FS
	IndexPage []byte
}

// Build once from the analytics-injected index. Stylesheets in the head block
// first paint, so the regular application styles follow the inline hero.
func homeDocument(index, shell []byte) []byte {
	if len(shell) == 0 || !bytes.Contains(index, []byte("<body>")) {
		return nil
	}
	styles := regexp.MustCompile(`<link\b[^>]*\brel="stylesheet"[^>]*>`)
	links := styles.FindAll(index, -1)
	body := bytes.Join([][]byte{[]byte("<body>"), shell, bytes.Join(links, nil)}, nil)
	return bytes.Replace(styles.ReplaceAll(index, nil), []byte("<body>"), body, 1)
}

func useNativeHome(r *http.Request) bool {
	if r.URL.Path != "/" || (r.Method != http.MethodGet && r.Method != http.MethodHead) || !constant.Setup {
		return false
	}
	host := r.Host
	if name, _, err := net.SplitHostPort(host); err == nil {
		host = name
	}
	switch strings.ToLower(host) {
	case "www.beiapi.top", "beiapi.top", "www.beiapi.cn", "beiapi.cn", "newapi.tofly.app", "localhost", "127.0.0.1", "::1":
	default:
		return false
	}
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	return common.OptionMap["HomePageContent"] == "" && strings.TrimSpace(common.SystemName) == ""
}

func SetWebRouter(router *gin.Engine, assets WebAssets, pluginDispatcher gin.HandlerFunc) {
	frontendFS := common.EmbedFolder(assets.BuildFS, "web/dist")
	compress := gzip.Gzip(gzip.DefaultCompression)
	// Older builds have no shell and keep serving the regular application.
	shell, _ := assets.BuildFS.ReadFile("web/dist/home-shell.html")
	home := homeDocument(assets.IndexPage, shell)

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
			page := assets.IndexPage
			if home != nil && useNativeHome(c.Request) {
				page = home
			}
			c.Data(http.StatusOK, "text/html; charset=utf-8", page)
		},
	)
}
