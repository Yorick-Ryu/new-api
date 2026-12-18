package service

import (
	"encoding/json"
	"strings"
	"sync/atomic"
	"testing"
	"testing/synctest"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestSavedCodexProfileDeclaresCustomModelWithoutResponsesMetadata(t *testing.T) {
	common.OptionMapRWMutex.Lock()
	options := common.OptionMap
	common.OptionMap = map[string]string{CodexModelProfilesOptionKey: `{"gemini-configured":{"priority":1000,"context_window":262144},"unavailable":{"priority":0}}`}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.OptionMapRWMutex.Lock()
		common.OptionMap = options
		common.OptionMapRWMutex.Unlock()
	})
	available := []dto.OpenAIModels{
		{Id: "gpt-6-astra"},
		{Id: "gemini-configured", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeGemini}},
		{Id: "responses-unconfigured", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAIResponse}},
	}
	for _, build := range []func([]dto.OpenAIModels, []string) ([]byte, string, error){BuildCodexModelCatalog, BuildCodexSetupModelCatalog} {
		body, _, err := build(available, nil)
		require.NoError(t, err)
		var catalog struct {
			Models []struct {
				Slug          string `json:"slug"`
				ContextWindow int    `json:"context_window"`
			} `json:"models"`
		}
		require.NoError(t, common.Unmarshal(body, &catalog))
		require.Len(t, catalog.Models, 2)
		assert.Equal(t, "gpt-6-astra", catalog.Models[0].Slug)
		assert.Equal(t, "gemini-configured", catalog.Models[1].Slug)
		assert.Equal(t, 262144, catalog.Models[1].ContextWindow)
	}
}

func TestCodexProfilePreservesUpstreamInputModalities(t *testing.T) {
	common.OptionMapRWMutex.Lock()
	options := common.OptionMap
	common.OptionMap = map[string]string{}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.OptionMapRWMutex.Lock()
		common.OptionMap = options
		common.OptionMapRWMutex.Unlock()
	})
	for _, tc := range []struct {
		name       string
		modalities string
		valid      bool
	}{
		{"audio", `["text","image","audio"]`, true},
		{"future modality", `["text","video"]`, true},
		{"empty list", `[]`, false},
		{"invalid type", `["text",42]`, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			raw := `{"upstream-model":{"priority":1,"input_modalities":` + tc.modalities + `}}`
			err := ValidateCodexModelProfiles(raw)
			if !tc.valid {
				require.Error(t, err)
				return
			}
			require.NoError(t, err)
			common.OptionMapRWMutex.Lock()
			common.OptionMap[CodexModelProfilesOptionKey] = raw
			common.OptionMapRWMutex.Unlock()
			body, _, err := BuildCodexModelCatalog([]dto.OpenAIModels{{Id: "upstream-model"}}, nil)
			require.NoError(t, err)
			var catalog struct {
				Models []map[string]json.RawMessage `json:"models"`
			}
			require.NoError(t, common.Unmarshal(body, &catalog))
			require.Len(t, catalog.Models, 1)
			assert.JSONEq(t, tc.modalities, string(catalog.Models[0]["input_modalities"]))
		})
	}
}

func TestCodexProfilePromptOverridePreservesPersistentEffort(t *testing.T) {
	common.OptionMapRWMutex.Lock()
	options := common.OptionMap
	common.OptionMap = map[string]string{
		CodexOfficialModelProfilesOptionKey: `{"profiles":{"gpt-6.3-astra":{
			"priority":1,"input_modalities":["text","image","audio"],
			"default_reasoning_level":"low",
			"supported_reasoning_levels":[{"effort":"low"},{"effort":"persistent"}],
			"model_messages":{"instructions_template":"original"}
		}}}`,
	}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.OptionMapRWMutex.Lock()
		common.OptionMap = options
		common.OptionMapRWMutex.Unlock()
	})

	const override = `{"gpt-6.3-astra":{"model_messages":{"instructions_template":"updated"}}}`
	require.NoError(t, ValidateCodexModelProfiles(override))
	common.OptionMapRWMutex.Lock()
	common.OptionMap[CodexModelProfilesOptionKey] = override
	common.OptionMapRWMutex.Unlock()
	body, _, err := BuildCodexModelCatalog([]dto.OpenAIModels{{Id: "gpt-6.3-astra"}}, nil)
	require.NoError(t, err)
	var catalog struct {
		Models []map[string]json.RawMessage `json:"models"`
	}
	require.NoError(t, common.Unmarshal(body, &catalog))
	require.Len(t, catalog.Models, 1)
	entry := catalog.Models[0]
	assert.JSONEq(t, `{"instructions_template":"updated"}`, string(entry["model_messages"]))
	assert.JSONEq(t, `[{"effort":"low"},{"effort":"persistent"}]`, string(entry["supported_reasoning_levels"]))
	assert.JSONEq(t, `"low"`, string(entry["default_reasoning_level"]))
	for _, invalid := range []string{"persistent", "unknown"} {
		raw := `{"gpt-6.3-astra":{"supported_reasoning_levels":[{"effort":"low"},{"effort":"persistent"},{"effort":"` + invalid + `"}]}}`
		assert.ErrorContains(t, ValidateCodexModelProfiles(raw), "invalid or duplicate reasoning effort")
	}
}

