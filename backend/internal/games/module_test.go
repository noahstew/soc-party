package games

import (
	"testing"
	"time"
)

type testModule struct{ id string }

func (m testModule) ID() string                                          { return m.id }
func (testModule) Transition(state, _ any, _ Input) (any, []any, error)  { return state, nil, nil }
func (testModule) Project(state any, _ string, _ time.Time) (any, error) { return state, nil }
func (testModule) Over(any) bool                                         { return false }

func TestModules(t *testing.T) {
	r := NewModules()
	if err := r.Register(testModule{id: "sonk"}); err != nil {
		t.Fatal(err)
	}
	if _, ok := r.Lookup("sonk"); !ok {
		t.Fatal("registered module missing")
	}
	if err := r.Register(testModule{id: "sonk"}); err == nil {
		t.Fatal("duplicate accepted")
	}
}
