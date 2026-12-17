package router

import (
	"compress/gzip"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/plugins"
	"github.com/QuantumNous/new-api/relay/helper"
	"github.com/gin-gonic/gin"
	"github.com/klauspost/compress/zstd"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/net/http/httpguts"
)

func TestListModelsSupportsOpenAIAndGeminiAuthentication(t *testing.T) {
	setupRelayRouterTestDB(t)

	user := model.User{
		Username: "models-user",
		Status:   common.UserStatusEnabled,
		Group:    "default",
		Quota:    100,
	}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{
		UserId:         user.Id,
		Key:            "modelstestkey",
		Status:         common.TokenStatusEnabled,
		ExpiredTime:    -1,
		UnlimitedQuota: true,
	}).Error)

	engine := gin.New()
	SetRelayRouter(engine)

	tests := []struct {
		name           string
		path           string
		headerName     string
		expectedObject string
		expectedField  string
	}{
		{
			name:           "OpenAI bearer token",
			path:           "/v1/models",
			headerName:     "Authorization",
			expectedObject: "list",
			expectedField:  "data",
		},
		{
			name:          "Gemini API key header",
			path:          "/v1/models",
			headerName:    "x-goog-api-key",
			expectedField: "models",
		},
		{
			name:          "Gemini API key query",
			path:          "/v1/models?key=modelstestkey",
			expectedField: "models",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodGet, test.path, nil)
			if test.headerName != "" {
				value := "modelstestkey"
				if test.headerName == "Authorization" {
					value = "Bearer " + value
				}
				request.Header.Set(test.headerName, value)
			}

			engine.ServeHTTP(recorder, request)

			require.Equal(t, http.StatusOK, recorder.Code)
			var payload map[string]any
			require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &payload))
			assert.Contains(t, payload, test.expectedField)
			assert.NotContains(t, payload, "error")
			if test.expectedObject != "" {
				assert.Equal(t, test.expectedObject, payload["object"])
			}
		})
	}
}

func TestGeminiRelayHandsLongRunningPredictionToPluginRoute(t *testing.T) {
	setupRelayRouterTestDB(t)
	require.NoError(t, i18n.Init())
	user := model.User{Username: "veo-user", Status: common.UserStatusEnabled, Group: "default", Quota: 100}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{UserId: user.Id, Key: "veotestkey", Status: common.TokenStatusEnabled, ExpiredTime: -1, UnlimitedQuota: true}).Error)

	engine := gin.New()
	SetRelayRouter(engine)
	source, err := plugins.Source("google")
	require.NoError(t, err)
	registry := jsplugin.NewRegistry()
	_, err = registry.RegisterFactory(source, jsplugin.Options{Key: "google"})
	require.NoError(t, err)
	// The plugin route authenticates as in production, then names itself.
	handlers := func(generation *jsplugin.RoutingGeneration, group jsplugin.RouteGroup) []gin.HandlerFunc {
		production := productionPluginRouteHandlers(generation, group)
		return []gin.HandlerFunc{production[0], production[1], production[2], func(c *gin.Context) {
			c.String(http.StatusOK, "plugin %s for user %d", group.Bindings[0].Plugin.Meta.Key, c.GetInt("id"))
		}}
	}
	require.NoError(t, registry.SetGenerationPreparer(newPluginGenerationBuilder(engine.Routes(), nil, handlers).prepare))
	require.Empty(t, registry.RoutingErrors())
	previousRegistry := defaultPluginDispatcher.registry
	defaultPluginDispatcher.registry = registry
	t.Cleanup(func() { defaultPluginDispatcher.registry = previousRegistry })
	engine.NoRoute(defaultPluginDispatcher.dispatch)

	for _, testCase := range []struct {
		method   string
		path     string
		toPlugin bool
	}{
		{method: http.MethodPost, path: "/v1beta/models/veo-3.1-generate-preview:predictLongRunning", toPlugin: true},
		{method: http.MethodGet, path: "/v1beta/models/veo-3.1-generate-preview/operations/task_sample", toPlugin: true},
		{method: http.MethodPost, path: "/v1beta/models/gemini-2.5-flash:generateContent"},
	} {
		t.Run(testCase.path, func(t *testing.T) {
			request := httptest.NewRequest(testCase.method, testCase.path, strings.NewReader(`{}`))
			request.Header.Set("x-goog-api-key", "veotestkey")
			recorder := httptest.NewRecorder()
			engine.ServeHTTP(recorder, request)

			if testCase.toPlugin {
				assert.Equal(t, fmt.Sprintf("plugin google for user %d", user.Id), recorder.Body.String())
				return
			}
			// The relay looks for a Gemini channel serving the model; there is none.
			assert.Equal(t, http.StatusNotFound, recorder.Code)
			assert.Contains(t, recorder.Body.String(), `"code":"model_not_found"`)
		})
	}
}

