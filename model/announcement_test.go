package model

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
	"gorm.io/gorm/schema"
)

// Schema shipped in v1.0.0-rc.52.beiapi.2, before click tracking.
type announcementDeliveryV1 struct {
	UserID         int   `gorm:"primaryKey;autoIncrement:false"`
	AnnouncementID int64 `gorm:"primaryKey;autoIncrement:false"`
	CreatedAt      int64
}

func TestAnnouncementDelivery(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			dsn := os.Getenv("TEST_MYSQL_DSN")
			switch dialect {
			case "sqlite":
				dsn = "local"
				prev := common.SQLitePath
				common.SQLitePath = filepath.Join(t.TempDir(), "popup.db")
				t.Cleanup(func() { common.SQLitePath = prev })
			case "postgres":
				dsn = os.Getenv("TEST_POSTGRES_DSN")
			}
			if dsn == "" {
				t.Skip("test DSN not configured")
			}
			t.Setenv("POPUP_TEST_DSN", dsn)
			db, _, err := chooseDB("POPUP_TEST_DSN", false)
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			t.Cleanup(func() { assert.NoError(t, sqlDB.Close()) })
			db.NamingStrategy = schema.NamingStrategy{TablePrefix: fmt.Sprintf("test_%d_", time.Now().UnixNano())}
			if dialect == "sqlite" {
				sqlDB.SetMaxOpenConns(1)
			}
			versionSQL := "SELECT version()"
			if dialect == "sqlite" {
				versionSQL = "SELECT sqlite_version()"
			}
			var version string
			require.NoError(t, db.Raw(versionSQL).Scan(&version).Error)
			t.Logf("%s", version)
			previous := DB
			recorder := &migrationSQLRecorder{}
			DB = db.Session(&gorm.Session{Logger: recorder})
			t.Cleanup(func() { assert.NoError(t, DB.Migrator().DropTable(&AnnouncementDelivery{}, &User{})); DB = previous })
			require.NoError(t, DB.AutoMigrate(&AnnouncementDelivery{}, &User{}))
			require.NoError(t, DB.Create(&User{Id: 42, Username: "popup-user", AffCode: "popup-user"}).Error)
			require.NoError(t, ValidateAnnouncementRecipients([]int{42}))
			assert.Error(t, ValidateAnnouncementRecipients([]int{42, 73}))
			const id = 1800000000000
			var wg sync.WaitGroup
			var claimed [2]bool
			var errs [2]error
			for i := range claimed {
				wg.Go(func() { claimed[i], errs[i] = ClaimAnnouncementPopup(42, id) })
			}
			wg.Wait()
			require.NoError(t, errs[0])
			require.NoError(t, errs[1])
			assert.NotEqual(t, claimed[0], claimed[1])
			recorder.reset()
			for range 2 {
				require.NoError(t, DB.AutoMigrate(&AnnouncementDelivery{}))
			}
			assert.Empty(t, recorder.schemaMutations())
			for _, test := range []struct {
				user  int
				popup int64
				want  bool
			}{{42, id, false}, {43, id, true}, {42, id + 1, true}} {
				got, err := ClaimAnnouncementPopup(test.user, test.popup)
				require.NoError(t, err)
				assert.Equal(t, test.want, got)
			}
			assert.Error(t, DB.Create(&AnnouncementDelivery{UserID: 42, AnnouncementID: id}).Error)
			var delivery AnnouncementDelivery
			require.NoError(t, DB.Where("user_id = ? AND announcement_id = ?", 42, id).First(&delivery).Error)
			require.Nil(t, delivery.ClickedAt)
			require.NoError(t, RecordAnnouncementClick(99, id))
			require.NoError(t, RecordAnnouncementClick(42, id+2))
			var count int64
			require.NoError(t, DB.Model(&AnnouncementDelivery{}).Count(&count).Error)
			require.EqualValues(t, 3, count)

			start := time.Now().Unix()
			for i := range errs {
				wg.Go(func() { errs[i] = RecordAnnouncementClick(42, id) })
			}
			wg.Wait()
			for _, err := range errs {
				require.NoError(t, err)
			}
			require.NoError(t, DB.First(&delivery).Error)
			require.NotNil(t, delivery.ClickedAt)
			assert.GreaterOrEqual(t, *delivery.ClickedAt, start)
			assert.LessOrEqual(t, *delivery.ClickedAt, time.Now().Unix())
			require.NoError(t, DB.Model(&AnnouncementDelivery{}).Where("clicked_at IS NOT NULL").Count(&count).Error)
			assert.EqualValues(t, 1, count)

			// Recreate only this test's prefixed table to exercise an in-place upgrade.
			require.NoError(t, DB.Migrator().DropTable(&AnnouncementDelivery{}))
			table := DB.NamingStrategy.TableName("AnnouncementDelivery")
			require.NoError(t, DB.Table(table).AutoMigrate(&announcementDeliveryV1{}))
			old := announcementDeliveryV1{UserID: 42, AnnouncementID: id, CreatedAt: 1700000000}
			require.NoError(t, DB.Table(table).Create(&old).Error)
			require.NoError(t, DB.AutoMigrate(&AnnouncementDelivery{}))
			delivery = AnnouncementDelivery{}
			require.NoError(t, DB.First(&delivery).Error)
			assert.Equal(t, AnnouncementDelivery{UserID: 42, AnnouncementID: id, CreatedAt: old.CreatedAt}, delivery)
			assert.Error(t, DB.Create(&AnnouncementDelivery{UserID: 42, AnnouncementID: id}).Error)
			require.NoError(t, RecordAnnouncementClick(42, id))
			require.NoError(t, DB.First(&delivery).Error)
			require.NotNil(t, delivery.ClickedAt)
			// Set a distinct historical timestamp to catch overwrites within one second.
			const firstClick int64 = 1700000001
			require.NoError(t, DB.Model(&delivery).UpdateColumn("clicked_at", firstClick).Error)
			recorder.reset()
			require.NoError(t, DB.AutoMigrate(&AnnouncementDelivery{}))
			assert.Empty(t, recorder.schemaMutations())
			require.NoError(t, RecordAnnouncementClick(42, id))
			var preserved AnnouncementDelivery
			require.NoError(t, DB.First(&preserved).Error)
			require.NotNil(t, preserved.ClickedAt)
			assert.Equal(t, firstClick, *preserved.ClickedAt)
			assert.Equal(t, old.CreatedAt, preserved.CreatedAt)

		})
	}
}
