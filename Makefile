.PHONY: install dev build preview test test-watch test-build lint format format-check typecheck ci clean hero demo

install:
	npm install

dev:
	npm run dev

build:
	npm run build

preview:
	npm run preview

test:
	npm test

test-watch:
	npm run test:watch

test-build:
	npm run test:build

lint:
	npm run lint

format:
	npm run format

format-check:
	npm run format:check

typecheck:
	npm run typecheck

# Full local gate: everything CI runs, in one command.
ci: lint typecheck test test-build

# Redraw the README banner, docs/hero.svg and docs/hero.png (needs Chromium + uv).
hero:
	uv run --with pillow python scripts/hero.py

# Record the README demo GIF, demo/demo.gif (needs ffmpeg; Chromium via Playwright).
demo: ## record the README demo GIF, demo/demo.gif
	npm ci
	npx playwright install --with-deps chromium
	node demo/record.mjs

clean:
	rm -rf dist node_modules
