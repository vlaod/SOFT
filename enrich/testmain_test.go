package enrich

import (
	"os"
	"testing"

	"github.com/Autumn-27/center/db"
)

func TestMain(m *testing.M) {
	db.SuffixTestDatabase("enrich")
	os.Exit(m.Run())
}