func setupRelayRouterTestDB(t *testing.T) {
	t.Helper()

	gin.SetMode(gin.TestMode)
	originalIsMasterNode := common.IsMasterNode
	originalRedisEnabled := common.RedisEnabled
	originalSQLitePath := common.SQLitePath
	originalMainDatabaseType := common.MainDatabaseType()
	originalLogDatabaseType := common.LogDatabaseType()
	originalSQLDSN, hadSQLDSN := os.LookupEnv("SQL_DSN")

	common.IsMasterNode = false
	common.RedisEnabled = false
	common.SQLitePath = fmt.Sprintf("file:%s?mode=memory&cache=shared", strings.ReplaceAll(t.Name(), "/", "_"))
	common.SetDatabaseTypes(common.DatabaseTypeSQLite, common.DatabaseTypeSQLite)
	require.NoError(t, os.Setenv("SQL_DSN", "local"))
	require.NoError(t, model.InitDB())
	model.LOG_DB = model.DB
	require.NoError(t, model.DB.AutoMigrate(&model.User{}, &model.Token{}, &model.Ability{}))

	t.Cleanup(func() {
		if sqlDB, err := model.DB.DB(); err == nil {
			_ = sqlDB.Close()
		}
		common.IsMasterNode = originalIsMasterNode
		common.RedisEnabled = originalRedisEnabled
		common.SQLitePath = originalSQLitePath
		common.SetDatabaseTypes(originalMainDatabaseType, originalLogDatabaseType)
		if hadSQLDSN {
			require.NoError(t, os.Setenv("SQL_DSN", originalSQLDSN))
		} else {
			require.NoError(t, os.Unsetenv("SQL_DSN"))
		}
	})
}

func TestResponsesHTTPCompression(t *testing.T) {
	const (
		input       = `{"model":"` + relayTestModel + `","input":"hello"}`
		streamInput = `{"model":"` + relayTestModel + `","input":"hello","stream":true}`
		reply       = `{"id":"resp_1","object":"response","output":[],"usage":{"input_tokens":2,"output_tokens":1,"total_tokens":3}}`
		compact     = `{"id":"resp_1","object":"response.compaction","output":[],"usage":{"input_tokens":2,"output_tokens":1,"total_tokens":3}}`
		first       = "event: response.created\ndata: " + `{"type":"response.created","response":{"id":"resp_1"}}` + "\n\n"
		last        = "event: response.completed\ndata: " + `{"type":"response.completed","response":` + reply + `}` + "\n\n"
	)
	h := newRelayHarness(t)
	h.install(t, h.newChannel(constant.ChannelTypeOpenAI, "sk-upstream"))
	client := &http.Client{Transport: &http.Transport{DisableCompression: true}, Timeout: 5 * time.Second}
	defer client.CloseIdleConnections()
	for _, tc := range []struct {
		name, path, body, accept, encoding, want string
	}{
		{"Codex SSE", "/v1/responses", streamInput, "zstd,gzip", "zstd", last},
		{"gzip SSE", "/v1/responses", streamInput, "gzip", "gzip", last},
		{"JSON", "/v1/responses", input, "gzip, zstd", "zstd", reply},
		{"compact", "/v1/responses/compact", input, "zstd;q=0.5, gzip", "gzip", compact},
		{"no header", "/v1/responses", input, "", "", reply},
		{"declined", "/v1/responses/compact", input, "zstd;q=0, gzip;q=0", "", compact},
		{"no acceptable coding", "/v1/responses", input, "br, identity;q=0", "", ""},
		{"other route", "/v1/chat/completions", relayTestBody, "zstd,gzip", "", chatReply},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h.upstream.reset()
			defer h.waitIdle(t)
			// Also unblock the upstream if the client fails before reading the event.
			release, sendLast := context.WithCancel(t.Context())
			defer sendLast()
			h.upstream.respond = func(w http.ResponseWriter, _ int, _ capturedRequest) {
				if tc.body == streamInput {
					w.Header().Set("Content-Type", "text/event-stream")
					_, _ = io.WriteString(w, first)
					w.(http.Flusher).Flush()
					<-release.Done()
				} else {
					w.Header().Set("Content-Type", "application/json; charset=utf-8")
					w.Header().Set("Vary", "Origin")
					w.Header().Set("ETag", `"original"`)
				}
				_, _ = io.WriteString(w, tc.want)
			}

			req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, h.gateway.URL+tc.path, strings.NewReader(tc.body))
			require.NoError(t, err)
			req.Header.Set("Authorization", "Bearer "+relayTestToken)
			req.Header.Set("Content-Type", "application/json")
			if tc.accept != "" {
				req.Header.Set("Accept-Encoding", tc.accept)
			}
			res, err := client.Do(req)
			require.NoError(t, err)
			defer res.Body.Close()
			if tc.want == "" {
				require.Equal(t, http.StatusNotAcceptable, res.StatusCode)
				assert.Empty(t, h.upstream.captured(), "reject before starting generation")
				return
			}
			require.Equal(t, http.StatusOK, res.StatusCode)
			require.Equal(t, tc.encoding, res.Header.Get("Content-Encoding"))
			if tc.path != "/v1/chat/completions" {
				assert.True(t, httpguts.HeaderValuesContainsToken(res.Header.Values("Vary"), "Accept-Encoding"))
			}
			if tc.body != streamInput {
				assert.True(t, httpguts.HeaderValuesContainsToken(res.Header.Values("Vary"), "Origin"))
				if tc.encoding != "" {
					assert.Empty(t, res.Header.Get("Content-Length"))
					assert.Equal(t, `W/"original"`, res.Header.Get("ETag"))
				}
			}
			var reader io.Reader = res.Body
			switch tc.encoding {
			case "gzip":
				decoder, err := gzip.NewReader(reader)
				require.NoError(t, err)
				defer decoder.Close()
				reader = decoder
			case "zstd":
				decoder, err := zstd.NewReader(reader, zstd.WithDecoderConcurrency(1))
				require.NoError(t, err)
				defer decoder.Close()
				reader = decoder
			}
			if tc.body == streamInput {
				// The upstream cannot finish until the first event has decoded.
				assert.Equal(t, "no", res.Header.Get("X-Accel-Buffering"))
				buf := make([]byte, len(first))
				_, err := io.ReadFull(reader, buf)
				require.NoError(t, err)
				require.Equal(t, first, string(buf))
				sendLast()
			}
			body, err := io.ReadAll(reader)
			require.NoError(t, err)
			assert.Equal(t, tc.want, string(body))
		})
	}
}

