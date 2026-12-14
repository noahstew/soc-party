package httpapi

import (
	"log/slog"
	"net/http"
	"net/netip"
	"sync/atomic"
	"time"

	"example.com/soc-party/backend/internal/platform"
)

// clientResolver derives the key for per-client limits from the one header that the
// deployment's proxy is trusted to set. The connection's own address is never used:
// behind a proxy it belongs to the proxy, and every player would share one limit.
type clientResolver struct {
	header string
	log    *slog.Logger
	warned atomic.Int64 // Unix time of the last warning
}

// resolve returns the empty client when the address is unknown. Callers do not limit
// it, so a wrong setting turns limits off instead of locking everyone out.
func (c *clientResolver) resolve(r *http.Request) platform.Client {
	if c.header == "" {
		return ""
	}
	if values := r.Header.Values(c.header); len(values) == 1 {
		if client, ok := clientKey(values[0]); ok {
			return client
		}
	}
	now, last := time.Now().Unix(), c.warned.Load()
	if now-last >= 60 && c.warned.CompareAndSwap(last, now) {
		// Never log the value: it can be a player's address.
		c.log.Warn("no public client address in the trusted header; per-client limits skipped", "header", c.header)
	}
	return ""
}

// carrierNAT (RFC 6598) is not covered by netip's IsPrivate.
var carrierNAT = netip.MustParsePrefix("100.64.0.0/10")

// clientKey groups IPv6 by /64, the usual allocation for one network, and treats
// IPv4-mapped IPv6 as IPv4. It refuses addresses that cannot belong to a player on the
// internet: one of those is an internal proxy, shared by everyone.
func clientKey(value string) (platform.Client, bool) {
	addr, err := netip.ParseAddr(value)
	if err != nil {
		return "", false
	}
	addr = addr.Unmap()
	if !addr.IsGlobalUnicast() || addr.IsPrivate() || carrierNAT.Contains(addr) {
		return "", false
	}
	bits := 32
	if addr.Is6() {
		bits = 64
	}
	prefix, err := addr.Prefix(bits) // Also drops an IPv6 zone.
	if err != nil {
		return "", false
	}
	return platform.Client(prefix.String()), true
}
