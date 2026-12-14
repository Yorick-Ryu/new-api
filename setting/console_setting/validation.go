package console_setting

import (
	"net/url"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf16"
	"unicode/utf8"

	"github.com/MoeForge/moego/regexp"
	"github.com/QuantumNous/new-api/common"
)

var (
	urlRegex       = regexp.MustCompile(`^https?://(?:(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?|(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?))(?:\:[0-9]{1,5})?(?:/.*)?$`)
	dangerousChars = []string{"<script", "<iframe", "javascript:", "onload=", "onerror=", "onclick="}
	validColors    = map[string]bool{
		"blue": true, "green": true, "cyan": true, "purple": true, "pink": true,
		"red": true, "orange": true, "amber": true, "yellow": true, "lime": true,
		"light-green": true, "teal": true, "light-blue": true, "indigo": true,
		"violet": true, "grey": true, "slate": true,
	}
	slugRegex = regexp.MustCompile(`^[a-zA-Z0-9_-]+$`)
)

func parseJSONArray(jsonStr string, formatErrorKey string) ([]map[string]any, error) {
	var list []map[string]any
	if err := common.UnmarshalJsonStr(jsonStr, &list); err != nil {
		return nil, common.NewMessage(formatErrorKey, map[string]any{"error": err.Error()})
	}
	return list, nil
}

func exceedsMaxCharacters(s string, max int) bool {
	return len(utf16.Encode([]rune(s))) > max
}

// itemMessages are the keys of the URL and content checks shared by the
// API info and Uptime Kuma group lists.
type itemMessages struct {
	invalidURL    string
	unparsableURL string
	unsafeContent string
}

var (
	apiInfoMessages = itemMessages{
		invalidURL:    "API info #{{index}} has an invalid URL format",
		unparsableURL: "API info #{{index}} has a URL that cannot be parsed: {{error}}",
		unsafeContent: "API info #{{index}} contains disallowed content",
	}
	groupMessages = itemMessages{
		invalidURL:    "Group #{{index}} has an invalid URL format",
		unparsableURL: "Group #{{index}} has a URL that cannot be parsed: {{error}}",
		unsafeContent: "Group #{{index}} contains disallowed content",
	}
)

func validateURL(urlStr string, index int, messages itemMessages) error {
	if !urlRegex.MatchString(urlStr) {
		return common.NewMessage(messages.invalidURL, map[string]any{"index": index})
	}
	if _, err := url.Parse(urlStr); err != nil {
		return common.NewMessage(messages.unparsableURL, map[string]any{"index": index, "error": err.Error()})
	}
	return nil
}

func checkDangerousContent(content string, index int, messages itemMessages) error {
	lower := strings.ToLower(content)
	for _, d := range dangerousChars {
		if strings.Contains(lower, d) {
			return common.NewMessage(messages.unsafeContent, map[string]any{"index": index})
		}
	}
	return nil
}

func getJSONList(jsonStr string) []map[string]any {
	if jsonStr == "" {
		return []map[string]any{}
	}
	var list []map[string]any
	_ = common.UnmarshalJsonStr(jsonStr, &list)
	return list
}

func ValidateConsoleSettings(settingsStr string, settingType string) error {
	if settingsStr == "" {
		return nil
	}

	switch settingType {
	case "ApiInfo":
		return validateApiInfo(settingsStr)
	case "Announcements":
		return ValidateAnnouncements(settingsStr, nil)
	case "FAQ":
		return validateFAQ(settingsStr)
	case "UptimeKumaGroups":
		return validateUptimeKumaGroups(settingsStr)
	default:
		return common.NewMessage("Unknown setting type: {{type}}", map[string]any{"type": settingType})
	}
}

func validateApiInfo(apiInfoStr string) error {
	apiInfoList, err := parseJSONArray(apiInfoStr, "Invalid API info format: {{error}}")
	if err != nil {
		return err
	}

	if len(apiInfoList) > 50 {
		return common.NewMessage("API info cannot exceed 50 entries")
	}

	for i, apiInfo := range apiInfoList {
		urlStr, ok := apiInfo["url"].(string)
		if !ok || urlStr == "" {
			return common.NewMessage("API info #{{index}} is missing the URL field", map[string]any{"index": i + 1})
		}
		route, ok := apiInfo["route"].(string)
		if !ok || route == "" {
			return common.NewMessage("API info #{{index}} is missing the route description field", map[string]any{"index": i + 1})
		}
		description, ok := apiInfo["description"].(string)
		if !ok || description == "" {
			return common.NewMessage("API info #{{index}} is missing the description field", map[string]any{"index": i + 1})
		}
		color, ok := apiInfo["color"].(string)
		if !ok || color == "" {
			return common.NewMessage("API info #{{index}} is missing the color field", map[string]any{"index": i + 1})
		}

		if err := validateURL(urlStr, i+1, apiInfoMessages); err != nil {
			return err
		}

		if exceedsMaxCharacters(urlStr, 500) {
			return common.NewMessage("API info #{{index}} URL cannot exceed 500 characters", map[string]any{"index": i + 1})
		}
		if exceedsMaxCharacters(route, 100) {
			return common.NewMessage("API info #{{index}} route description cannot exceed 100 characters", map[string]any{"index": i + 1})
		}
		if exceedsMaxCharacters(description, 200) {
			return common.NewMessage("API info #{{index}} description cannot exceed 200 characters", map[string]any{"index": i + 1})
		}

		if !validColors[color] {
			return common.NewMessage("API info #{{index}} has an invalid color value", map[string]any{"index": i + 1})
		}

		if err := checkDangerousContent(description, i+1, apiInfoMessages); err != nil {
			return err
		}
		if err := checkDangerousContent(route, i+1, apiInfoMessages); err != nil {
			return err
		}
	}
	return nil
}

