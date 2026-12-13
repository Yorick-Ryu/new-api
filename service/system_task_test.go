package service

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// withSystemTaskRegistry swaps the package registry for the given handlers for
// the duration of a test and restores the original registry afterward.
func withSystemTaskRegistry(t *testing.T, handlers ...SystemTaskHandler) {
	t.Helper()
	systemTaskHandlersMu.Lock()
	saved := systemTaskHandlers
	systemTaskHandlers = map[string]SystemTaskHandler{}
	for _, h := range handlers {
		systemTaskHandlers[h.Type()] = h
	}
	systemTaskHandlersMu.Unlock()
	t.Cleanup(func() {
		systemTaskHandlersMu.Lock()
		systemTaskHandlers = saved
		systemTaskHandlersMu.Unlock()
	})
}

type stubScheduledHandler struct {
	taskType string
	enabled  bool
	interval time.Duration
	onRun    func(ctx context.Context, task *model.SystemTask, runnerID string)
}

type stubSystemTaskRunResult struct {
	taskID   string
	taskType string
	err      error
}

func (h *stubScheduledHandler) Type() string { return h.taskType }

func (h *stubScheduledHandler) Run(ctx context.Context, task *model.SystemTask, runnerID string) {
	if h.onRun != nil {
		h.onRun(ctx, task, runnerID)
	}
}

func (h *stubScheduledHandler) Enabled() bool           { return h.enabled }
func (h *stubScheduledHandler) Interval() time.Duration { return h.interval }
func (h *stubScheduledHandler) NewPayload() any         { return nil }

func countSystemTasks(t *testing.T, taskType string) int64 {
	t.Helper()
	var count int64
	require.NoError(t, model.DB.Model(&model.SystemTask{}).Where("type = ?", taskType).Count(&count).Error)
	return count
}

func TestSystemTaskSchedulerCreatesWhenDueAndDedups(t *testing.T) {
	truncate(t)

	handler := &stubScheduledHandler{taskType: "test_scheduled", enabled: true, interval: time.Minute}
	withSystemTaskRegistry(t, handler)

	runSystemTaskScheduler()
	require.Equal(t, int64(1), countSystemTasks(t, handler.taskType))

	// An active (pending) row already exists, so a second pass must not create
	// another row.
	runSystemTaskScheduler()
	require.Equal(t, int64(1), countSystemTasks(t, handler.taskType))

	// Finish the run; with a fresh updated_at the next run is not due yet.
	latest, err := model.GetLatestSystemTask(handler.taskType)
	require.NoError(t, err)
	require.NotNil(t, latest)
	_, claimed, err := model.ClaimSystemTask(latest.ID, handler.taskType, "runner-a", common.GetTimestamp()+60)
	require.NoError(t, err)
	require.True(t, claimed)
	require.NoError(t, model.FinishSystemTask(latest.TaskID, "runner-a", model.SystemTaskStatusSucceeded, nil, ""))

	runSystemTaskScheduler()
	require.Equal(t, int64(1), countSystemTasks(t, handler.taskType))

	// Backdate the finished row beyond the interval -> the job becomes due again.
	require.NoError(t, model.DB.Model(&model.SystemTask{}).
		Where("task_id = ?", latest.TaskID).
		Update("updated_at", common.GetTimestamp()-120).Error)

	runSystemTaskScheduler()
	require.Equal(t, int64(2), countSystemTasks(t, handler.taskType))
}

func TestSystemTaskSchedulerSkipsDisabled(t *testing.T) {
	truncate(t)

	handler := &stubScheduledHandler{taskType: "test_disabled", enabled: false, interval: time.Minute}
	withSystemTaskRegistry(t, handler)

	runSystemTaskScheduler()
	assert.Equal(t, int64(0), countSystemTasks(t, handler.taskType))
}

func TestSystemTaskClaimPassDispatchesByType(t *testing.T) {
	truncate(t)

	ran := make(chan stubSystemTaskRunResult, 1)
	handler := &stubScheduledHandler{
		taskType: "test_dispatch",
		enabled:  true,
		interval: time.Minute,
		onRun: func(_ context.Context, task *model.SystemTask, runnerID string) {
			ran <- stubSystemTaskRunResult{
				taskType: task.Type,
				err:      model.FinishSystemTask(task.TaskID, runnerID, model.SystemTaskStatusSucceeded, nil, ""),
			}
		},
	}
	withSystemTaskRegistry(t, handler)

	_, err := model.CreateSystemTask(handler.taskType, nil, nil)
	require.NoError(t, err)

	runSystemTaskClaimPass("runner-dispatch")

	select {
	case got := <-ran:
		require.NoError(t, got.err)
		assert.Equal(t, handler.taskType, got.taskType)
	case <-time.After(2 * time.Second):
		t.Fatal("claimed task was not dispatched to its handler")
	}

	require.Eventually(t, func() bool {
		latest, err := model.GetLatestSystemTask(handler.taskType)
		return err == nil && latest != nil && latest.Status == model.SystemTaskStatusSucceeded
	}, 2*time.Second, 20*time.Millisecond)
}

