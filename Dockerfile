# Official Playwright image: browsers + OS deps preinstalled.
# Keep the tag in sync with the @playwright/test version in package.json (pinned).
ARG PLAYWRIGHT_VERSION=1.65.2
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

WORKDIR /app

# Install deps first for better layer caching
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Fail the build early if the base image's Node lacks the built-in SQLite module (needs >= 22.13)
RUN node -e "require('node:sqlite')"
# Compile the .feature files into Playwright specs (playwright-bdd)
RUN npx bddgen

ENV CI=true

# Default: run the whole suite. Override with e.g. `--project=api`, `--project=db`, `--project=bdd`
ENTRYPOINT ["npx", "playwright", "test"]
CMD []