func GetApiInfo() []map[string]any {
	return getJSONList(GetConsoleSetting().ApiInfo)
}

func ValidateAnnouncements(announcementsStr string, checkRecipients func([]int) error) error {
	if announcementsStr == "" {
		return nil
	}
	list, err := parseJSONArray(announcementsStr, "Invalid announcements format: {{error}}")
	if err != nil {
		return err
	}
	if len(list) > 100 {
		return common.NewMessage("Announcements cannot exceed 100 entries")
	}
	validTypes := map[string]bool{
		"default": true, "ongoing": true, "success": true, "warning": true, "error": true,
	}
	privateIDs := make(map[int64]bool)
	var recipients []int
	for i, ann := range list {
		if !publicAnnouncement(ann) {
			id, ids, valid := popupAudience(ann)
			if !valid || privateIDs[id] {
				return common.NewMessage("Announcement #{{index}} has an invalid audience", map[string]any{"index": i + 1})
			}
			privateIDs[id] = true
			recipients = append(recipients, ids...)
		}
		if _, err := parsePopupOptions(ann); err != nil {
			return err
		}
		content, ok := ann["content"].(string)
		if !ok || strings.TrimSpace(content) == "" {
			return common.NewMessage("Announcement #{{index}} is missing the content field", map[string]any{"index": i + 1})
		}
		publishDateAny, exists := ann["publishDate"]
		if !exists {
			return common.NewMessage("Announcement #{{index}} is missing the publish date field", map[string]any{"index": i + 1})
		}
		publishDateStr, ok := publishDateAny.(string)
		if !ok || publishDateStr == "" {
			return common.NewMessage("Announcement #{{index}} publish date cannot be empty", map[string]any{"index": i + 1})
		}
		if _, err := time.Parse(time.RFC3339, publishDateStr); err != nil {
			return common.NewMessage("Announcement #{{index}} has an invalid publish date format", map[string]any{"index": i + 1})
		}
		if t, exists := ann["type"]; exists {
			if typeStr, ok := t.(string); ok {
				if !validTypes[typeStr] {
					return common.NewMessage("Announcement #{{index}} has an invalid type value", map[string]any{"index": i + 1})
				}
			}
		}
		if utf8.RuneCountInString(content) > 500 {
			return common.NewMessage("Announcement #{{index}} content cannot exceed 500 characters", map[string]any{"index": i + 1})
		}
		if extra, exists := ann["extra"]; exists {
			if extraStr, ok := extra.(string); ok && utf8.RuneCountInString(extraStr) > 200 {
				return common.NewMessage("Announcement #{{index}} note cannot exceed 200 characters", map[string]any{"index": i + 1})
			}
		}
	}
	if checkRecipients != nil && len(recipients) > 0 {
		slices.Sort(recipients)
		return checkRecipients(slices.Compact(recipients))
	}
	return nil
}

func validateFAQ(faqStr string) error {
	list, err := parseJSONArray(faqStr, "Invalid FAQ format: {{error}}")
	if err != nil {
		return err
	}
	if len(list) > 100 {
		return common.NewMessage("FAQ cannot exceed 100 entries")
	}
	for i, faq := range list {
		question, ok := faq["question"].(string)
		if !ok || question == "" {
			return common.NewMessage("FAQ #{{index}} is missing the question field", map[string]any{"index": i + 1})
		}
		answer, ok := faq["answer"].(string)
		if !ok || answer == "" {
			return common.NewMessage("FAQ #{{index}} is missing the answer field", map[string]any{"index": i + 1})
		}
		if exceedsMaxCharacters(question, 200) {
			return common.NewMessage("FAQ #{{index}} question cannot exceed 200 characters", map[string]any{"index": i + 1})
		}
		if exceedsMaxCharacters(answer, 1000) {
			return common.NewMessage("FAQ #{{index}} answer cannot exceed 1000 characters", map[string]any{"index": i + 1})
		}
	}
	return nil
}