func TestSystemTaskClaimPassDispatchesEarliestPendingByType(t *testing.T) {
	truncate(t)

	ran := make(chan stubSystemTaskRunResult, 2)
	handlerA := &stubScheduledHandler{
		taskType: "test_dispatch_a",
		enabled:  true,
		interval: time.Minute,
		onRun: func(_ context.Context, task *model.SystemTask, runnerID string) {
			ran <- stubSystemTaskRunResult{
				taskID: task.TaskID,
				err:    model.FinishSystemTask(task.TaskID, runnerID, model.SystemTaskStatusSucceeded, nil, ""),
			}
		},
	}
	handlerB := &stubScheduledHandler{
		taskType: "test_dispatch_b",
		enabled:  true,
		interval: time.Minute,
		onRun: func(_ context.Context, task *model.SystemTask, runnerID string) {
			ran <- stubSystemTaskRunResult{
				taskID: task.TaskID,
				err:    model.FinishSystemTask(task.TaskID, runnerID, model.SystemTaskStatusSucceeded, nil, ""),
			}
		},
	}
	withSystemTaskRegistry(t, handlerA, handlerB)

	firstA, err := model.CreateSystemTask(handlerA.taskType, nil, nil)
	require.NoError(t, err)
	secondTaskID, err := model.GenerateSystemTaskID()
	require.NoError(t, err)
	secondA := &model.SystemTask{
		TaskID: secondTaskID,
		Type:   handlerA.taskType,
		Status: model.SystemTaskStatusPending,
	}
	require.NoError(t, model.DB.Create(secondA).Error)
	firstB, err := model.CreateSystemTask(handlerB.taskType, nil, nil)
	require.NoError(t, err)

	runSystemTaskClaimPass("runner-dispatch")

	got := map[string]bool{}
	for range 2 {
		select {
		case result := <-ran:
			require.NoError(t, result.err)
			got[result.taskID] = true
		case <-time.After(2 * time.Second):
			t.Fatal("claimed tasks were not dispatched to their handlers")
		}
	}

	assert.True(t, got[firstA.TaskID])
	assert.True(t, got[firstB.TaskID])
	assert.False(t, got[secondA.TaskID])

	require.Eventually(t, func() bool {
		reloaded, err := model.GetSystemTaskByTaskID(secondA.TaskID)
		return err == nil && reloaded != nil && reloaded.Status == model.SystemTaskStatusPending
	}, 2*time.Second, 20*time.Millisecond)
}

func TestEnqueueSystemTaskReportsCreatedAndExistingActive(t *testing.T) {
	truncate(t)

	first, created, err := EnqueueSystemTask("test_enqueue", map[string]bool{"manual": true})
	require.NoError(t, err)
	require.True(t, created)
	require.NotNil(t, first)

	existing, created, err := EnqueueSystemTask("test_enqueue", nil)
	require.NoError(t, err)
	require.False(t, created)
	require.NotNil(t, existing)
	assert.Equal(t, first.TaskID, existing.TaskID)

	_, claimed, err := model.ClaimSystemTask(first.ID, first.Type, "runner-a", common.GetTimestamp()+60)
	require.NoError(t, err)
	require.True(t, claimed)
	require.NoError(t, model.FinishSystemTask(first.TaskID, "runner-a", model.SystemTaskStatusSucceeded, nil, ""))

	second, created, err := EnqueueSystemTask("test_enqueue", nil)
	require.NoError(t, err)
	require.True(t, created)
	require.NotNil(t, second)
	assert.NotEqual(t, first.TaskID, second.TaskID)
}

