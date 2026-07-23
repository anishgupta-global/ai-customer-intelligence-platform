# API Versioning & Compatibility

## Versioning

- The HTTP API is versioned by URL prefix: `/v1`.
- Additive changes (new endpoints, new optional fields, new enum values) ship within
  `v1` and are considered backward compatible.
- Breaking changes (removing/renaming fields, changing types, changing auth) require a
  new prefix (`/v2`), with `/v1` supported for at least one minor release cycle after
  `/v2` ships.

## Deprecation

- Deprecated endpoints/fields are documented in the OpenAPI spec (`/docs`) and the
  CHANGELOG, and return a `Deprecation` header where feasible.

## Database schema

- Schema changes ship as committed migrations (`pnpm db:generate` → review → commit →
  `pnpm db:migrate` on release). `db:push` is for local development only.
- Migrations are forward-only and additive-first; destructive changes are split into
  expand → migrate data → contract across releases.

## SemVer (releases)

- The product follows SemVer. MAJOR = breaking API/schema, MINOR = features,
  PATCH = fixes. Docker images are tagged `:latest` and `:vX.Y.Z`.
