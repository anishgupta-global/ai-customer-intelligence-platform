# Single image for all three services — compose runs it with different commands.
#   docker build -t acip .
#   docker compose --profile app up --build
FROM node:26-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages
RUN pnpm install --frozen-lockfile
RUN pnpm build
# Drop devDependencies to shrink the runtime image.
RUN pnpm prune --prod

FROM node:26-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
# Run as the built-in non-root user.
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000 4000
# Default command runs the API; compose overrides for worker/web.
CMD ["node", "apps/api/dist/main.js"]
