package model

import (
	"slices"

	"github.com/QuantumNous/new-api/common"
)

// An announcement keeps its ID through edits. The composite key elects a
// single recipient device even when several tabs open at the same time.
type AnnouncementDelivery struct {
	UserID         int   `gorm:"primaryKey;autoIncrement:false"`
	AnnouncementID int64 `gorm:"primaryKey;autoIncrement:false"`
	CreatedAt      int64
	ClickedAt      *int64 // First primary-button click in Unix seconds, nil until reported.
}

func ClaimAnnouncementPopup(userID int, announcementID int64) (bool, error) {
	row := AnnouncementDelivery{UserID: userID, AnnouncementID: announcementID}
	var existing int64
	if err := DB.Model(&AnnouncementDelivery{}).Where(&row).Count(&existing).Error; err != nil || existing > 0 {
		return false, err
	}
	if err := DB.Create(&row).Error; err != nil {
		// A concurrent insert may have won. Check the exact key, independent
		// of driver-specific duplicate errors and MySQL affected-row settings.
		if lookup := DB.Model(&AnnouncementDelivery{}).Where("user_id = ? AND announcement_id = ?", userID, announcementID).Count(&existing); lookup.Error == nil && existing > 0 {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// Only update a previously claimed delivery. Concurrent reports and retries
// cannot replace its first timestamp or create deliveries for other accounts.
func RecordAnnouncementClick(userID int, announcementID int64) error {
	return DB.Model(&AnnouncementDelivery{}).
		Where("user_id = ? AND announcement_id = ? AND clicked_at IS NULL", userID, announcementID).
		UpdateColumn("clicked_at", common.GetTimestamp()).Error
}

// ValidateAnnouncementRecipients checks distinct IDs before publishing so a
// typo cannot deliver a private notice to a future signup.
func ValidateAnnouncementRecipients(ids []int) error {
	for batch := range slices.Chunk(ids, 500) {
		var count int64
		if err := DB.Model(&User{}).Where("id IN ?", batch).Count(&count).Error; err != nil {
			return err
		}
		if count != int64(len(batch)) {
			return common.NewMessage("Some user IDs do not exist. Check the recipient list.")
		}
	}
	return nil
}