func TestCodexCatalogPreservesCapabilitiesWithoutAddingModels(t *testing.T) {
	body, _, err := BuildCodexModelCatalog([]dto.OpenAIModels{{Id: "gpt-6-astra"}}, nil)
	require.NoError(t, err)
	var catalog struct {
		Models []map[string]json.RawMessage `json:"models"`
	}
	require.NoError(t, common.Unmarshal(body, &catalog))
	require.Len(t, catalog.Models, 1)
	entry := catalog.Models[0]
	assert.JSONEq(t, `"gpt-6-astra"`, string(entry["slug"]))
	assert.JSONEq(t, `"list"`, string(entry["visibility"]))
	assert.JSONEq(t, `true`, string(entry["supported_in_api"]))
	assert.JSONEq(t, `272000`, string(entry["context_window"]))
	assert.Contains(t, string(entry["supported_reasoning_levels"]), `"ultra"`)
	assert.NotEmpty(t, entry["model_messages"])
	// This protects opaque tool flags and instructions during serialization,
	// not only the visible model name.
	profiles, err := codexCatalogProfiles()
	require.NoError(t, err)
	for key, value := range profiles["gpt-6-astra"] {
		if key == "base_instructions" {
			assert.NotContains(t, entry, key)
			continue
		}
		assert.JSONEq(t, string(value), string(entry[key]), "capability %s", key)
	}
}