type failedResponsesWriter struct{ *httptest.ResponseRecorder }

func (w failedResponsesWriter) Write([]byte) (int, error) { return 0, io.ErrClosedPipe }

func TestResponsesCompressionFlushFailure(t *testing.T) {
	for _, encoding := range []string{"zstd", "gzip"} {
		t.Run(encoding, func(t *testing.T) {
			engine := gin.New()
			var pingErr error
			engine.POST("/v1/responses", middleware.CompressResponses(), func(c *gin.Context) {
				helper.SetEventStreamHeaders(c)
				pingErr = helper.PingData(c)
			})
			req := httptest.NewRequest(http.MethodPost, "/v1/responses", nil)
			req.Header.Set("Accept-Encoding", encoding)
			engine.ServeHTTP(failedResponsesWriter{httptest.NewRecorder()}, req)
			require.ErrorIs(t, pingErr, io.ErrClosedPipe)
		})
	}
}

func TestResponsesCompressionBypass(t *testing.T) {
	for _, tc := range []struct {
		name                                string
		status                              int
		contentType, encoding, cacheControl string
	}{
		{"already encoded", 200, "application/json", "br", ""},
		{"no transform", 200, "application/json", "", "private, no-transform"},
		{"binary", 200, "application/octet-stream", "", ""},
		{"range", 206, "application/json", "", ""},
		{"error", 429, "application/json", "", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			engine := gin.New()
			engine.POST("/v1/responses", middleware.CompressResponses(), func(c *gin.Context) {
				c.Header("Content-Type", tc.contentType)
				c.Header("Content-Encoding", tc.encoding)
				c.Header("Cache-Control", tc.cacheControl)
				c.Header("Content-Length", "2")
				c.Status(tc.status)
				c.Writer.WriteHeaderNow()
				_, err := c.Writer.WriteString("{}")
				require.NoError(t, err)
			})
			req := httptest.NewRequest(http.MethodPost, "/v1/responses", nil)
			req.Header.Set("Accept-Encoding", "zstd,gzip")
			rec := httptest.NewRecorder()
			engine.ServeHTTP(rec, req)
			assert.Equal(t, tc.status, rec.Code)
			assert.Equal(t, tc.encoding, rec.Result().Header.Get("Content-Encoding"))
			assert.Equal(t, int64(2), rec.Result().ContentLength)
			assert.Equal(t, "{}", rec.Body.String())
		})
	}
}
