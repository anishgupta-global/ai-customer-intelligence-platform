# Single image for all three services — compose runs it with different commands.
# Build:  docker build -t acip .
# Run:    docker compose --profile app up
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages
RUN pnpm install --frozen-lockfile
RUN pnpm build

FROM node:22-alpine AS runtime
WORKDIR /app
RUN corepack enable
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3000 4000
# Default command runs the API; compose overrides for worker/web.
CMD ["node", "apps/api/dist/main.js"]