func TestCodexCatalogEmitsOneInstructionSource(t *testing.T) {
	common.OptionMapRWMutex.Lock()
	options := common.OptionMap
	common.OptionMap = map[string]string{}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.OptionMapRWMutex.Lock()
		common.OptionMap = options
		common.OptionMapRWMutex.Unlock()
	})
	for _, tc := range []struct {
		name, override, messages string
	}{
		{"canonical wins", `{"base_instructions":"old","model_messages":{"instructions_template":"new","opaque":{"keep":true}}}`, `{"instructions_template":"new","opaque":{"keep":true}}`},
		{"empty canonical stays empty", `{"base_instructions":"old","model_messages":{"instructions_template":""}}`, `{"instructions_template":""}`},
		{"legacy only", `{"base_instructions":"saved instructions"}`, `{"instructions_template":"saved instructions"}`},
		{"null messages", `{"base_instructions":"saved instructions","model_messages":null}`, `{"instructions_template":"saved instructions"}`},
		{"missing template", `{"base_instructions":"saved instructions","model_messages":{"opaque":{"keep":true}}}`, `{"instructions_template":"saved instructions","opaque":{"keep":true}}`},
		{"null template", `{"base_instructions":"saved instructions","model_messages":{"instructions_template":null,"opaque":{"keep":true}}}`, `{"instructions_template":"saved instructions","opaque":{"keep":true}}`},
		{"custom fallback", `{}`, `{"instructions_template":"You are a coding assistant. Help the user complete their task."}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			common.OptionMapRWMutex.Lock()
			common.OptionMap[CodexModelProfilesOptionKey] = `{"catalog-custom":` + tc.override + `}`
			common.OptionMapRWMutex.Unlock()
			for _, build := range []func([]dto.OpenAIModels, []string) ([]byte, string, error){BuildCodexModelCatalog, BuildCodexSetupModelCatalog} {
				body, _, err := build([]dto.OpenAIModels{{Id: "catalog-custom"}}, nil)
				require.NoError(t, err)
				var catalog struct {
					Models []map[string]json.RawMessage `json:"models"`
				}
				require.NoError(t, common.Unmarshal(body, &catalog))
				require.Len(t, catalog.Models, 1)
				entry := catalog.Models[0]
				assert.NotContains(t, entry, "base_instructions")
				assert.JSONEq(t, tc.messages, string(entry["model_messages"]))
			}
		})
	}
}

func TestCodexCatalogExcludesUnconfiguredModelsRegardlessOfEndpoints(t *testing.T) {
	body, _, err := BuildCodexModelCatalog([]dto.OpenAIModels{
		{Id: "gpt-6-astra"}, {Id: "gpt-6-astra"},
		{Id: "gpt-6-astra-openai-compact"}, {Id: "gpt-*"},
		{Id: "custom-chat", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAI}},
		{Id: "custom-image", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAIResponse, constant.EndpointTypeImageGeneration}},
		{Id: "custom-responses", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAIResponse}},
	}, nil)
	require.NoError(t, err)
	var catalog struct {
		Models []struct {
			Slug string `json:"slug"`
		} `json:"models"`
	}
	require.NoError(t, common.Unmarshal(body, &catalog))
	require.Len(t, catalog.Models, 1)
	assert.Equal(t, "gpt-6-astra", catalog.Models[0].Slug)
}

func TestCodexCatalogETagDependsOnEffectiveModels(t *testing.T) {
	one, first, err := BuildCodexModelCatalog([]dto.OpenAIModels{{Id: "gpt-6-astra"}, {Id: "gpt-5.6-sol"}}, nil)
	require.NoError(t, err)
	two, reordered, err := BuildCodexModelCatalog([]dto.OpenAIModels{{Id: "gpt-5.6-sol"}, {Id: "gpt-6-astra"}}, nil)
	require.NoError(t, err)
	assert.Equal(t, one, two)
	assert.Equal(t, first, reordered)
	assert.True(t, strings.HasPrefix(first, `W/"`))
	_, removed, err := BuildCodexModelCatalog([]dto.OpenAIModels{{Id: "gpt-5.6-sol"}}, nil)
	require.NoError(t, err)
	assert.NotEqual(t, first, removed)
	empty, _, err := BuildCodexModelCatalog(nil, nil)
	require.NoError(t, err)
	assert.JSONEq(t, `{"models":[]}`, string(empty))
}

func TestCodexCatalogUsesSavedDisplayOrderWithoutAddingUnavailableModels(t *testing.T) {
	available := []dto.OpenAIModels{
		{Id: "gpt-5.5"},
		{Id: "gpt-6-luna", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAIResponse}},
		{Id: "custom-responses", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAIResponse}},
		{Id: "gpt-5.6-luna"},
		{Id: "gpt-6-sol", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAIResponse}},
		{Id: "gpt-5.6-terra"},
		{Id: "gpt-6-astra"},
		{Id: "gpt-5.6-sol"},
	}
	displayOrder := []string{
		"gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-5.6-sol",
		"gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.5", "unavailable-model",
	}
	body, etag, err := BuildCodexModelCatalog(available, displayOrder)
	require.NoError(t, err)
	var catalog struct {
		Models []struct {
			Slug     string `json:"slug"`
			Priority int    `json:"priority"`
		} `json:"models"`
	}
	require.NoError(t, common.Unmarshal(body, &catalog))
	names := make([]string, 0, len(catalog.Models))
	for i, entry := range catalog.Models {
		names = append(names, entry.Slug)
		if i > 0 {
			assert.Less(t, catalog.Models[i-1].Priority, entry.Priority, "clients also sort by priority")
		}
	}
	assert.Equal(t, []string{
		"gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-5.6-sol",
		"gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.5",
	}, names)
	for left, right := 0, len(available)-1; left < right; left, right = left+1, right-1 {
		available[left], available[right] = available[right], available[left]
	}
	reorderedBody, reorderedETag, err := BuildCodexModelCatalog(available, displayOrder)
	require.NoError(t, err)
	assert.Equal(t, body, reorderedBody)
	assert.Equal(t, etag, reorderedETag)

	displayOrder[0], displayOrder[1] = displayOrder[1], displayOrder[0]
	changedBody, changedETag, err := BuildCodexModelCatalog(available, displayOrder)
	require.NoError(t, err)
	assert.NotEqual(t, etag, changedETag, "a saved-order change must invalidate client caches")
	require.NoError(t, common.Unmarshal(changedBody, &catalog))
	assert.Equal(t, "gpt-6-sol", catalog.Models[0].Slug)
	assert.Equal(t, "gpt-6-astra", catalog.Models[1].Slug)

	defaultBody, _, err := BuildCodexModelCatalog(available, nil)
	require.NoError(t, err)
	require.NoError(t, common.Unmarshal(defaultBody, &catalog))
	assert.Equal(t, "gpt-6-astra", catalog.Models[0].Slug)
	assert.Equal(t, 1, catalog.Models[0].Priority, "saved order must not mutate shared profiles")
}

