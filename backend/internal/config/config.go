// Package config validates server configuration from the environment.
package config

import (
	"example.com/soc-party/backend/internal/database"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type Config struct {
	HTTPAddr        string
	DatabaseURL     string
	GameDatabaseURL string
	AllowedOrigins  []string
	ShutdownTimeout time.Duration
	// ClientIPHeader is set by a trusted proxy on every request. Empty means no proxy is
	// trusted, so client addresses are unknown.
	ClientIPHeader string
}

// Load receives environment lookup explicitly so tests never mutate process state.
func Load(getenv func(string) string) (Config, error) {
	cfg := Config{HTTPAddr: getenv("HTTP_ADDR"), DatabaseURL: getenv("DATABASE_URL"), ShutdownTimeout: 10 * time.Second}
	if cfg.HTTPAddr == "" {
		cfg.HTTPAddr = ":8080"
	}
	if _, port, err := net.SplitHostPort(cfg.HTTPAddr); err != nil || port == "" {
		return Config{}, fmt.Errorf("HTTP_ADDR must be host:port")
	}
	// ResolveTCPAddr also rejects nonnumeric/out-of-range ports without accepting a URL.
	if _, err := net.ResolveTCPAddr("tcp", cfg.HTTPAddr); err != nil {
		return Config{}, fmt.Errorf("invalid HTTP_ADDR: %w", err)
	}
	u, err := url.Parse(cfg.DatabaseURL)
	if err != nil || u == nil || (u.Scheme != "postgres" && u.Scheme != "postgresql") || u.Hostname() == "" || u.Path == "" || u.Path == "/" {
		return Config{}, fmt.Errorf("DATABASE_URL must be a postgres URL with host and database")
	}
	cfg.GameDatabaseURL, err = database.GameURL(cfg.DatabaseURL)
	if err != nil {
		return Config{}, err
	}
	origins := getenv("ALLOWED_ORIGINS")
	if origins == "" {
		origins = "http://localhost:3000"
	}
	for _, origin := range strings.Split(origins, ",") {
		origin = strings.TrimSpace(origin)
		u, err := url.Parse(origin)
		if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") || u.Path != "" || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
			return Config{}, fmt.Errorf("ALLOWED_ORIGINS must contain exact HTTP(S) origins")
		}
		cfg.AllowedOrigins = append(cfg.AllowedOrigins, origin)
	}
	if v := getenv("SHUTDOWN_TIMEOUT"); v != "" {
		d, err := time.ParseDuration(v)
		if err != nil || d <= 0 || d > time.Minute {
			return Config{}, fmt.Errorf("SHUTDOWN_TIMEOUT must be positive and at most 1m")
		}
		cfg.ShutdownTimeout = d
	}
	if cfg.ClientIPHeader, err = clientIPHeader(getenv("CLIENT_IP_HEADER")); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// clientIPHeader accepts a header that holds one address. Lists are refused because a
// client can usually write the first entries itself.
func clientIPHeader(name string) (string, error) {
	if name == "" {
		return "", nil
	}
	for _, c := range name {
		if c != '-' && (c < '0' || c > '9') && (c < 'A' || c > 'Z') && (c < 'a' || c > 'z') {
			return "", fmt.Errorf("CLIENT_IP_HEADER must be one HTTP header name")
		}
	}
	name = http.CanonicalHeaderKey(name)
	if name == "X-Forwarded-For" || name == "Forwarded" {
		return "", fmt.Errorf("CLIENT_IP_HEADER must name a header with a single address set by the proxy, not %s", name)
	}
	return name, nil
}
