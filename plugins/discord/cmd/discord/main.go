package main

import (
	"context"
	"log"

	"github.com/Stellatinus/Regulus/sdk"
)

const version = "0.1.0-alpha.1"

func main() {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	err := sdk.Serve(ctx, sdk.Plugin{
		ID:         "discord",
		Version:    version,
		APIVersion: 1,
	}, nil)
	if err != nil {
		log.Fatal(err)
	}
}