func getPublishTime(item map[string]any) time.Time {
	if v, ok := item["publishDate"]; ok {
		if s, ok2 := v.(string); ok2 {
			if t, err := time.Parse(time.RFC3339, s); err == nil {
				return t
			}
		}
	}
	return time.Time{}
}

// Legacy announcements have no audience. Never publish a malformed private
// item or its recipient IDs through the shared, browser-cached status response.
func publicAnnouncement(item map[string]any) bool {
	_, recipients := item["targetUserIds"]
	audience, specified := item["audience"]
	return !recipients && (!specified || audience == "all") && item["applicationContent"] == nil
}

func announcementID(value any) (int64, bool) {
	n, ok := value.(float64)
	return int64(n), ok && n > 0 && n <= 1<<53-1 && n == float64(int64(n))
}

func popupAudience(item map[string]any) (int64, []int, bool) {
	id, valid := announcementID(item["id"])
	raw, ok := item["targetUserIds"].([]any)
	if !valid || item["audience"] != "selected" || item["popup"] != true || !ok || len(raw) == 0 {
		return 0, nil, false
	}
	if invite, exists := item["applicationContent"]; exists {
		if text, ok := invite.(string); !ok || utf8.RuneCountInString(text) > 500 {
			return 0, nil, false
		}
	}
	ids := make([]int, 0, len(raw))
	for _, value := range raw {
		recipient, ok := announcementID(value)
		if !ok || int64(int(recipient)) != recipient {
			return 0, nil, false
		}
		ids = append(ids, int(recipient))
	}
	return id, ids, true
}

func sortedAnnouncements() []map[string]any {
	list := getJSONList(GetConsoleSetting().Announcements)
	sort.SliceStable(list, func(i, j int) bool {
		return getPublishTime(list[i]).After(getPublishTime(list[j]))
	})
	return list
}

func GetAnnouncements() ([]map[string]any, bool) {
	list := sortedAnnouncements()
	total := len(list)
	list = slices.DeleteFunc(list, func(item map[string]any) bool { return !publicAnnouncement(item) })
	return list, len(list) != total
}

// PopupOptions is the allowlist of presentation fields shared by both audiences.
type PopupOptions struct {
	PopupTitle     string `json:"popupTitle,omitempty"`
	PopupAction    string `json:"popupAction,omitempty"`
	PrimaryLabel   string `json:"primaryLabel,omitempty"`
	CancelLabel    string `json:"cancelLabel,omitempty"`
	LinkURL        string `json:"linkUrl,omitempty"`
	DetailsTitle   string `json:"detailsTitle,omitempty"`
	DetailsContent string `json:"detailsContent,omitempty"`
	ConfirmLabel   string `json:"confirmLabel,omitempty"`
}

func parsePopupOptions(item map[string]any) (PopupOptions, error) {
	var options PopupOptions
	for key, field := range map[string]*string{
		"popupTitle": &options.PopupTitle, "popupAction": &options.PopupAction,
		"primaryLabel": &options.PrimaryLabel, "cancelLabel": &options.CancelLabel,
		"linkUrl": &options.LinkURL, "detailsTitle": &options.DetailsTitle,
		"detailsContent": &options.DetailsContent, "confirmLabel": &options.ConfirmLabel,
	} {
		if raw, exists := item[key]; exists {
			text, ok := raw.(string)
			if !ok {
				return PopupOptions{}, common.NewMessage("Invalid popup settings")
			}
			*field = strings.TrimSpace(text)
		}
	}
	for _, title := range []string{options.PopupTitle, options.DetailsTitle} {
		if utf8.RuneCountInString(title) > 80 {
			return PopupOptions{}, common.NewMessage("Popup titles must be at most 80 characters.")
		}
	}
	for _, label := range []string{options.PrimaryLabel, options.CancelLabel, options.ConfirmLabel} {
		if utf8.RuneCountInString(label) > 40 {
			return PopupOptions{}, common.NewMessage("Button labels must be at most 40 characters.")
		}
	}
	if options.PopupAction != "link" && options.LinkURL != "" ||
		options.PopupAction != "details" && (options.DetailsTitle != "" || options.DetailsContent != "" || options.ConfirmLabel != "") ||
		options.PopupAction != "" && item["applicationContent"] != nil {
		return PopupOptions{}, common.NewMessage("Invalid popup settings")
	}
	switch options.PopupAction {
	case "", "close":
	case "details":
		if options.DetailsContent == "" || utf8.RuneCountInString(options.DetailsContent) > 500 {
			return PopupOptions{}, common.NewMessage("Enter 1 to 500 characters for the second popup.")
		}
	case "link":
		if !validPopupLink(options.LinkURL) {
			return PopupOptions{}, common.NewMessage("Enter an HTTP(S) URL or a site path starting with /.")
		}
	default:
		return PopupOptions{}, common.NewMessage("Invalid popup settings")
	}
	return options, nil
}