func TestCodexCatalogIncludesConfiguredLegacySpark(t *testing.T) {
	body, _, err := BuildCodexModelCatalog([]dto.OpenAIModels{{
		Id: "gpt-5.3-codex-spark", SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAI},
	}}, nil)
	require.NoError(t, err)
	var catalog struct {
		Models []map[string]json.RawMessage `json:"models"`
	}
	require.NoError(t, common.Unmarshal(body, &catalog))
	require.Len(t, catalog.Models, 1)
	assert.JSONEq(t, `128000`, string(catalog.Models[0]["context_window"]))
	assert.JSONEq(t, `["text"]`, string(catalog.Models[0]["input_modalities"]))
	assert.JSONEq(t, `true`, string(catalog.Models[0]["supported_in_api"]))
	assert.JSONEq(t, `"list"`, string(catalog.Models[0]["visibility"]))
}

func TestCodexCatalogUsesSingleOptionSnapshot(t *testing.T) {
	common.OptionMapRWMutex.Lock()
	options := common.OptionMap
	common.OptionMap = map[string]string{
		CodexOfficialModelProfilesOptionKey: `{"revision":"r1","profiles":{"snapshot-model":{"priority":10,"context_window":100000}}}`,
		CodexModelProfilesOptionKey:         `{"snapshot-model":{"context_window":111111}}`,
	}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.OptionMapRWMutex.Lock()
		common.OptionMap = options
		common.OptionMapRWMutex.Unlock()
	})

	officialRaw, overridesRaw := snapshotCodexCatalogOptions()

	// Mutate live options after taking the snapshot to simulate a concurrent save.
	common.OptionMapRWMutex.Lock()
	common.OptionMap[CodexOfficialModelProfilesOptionKey] = `{"revision":"r2","profiles":{"snapshot-model":{"priority":10,"context_window":200000}}}`
	common.OptionMap[CodexModelProfilesOptionKey] = `{"snapshot-model":{"context_window":222222}}`
	common.OptionMapRWMutex.Unlock()

	raw, etag, err := buildCodexModelCatalogRaw([]dto.OpenAIModels{{Id: "snapshot-model"}}, nil, officialRaw, overridesRaw)
	require.NoError(t, err)
	assert.True(t, strings.HasPrefix(etag, `W/"`))

	var catalog struct {
		Models []struct {
			Slug          string `json:"slug"`
			ContextWindow int    `json:"context_window"`
		} `json:"models"`
	}
	require.NoError(t, common.Unmarshal(raw, &catalog))
	require.Len(t, catalog.Models, 1)
	assert.Equal(t, "snapshot-model", catalog.Models[0].Slug)
	assert.Equal(t, 111111, catalog.Models[0].ContextWindow, "catalog build must use the captured snapshot, not later OptionMap writes")
}

func TestCodexCatalogSharesConcurrentBuildsOnlyForTheSameKey(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		cache := codexCatalogCache{entries: make(map[[32]byte]*codexCatalogCacheEntry)}
		firstKey, otherKey := [32]byte{1}, [32]byte{2}
		firstCatalog := &CodexCatalogPayload{Raw: []byte(`{"models":[{"slug":"first"}]}`)}
		otherCatalog := &CodexCatalogPayload{Raw: []byte(`{"models":[{"slug":"other"}]}`)}
		var firstBuilds atomic.Int32
		releaseFirst := make(chan struct{})
		buildFirst := func() (*CodexCatalogPayload, error) {
			firstBuilds.Add(1)
			<-releaseFirst
			return firstCatalog, nil
		}

		var first, follower, other *CodexCatalogPayload
		var firstErr, followerErr, otherErr error
		go func() { first, firstErr = cache.loadOrBuild(firstKey, buildFirst) }()
		synctest.Wait()
		go func() { follower, followerErr = cache.loadOrBuild(firstKey, buildFirst) }()
		go func() {
			other, otherErr = cache.loadOrBuild(otherKey, func() (*CodexCatalogPayload, error) {
				return otherCatalog, nil
			})
		}()
		synctest.Wait()
		otherCompleted := other != nil
		close(releaseFirst)
		synctest.Wait()

		require.NoError(t, firstErr)
		require.NoError(t, followerErr)
		require.NoError(t, otherErr)
		assert.EqualValues(t, 1, firstBuilds.Load(), "concurrent misses for one directory must execute its build once")
		assert.Same(t, firstCatalog, first)
		assert.Same(t, first, follower)
		assert.True(t, otherCompleted, "another directory must be ready before the first build finishes")
		assert.Same(t, otherCatalog, other)
	})
}
