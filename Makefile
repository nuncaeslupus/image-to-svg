.PHONY: install dev build preview test test-watch test-build lint format format-check typecheck ci wasm clean hero demo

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

# Local gate. CI also runs `npm run e2e` and checks `make wasm`.
ci: lint typecheck test test-build

# Rebuild src/wasm/ from vtracer-wasm/. Needs rustup and the wasm-bindgen CLI.
wasm:
	bash scripts/build-wasm.sh

# Redraw the README banner, docs/hero.svg and docs/hero.png (needs Chromium + uv).
hero:
	uv run --with pillow python scripts/hero.py

# Render the README promo video, demo/demo.gif + demo/demo.mp4. Drives the real app
# (vite preview of the production build) to produce the pictures it shows, then
# renders demo/storyboard.json. Needs ffmpeg and Playwright's Chromium.
REELSPEC ?= git+https://github.com/nuncaeslupus/reelspec@a74a63cf7fcfdcc63500828bf3b5fa7a0bd7b33a

demo: ## render the README promo GIF, demo/demo.gif, from demo/board.yaml with reelspec
	uvx --from $(REELSPEC) reelspec render demo/board.yaml --format gif -o demo/demo

clean:
	rm -rf dist node_modules