func validPopupLink(link string) bool {
	if strings.Contains(link, `\`) || strings.IndexFunc(link, func(r rune) bool { return unicode.IsSpace(r) || unicode.IsControl(r) }) >= 0 {
		return false
	}
	u, err := url.Parse(link)
	if err != nil || u.User != nil {
		return false
	}
	if strings.HasPrefix(link, "/") {
		return !strings.HasPrefix(link, "//")
	}
	return (u.Scheme == "https" || u.Scheme == "http") && u.Hostname() != ""
}

// TargetedPopup deliberately has no audience or recipient list.
type TargetedPopup struct {
	PopupOptions
	ID                 int64  `json:"id"`
	Content            string `json:"content"`
	PublishDate        string `json:"publishDate"`
	Extra              string `json:"extra,omitempty"`
	ApplicationContent string `json:"applicationContent,omitempty"`
}

func TargetedPopups(userID int, now time.Time) []TargetedPopup {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	if userID <= 0 || !GetConsoleSetting().AnnouncementsEnabled {
		return nil
	}
	var popups []TargetedPopup
	for _, item := range sortedAnnouncements() {
		id, recipients, valid := popupAudience(item)
		if !valid || !slices.Contains(recipients, userID) {
			continue
		}
		published := getPublishTime(item)
		content, _ := item["content"].(string)
		if published.IsZero() || published.After(now) || strings.TrimSpace(content) == "" {
			continue
		}
		options, err := parsePopupOptions(item)
		if err != nil {
			continue
		}
		extra, _ := item["extra"].(string)
		application, _ := item["applicationContent"].(string)
		popups = append(popups, TargetedPopup{
			ID: id, Content: content, PublishDate: published.Format(time.RFC3339),
			PopupOptions: options, Extra: extra, ApplicationContent: application,
		})
	}
	return popups
}

func GetFAQ() []map[string]any {
	return getJSONList(GetConsoleSetting().FAQ)
}

func validateUptimeKumaGroups(groupsStr string) error {
	groups, err := parseJSONArray(groupsStr, "Invalid Uptime Kuma group settings format: {{error}}")
	if err != nil {
		return err
	}

	if len(groups) > 20 {
		return common.NewMessage("Uptime Kuma groups cannot exceed 20 entries")
	}

	nameSet := make(map[string]bool)

	for i, group := range groups {
		categoryName, ok := group["categoryName"].(string)
		if !ok || categoryName == "" {
			return common.NewMessage("Group #{{index}} is missing the category name field", map[string]any{"index": i + 1})
		}
		if nameSet[categoryName] {
			return common.NewMessage("Group #{{index}} category name duplicates another group", map[string]any{"index": i + 1})
		}
		nameSet[categoryName] = true
		urlStr, ok := group["url"].(string)
		if !ok || urlStr == "" {
			return common.NewMessage("Group #{{index}} is missing the URL field", map[string]any{"index": i + 1})
		}
		slug, ok := group["slug"].(string)
		if !ok || slug == "" {
			return common.NewMessage("Group #{{index}} is missing the slug field", map[string]any{"index": i + 1})
		}
		description, ok := group["description"].(string)
		if !ok {
			description = ""
		}

		if err := validateURL(urlStr, i+1, groupMessages); err != nil {
			return err
		}

		if exceedsMaxCharacters(categoryName, 50) {
			return common.NewMessage("Group #{{index}} category name cannot exceed 50 characters", map[string]any{"index": i + 1})
		}
		if exceedsMaxCharacters(urlStr, 500) {
			return common.NewMessage("Group #{{index}} URL cannot exceed 500 characters", map[string]any{"index": i + 1})
		}
		if exceedsMaxCharacters(slug, 100) {
			return common.NewMessage("Group #{{index}} slug cannot exceed 100 characters", map[string]any{"index": i + 1})
		}
		if exceedsMaxCharacters(description, 200) {
			return common.NewMessage("Group #{{index}} description cannot exceed 200 characters", map[string]any{"index": i + 1})
		}

		if !slugRegex.MatchString(slug) {
			return common.NewMessage("Group #{{index}} slug can only contain letters, numbers, underscores and hyphens", map[string]any{"index": i + 1})
		}

		if err := checkDangerousContent(description, i+1, groupMessages); err != nil {
			return err
		}
		if err := checkDangerousContent(categoryName, i+1, groupMessages); err != nil {
			return err
		}
	}
	return nil
}

func GetUptimeKumaGroups() []map[string]any {
	return getJSONList(GetConsoleSetting().UptimeKumaGroups)
}
