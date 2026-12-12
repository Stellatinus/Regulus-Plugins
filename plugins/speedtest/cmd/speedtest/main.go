package main

import (
	"context"
	"log"
	"os"
	"time"

	"github.com/Stellatinus/Regulus-Plugins/plugins/speedtest"
	"github.com/Stellatinus/Regulus/sdk"
)

const version = "0.1.0-alpha.1"

func main() {
	interval := 6 * time.Hour
	if v := os.Getenv("SPEEDTEST_INTERVAL"); v != "" {
		if d, err := time.ParseDuration(v); err == nil && d >= time.Minute {
			interval = d
		}
	}
	st := speedtest.NewStore(speedtest.Config{
		DataDir:     os.Getenv(sdk.EnvDataDir),
		PingURL:     os.Getenv("SPEEDTEST_PING_URL"),
		DownloadURL: os.Getenv("SPEEDTEST_DOWNLOAD_URL"),
		UploadURL:   os.Getenv("SPEEDTEST_UPLOAD_URL"),
	})

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	go func() {
		tick := time.NewTicker(interval)
		defer tick.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-tick.C:
				_ = st.Measure(ctx)
			}
		}
	}()

	err := sdk.Serve(ctx, sdk.Plugin{
		ID:         "speedtest",
		Version:    version,
		APIVersion: 1,
	}, nil)
	if err != nil {
		log.Fatal(err)
	}
}
