package main

import (
	"testing"
	"time"
)

func TestPercentile(t *testing.T) {
	var list []time.Duration
	for i := 100; i >= 1; i-- {
		list = append(list, time.Duration(i)*time.Millisecond)
	}
	for _, tc := range []struct {
		p    float64
		want time.Duration
	}{{0, time.Millisecond}, {.5, 51 * time.Millisecond}, {.95, 96 * time.Millisecond}, {1, 100 * time.Millisecond}} {
		if got := pct(list, tc.p); got != tc.want {
			t.Errorf("pct(%v) = %v, want %v", tc.p, got, tc.want)
		}
	}
	if list[0] != 100*time.Millisecond {
		t.Error("pct sorted the caller's slice")
	}
	if pct(nil, .5) != 0 {
		t.Error("empty list")
	}
}
