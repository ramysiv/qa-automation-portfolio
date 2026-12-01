# Official Playwright image: browsers + OS deps preinstalled.
# Keep the tag in sync with the @playwright/test version in package.json (pinned).
ARG PLAYWRIGHT_VERSION=1.65.2
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

WORKDIR /app

# Install deps first for better layer caching
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ENV CI=true

# Default: run the whole suite. Override with e.g. `--project=api`
ENTRYPOINT ["npx", "playwright", "test"]
CMD []
