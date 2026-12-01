#!/bin/sh
# Builds the single-file worker: Claude tool definitions + server
mkdir -p dist && cat src/mcp-tools.js src/index.js > dist/worker.js && node --check dist/worker.js && echo built