func TestAcademicSkillsSnapshot(t *testing.T) {
	const ranking = `{"metadata":{"generated_at":"2026-12-12T16:58:30Z","total":1},"items":[{"repo":"org/kit","rank":1,"stars":100,"url":"https://github.com/org/kit","category":{"id":"test","en":"Test","zh":"测试"},"trend":{"id":"test","en":"Test","zh":"测试"},"agents":[],"topics":[]}]}`
	const history = `{"metadata":{},"series":{"org/kit":[{"date":"2026-12-12","stars":100}]}}`
	build := fstest.MapFS{
		"web/dist/skills-data/rankings.json": {Data: []byte(ranking)},
		"web/dist/skills-data/history.json":  {Data: []byte(history)},
	}
	name := filepath.Join(t.TempDir(), "skills.json")
	store := NewAcademicSkillsStore(build, name)
	remoteRanking := strings.ReplaceAll(ranking, "2026-12-12", "2026-12-13")
	remoteHistory := history
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/rankings.json":
			_, _ = w.Write([]byte(remoteRanking))
		case "/history.js":
			_, _ = w.Write([]byte("window.ACADEMIC_SKILLS_HISTORY = " + remoteHistory + ";"))
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()
	store.baseURL = server.URL + "/"
	_, err := store.Sync(t.Context())
	require.Error(t, err, "mismatched history must not replace the embedded snapshot")
	assert.NoFileExists(t, name)
	remoteHistory = strings.ReplaceAll(history, "2026-12-12", "2026-12-13")
	result, err := store.Sync(t.Context())
	require.NoError(t, err)
	assert.True(t, result.Updated)
	assert.Equal(t, 1, result.Repos)
	result, err = store.Sync(t.Context())
	require.NoError(t, err)
	assert.False(t, result.Updated)
	remoteRanking = ranking
	_, err = store.Sync(t.Context())
	require.Error(t, err, "reject rollback")
	remoteRanking = strings.ReplaceAll(ranking, "2026-12-12", "2026-12-14")
	remoteHistory = history + ";alert(1)"
	_, err = store.Sync(t.Context())
	require.Error(t, err, "reject executable payload")
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err = store.Sync(ctx)
	require.ErrorIs(t, err, context.Canceled)
	reloaded := NewAcademicSkillsStore(build, name)
	for _, path := range []string{"/skills-data/rankings.json", "/skills-data/history.json"} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, path, nil)
		require.True(t, reloaded.ServeFile(rec, req))
		assert.Equal(t, http.StatusOK, rec.Code)
		assert.Contains(t, rec.Body.String(), "2026-12-13")
		assert.Contains(t, rec.Body.String(), "synced_at")
		assert.Contains(t, rec.Body.String(), "upstream_url")
		assert.Contains(t, rec.Header().Get("Cache-Control"), "no-cache")
		req.Header.Set("If-None-Match", rec.Header().Get("ETag"))
		cached := httptest.NewRecorder()
		require.True(t, reloaded.ServeFile(cached, req))
		assert.Equal(t, http.StatusNotModified, cached.Code)
	}
	assert.False(t, reloaded.ServeFile(httptest.NewRecorder(), httptest.NewRequest("GET", "/skills-data/featured.json", nil)))
	require.NoError(t, os.WriteFile(name, []byte("{"), 0600))
	rec := httptest.NewRecorder()
	require.True(t, NewAcademicSkillsStore(build, name).ServeFile(rec, httptest.NewRequest("GET", "/skills-data/rankings.json", nil)))
	assert.JSONEq(t, ranking, rec.Body.String())
}

type dailyTaskStub struct{ stubScheduledHandler }

func (dailyTaskStub) ScheduledAt(now time.Time) time.Time {
	return time.Date(now.Year(), now.Month(), now.Day(), 2, 0, 0, 0, now.Location())
}

func TestSystemTaskDailySchedule(t *testing.T) {
	handler := &dailyTaskStub{}
	due := time.Date(2026, 12, 14, 2, 0, 0, 0, time.UTC)
	assert.False(t, systemTaskDue(handler, nil, due.Add(-time.Second)))
	assert.True(t, systemTaskDue(handler, nil, due))
	previous := &model.SystemTask{CreatedAt: due.Add(-time.Hour).Unix(), Status: model.SystemTaskStatusSucceeded}
	assert.True(t, systemTaskDue(handler, previous, due.Add(time.Hour)), "catch up after downtime")
	previous.Status = model.SystemTaskStatusRunning
	assert.False(t, systemTaskDue(handler, previous, due))
	previous.CreatedAt = due.Add(time.Minute).Unix()
	previous.Status = model.SystemTaskStatusFailed
	assert.False(t, systemTaskDue(handler, previous, due.Add(3*time.Hour)), "no automatic retries that day")
	assert.True(t, systemTaskDue(handler, previous, due.Add(24*time.Hour)), "late starts must not shift the next run")
}
