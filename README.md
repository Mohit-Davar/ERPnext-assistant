# ERPNext AI Consultant

A single [Model Context Protocol](https://modelcontextprotocol.io) server that lets an AI client (Claude Code, Claude Desktop, VS Code, Cursor) **read ERPNext/Frappe documentation** and **configure a live ERPNext v16 site** (fields, workflows, permissions, reports, dashboards…) through conversation, with preview, change log and undo for every write.

Primary users: ERPNext consultants and implementers working on client sites.

> Status: all tools are implemented and typecheck/unit-tested. They have **not yet been run against a live ERPNext v16 site**; payloads were checked against the Frappe `v16.11.0` and ERPNext `v16.9.1` source. Treat the first live run as a test.

## Contents

[Capabilities](#capabilities) · [Stack](#technology-stack) · [Architecture](#architecture) · [Setup](#setup) · [Configuration](#configuration) · [Commands](#commands) · [Connecting a client](#connecting-an-mcp-client) · [Write workflow](#write-workflow-preview--apply--undo) · [Project structure](#project-structure) · [Database](#database-and-migrations) · [Deployment](#deployment) · [Tests](#tests-and-quality) · [Troubleshooting](#troubleshooting)

## Capabilities

The server is built from modules; each is enabled by configuration.

| Module      | Enabled when                         | Tools                                                                                                                                                                                                                                                                                                                                                                   |
| ----------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs`      | `DATABASE_URL` set                   | 5 read-only tools over an indexed copy of docs.frappe.io: `search_erpnext_docs`, `get_section`, `get_page`, `grep`, `list`; resources `erpnext://guide/answering`, `erpnext://page/{id}`                                                                                                                                                                                |
| `crud`      | `ERP_URL` set                        | 19 tools. Reads: `erp_get_doctype_meta`, `erp_list_docs`, `erp_get_doc`, `erp_count_docs`, `erp_search_link`, `erp_run_report`, `erp_get_doc_history`, `erp_get_series`. Writes (preview only): `erp_create_doc`, `erp_update_doc`, `erp_delete_doc`, `erp_submit_doc`, `erp_cancel_doc`, `erp_rename_doc`, `erp_bulk_create`, `erp_bulk_update`, `erp_apply_workflow`, `erp_call_method`, `erp_set_series_counter` (undoable) |
| `customize` | `ERP_URL` set                        | 22 write tools (preview only): custom fields, property setters, doctypes, workflows, server/client scripts, notifications, roles, role profiles, role permissions, user permissions, print formats, letter heads, reports, number cards, dashboard charts, workspaces, assignment rules, web forms, webhooks, translations, settings                                    |
| `safety`    | `ERP_URL` **and** `DATABASE_URL` set | `erp_apply_changes`, `erp_undo_last`, `erp_export_changes`                                                                                                                                                                                                                                                                                                              |
| `consult`   | `ERP_URL` **and** `DATABASE_URL` set | `erp_site_overview`, `erp_get_decisions`, `erp_note_decision`; resource `erpnext://guide/consulting`; prompt `erpnext_requirement_review`                                                                                                                                                                                                                               |

ERP tools are namespaced `erp_*` so they never clash with other MCP servers in the same client (docs tools keep their `*_erpnext_docs` style names). Exact tool names and parameters are defined one-per-file under `src/modules/*/tools/`; the MCP client lists them at connect time. The `customize` module also provides the `erpnext_configure` prompt for guided multi-step setups.

## Technology stack

- TypeScript (ESM), Node.js ≥ 22
- `@modelcontextprotocol/sdk` (Streamable HTTP transport), `zod` for tool schemas, `commander` for the CLI
- PostgreSQL 15+ with the `pgvector` extension (docs index and change log)
- OpenAI-compatible embeddings (docs search); optional Cohere reranking
- Build: `tsup` (single bundled `dist/cli.js`); package manager lockfile: `bun.lock`
- Container: multi-stage Dockerfile (`oven/bun` build, `node:24-alpine` runtime; `dev` and `prod` targets)

## Architecture

```mermaid
%%{init: {"flowchart": {"defaultRenderer": "elk", "curve": "basis"}}}%%
flowchart LR
  Client(["AI client<br/>Claude · VS Code · Cursor"])

  subgraph Server["MCP server"]
    direction TB
    Docs["docs<br/><i>search the docs</i>"]
    Erp["crud + customize<br/><i>read and configure ERPNext</i>"]
    Safe["safety<br/><i>plans · change log · undo</i>"]
    Frappe["frappe client<br/><i>only code that calls ERPNext</i>"]
    Erp -->|"write = preview"| Safe
    Safe -->|"apply / undo"| Frappe
    Erp -->|"reads"| Frappe
  end

  PG[("PostgreSQL<br/>+ pgvector")]
  ERP["ERPNext v16 site"]
  Ingest["CLI: fetch-docs / ingest"]

  Client ==>|"MCP over HTTP /mcp"| Server
  Docs --> PG
  Safe --> PG
  Ingest --> PG
  Frappe ==>|"REST, token auth"| ERP

  classDef client fill:#e8f0fe,stroke:#3b6fd4,color:#111
  classDef mod fill:#eefaf0,stroke:#2e8b57,color:#111
  classDef store fill:#fff4e0,stroke:#d98a00,color:#111
  classDef ext fill:#fdecec,stroke:#c0392b,color:#111
  class Client client
  class Docs,Erp,Safe,Frappe mod
  class PG,Ingest store
  class ERP ext
```

Rules that shape the code (see `src/server/` and `src/modules/`):

- **By feature.** A module is `{ name, enabled(config), tools[], resources[], prompts[] }`; `src/server/modules.ts` lists them. A new tool is one file plus one line in its module's `index.ts`.
- **One-way dependencies.** `tools → builders → frappe client`. Modules do not import each other; shared services (`config`, `db`, `frappe`, `changes`) arrive through the `Context` object (`src/server/context.ts`).
- **Builders are pure.** In `customize`, a builder turns tool input into a `Change[]` (the Frappe payloads) with no I/O, so it is unit-testable without a site.
- **Stateless HTTP.** Each `/mcp` request creates a fresh MCP server and transport, so it is safe under concurrent clients.

## Setup

Prerequisites: Node.js ≥ 22, Docker (for local Postgres) or any PostgreSQL 15+ with `pgvector`, an OpenAI-compatible API key for embeddings, and — for ERP tools — an ERPNext **v16** site with an API key/secret for an authorised user.

```bash
bun install            # or: npm install
cp .env.example .env   # then edit .env (see Configuration)
npm run db:up          # local Postgres + pgvector on localhost:5433
npm run migrate        # create schema (docs index + change log)
npm run ingest -- --fetch   # download docs.frappe.io and build the search index
npm run serve          # http://127.0.0.1:8080/mcp
```

Docs-only or ERP-only operation is possible: leave `ERP_URL` or `DATABASE_URL` unset and the dependent modules stay off. ERP **writes** need both (the change log lives in Postgres).

On the ERPNext site, Server Scripts must be enabled for `erp_add_server_script` (`bench --site <site> set-config server_script_enabled 1`; on Frappe Cloud this is requested from support).

Verify the ERP connection (prints Frappe/ERPNext versions and reads Stock Settings):

```bash
npm run dev -- erp-check
```

## Configuration

All configuration is read once in `src/config/` from environment variables (a `.env` file in the working directory is loaded automatically). Copy [`.env.example`](.env.example) and fill in values; never commit `.env`.

| Variable                                                                                                 | Purpose                                                                                                                                                                                                  | Default                          |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `DATABASE_URL`                                                                                           | Postgres connection string; enables `docs` and `safety`                                                                                                                                                  | unset                            |
| `DATABASE_SSL`, `DATABASE_SSL_REJECT_UNAUTHORIZED`, `DATABASE_POOL_MAX`, `DATABASE_STATEMENT_TIMEOUT_MS` | Postgres TLS / pool / timeout                                                                                                                                                                            | pool `10`, timeout `30000`       |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL`                                                                      | Embeddings provider                                                                                                                                                                                      | unset                            |
| `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS`                                                                | Embedding model and vector size (fixed once indexed)                                                                                                                                                     | `text-embedding-3-small`, `1536` |
| `COHERE_API_KEY`, `RERANK_MODEL`                                                                         | Optional reranking                                                                                                                                                                                       | disabled, `rerank-v3.5`          |
| `DOCS_DIR`                                                                                               | Where fetched docs are stored                                                                                                                                                                            | `./docs`                         |
| `ERP_URL`, `ERP_PUBLIC_URL`, `MCP_PUBLIC_URL`                                                           | ERPNext site (how the server reaches it, and the browser URL) and this server's public URL. Enables `crud`, `customize` over **OAuth** (no API keys) |
| `ERP_TIMEOUT_MS`                                                                                         | ERPNext request timeout                                                                                                                                                                                  | `30000`                          |
| `READ_ONLY`                                                                                              | Hide every write tool                                                                                                                                                                                    | `false`                          |
| `ALLOW_DESTRUCTIVE`                                                                                      | Permit delete, cancel and merge-rename                                                                                                                                                                   | `false`                          |
| `ALLOW_SERVER_SCRIPTS`                                                                                   | Permit creating/editing Server Scripts and Script Reports                                                                                                                                                | `false`                          |
| `ALLOWED_METHODS`                                                                                        | Comma-separated allow-list for `erp_call_method`                                                                                                                                                         | empty (none)                     |
| `MCP_API_KEYS` (docs-only mode)                                                                                         | Comma-separated bearer tokens for HTTP                                                                                                                                                                   | empty                            |
| `HOST`, `PORT`                                                                                           | HTTP bind address and port                                                                                                                                                                               | `127.0.0.1`, `8080`              |
| `TOOLS`                                                                                                  | Register only some tools: module (`docs`, `crud`, `customize`, `consult`), `module:group` or tool name; `safety` always on. Groups: `crud:read/write`, `customize:fields/logic/access/output/dashboards` | empty (all)                      |
| `LOG_LEVEL`, `LOG_FORMAT`                                                                                | `debug`, `info`, `warn` or `error`; `json` for structured logs                                                                                                                                           | `info`, text                     |

With empty `MCP_API_KEYS` the HTTP server starts only on a loopback `HOST`; binding elsewhere without keys is refused at startup. ERP credentials are never returned in tool output.

## Commands

Package scripts (`package.json`) wrap the CLI (`src/cli.ts`, binary name `erpnext-docs`):

| Command                                                        | What it does                                                                     |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev -- <command>`                                     | Run any CLI command from source                                                  |
| `npm run db:up`                                                | Start the local Postgres container                                               |
| `npm run migrate`                                              | Apply pending database migrations                                                |
| `npm run fetch-docs`                                           | Download documentation into `DOCS_DIR`                                           |
| `npm run ingest [-- --force] [-- --fetch]`                     | Parse, embed and index docs (incremental unless `--force`); also runs migrations |
| `npm run search -- "<query>" [--space …] [--limit n] [--json]` | Query the index from the terminal                                                |
| `npm run dev -- status`                                        | Postgres, pgvector, embedding config and index health                            |
| `npm run dev -- erp-check`                                     | Check ERPNext connectivity and version                                           |
| `npm run serve`                                                | MCP over Streamable HTTP (`/mcp`, health at `/healthz`)                          |
| `npm run build`                                                | Bundle to `dist/cli.js`                                                          |
| `npm run typecheck` / `npm test` / `npm run format:check`      | Quality gates                                                                    |

## Connecting an MCP client

HTTP (shared server). Token is only needed when `MCP_API_KEYS` is set:

```json
{
  "mcpServers": {
    "erpnext": {
      "type": "http",
      "url": "http://localhost:8080/mcp",
      "headers": { "Authorization": "Bearer <token from MCP_API_KEYS>" }
    }
  }
}
```


Exact config keys differ slightly per client; consult the client's MCP documentation.

## Accuracy and token cost

How the server keeps answers grounded and cheap:

- **Grounding.** Server instructions tell the client never to guess names: `erp_get_doctype_meta` and `erp_search_link` first, ask the user for business choices, prefer standard settings over fields and fields over scripts. Write tools re-check names against the live site and reject unknown doctypes, fields, roles and users. Enum parameters (field types, script events, notification events) list only values that exist in Frappe v16.
- **Guided flow.** The `erpnext_configure` prompt runs complex requests as understand → ground → plan → preview → apply → verify.
- **Small outputs.** All tool output is compact JSON. `erp_get_doctype_meta` takes up to 5 doctypes per call, hides layout fields and child tables unless asked (child table names are listed), and can filter to named fields. `erp_list_docs` defaults to 10 rows; `erp_run_report` returns at most 50 rows with the total count. Previews are compact and cut very long values (e.g. base64 files).
- **Meta cache.** Doctype meta is cached per site for 5 minutes and cleared on every `erp_apply_changes` and `erp_undo_last`, so new custom fields show up immediately.
- **Fewer tools per session.** Set `TOOLS` to load only the groups a task needs. All tools together are about 10.5k tokens of definitions; clients with prompt caching pay that in full only on the first turn.

## Write workflow: preview → apply → undo

No tool changes the ERPNext site directly. Every write tool returns a **preview** and a `plan_id`; nothing happens until `erp_apply_changes`.

```mermaid
sequenceDiagram
  actor U as Consultant
  participant C as AI client
  participant S as MCP server
  participant DB as Postgres
  participant E as ERPNext
  U->>C: "Make project mandatory on Material Request Item"
  C->>S: erp_get_doctype_meta
  S->>E: read live fields
  C->>S: erp_set_property(...)
  S->>E: checks (field exists, existing setter)
  S->>DB: store plan (status pending)
  S-->>C: PREVIEW + plan_id
  C-->>U: show preview
  U->>C: confirm
  C->>S: erp_apply_changes(plan_id)
  S->>E: execute each change
  S->>DB: log change + its inverse
  U->>C: "undo that"
  C->>S: erp_undo_last
  S->>E: run inverses, newest first
```

- Plans expire after 1 hour. A plan can only be applied once; an undone plan can be re-applied.
- Records are created idempotently: if a record with the same name exists it is updated, and undo restores the previous values.
- Irreversible: `erp_cancel_doc`, merge renames, `erp_apply_workflow`, `erp_call_method`. `erp_undo_last` refuses a plan that contains them and says which.
- `erp_export_changes` returns a handover summary plus a fixtures JSON of the customisation records (Custom Field, Property Setter, Workflow, Server/Client Script, Notification, Role, Custom DocPerm, Print Format, Report, Translation) as they currently exist on the site.
- Guardrails (`READ_ONLY`, `ALLOW_DESTRUCTIVE`, `ALLOW_SERVER_SCRIPTS`, `ALLOWED_METHODS`) are enforced when a plan is created and again when it is applied.

## Project structure

```text
src/
├── cli.ts                 # CLI commands only
├── config/                # env schema, split per feature (docs.ts, erp.ts, index.ts)
├── server/                # MCP plumbing: create-server, define-tool, context, http, modules
├── db/                    # pool.ts, migrate.ts, migrations/001_docs, 002_nav, 003_changelog
├── shared/                # errors, logger, change.ts (Change/Plan types and preview rendering)
└── modules/
    ├── docs/              # ingest/, search/, tools/, resources/, prompts/
    ├── frappe/            # HTTP client, error parsing, doctype meta (no MCP code)
    ├── crud/              # tools/ (one file per tool)
    ├── customize/         # tools/, builders/ (pure payload builders), lookup.ts
    └── safety/            # store (plans + guards), engine (apply/undo/export), tools/
```

Reference checkouts, git-ignored and read-only: `erpnext/` (tag `v16.9.1`), `frappe/` (tag `v16.11.0`, the last v16 release before ERPNext 16.9.1) and `mcp-erpnext/` (third-party MCP, MIT; do not import from it). Verify doctype field names and options against `frappe/` and `erpnext/` instead of memory.

## Database and migrations

All tables live in schema `erpdocs`. Migrations are ordered files in `src/db/migrations/` registered in `index.ts`; `migrate` applies pending ones under an advisory lock (safe to run concurrently or repeatedly).

| Migration       | Adds                                                                          |
| --------------- | ----------------------------------------------------------------------------- |
| `001_docs`      | pages, sections/chunks, vectors, search indexes                               |
| `002_nav`       | docs sidebar tree and page `nav_path`                                         |
| `003_changelog` | `plans` (preview/apply state) and `change_log` (each change with its inverse) |

`serve` refuses to start if the schema is missing or outdated and tells you to run `migrate`. The embedding dimension is stored at first ingest; changing `EMBEDDING_DIMENSIONS` or the model afterwards requires re-indexing (`ingest --force`) on a fresh schema.

## Deployment

Docker runs everything: Postgres 18 + pgvector, migrations (automatic) and the server (Node 24).

**Development** (live reload on `src/`, DB on `localhost:5433`):

```bash
cp .env.example .env                                         # fill OPENAI_API_KEY, ERP_*
docker compose -f docker-compose.yml -f compose.dev.yml up   # http://localhost:8080/mcp, key "dev"
docker compose -f docker-compose.yml -f compose.dev.yml run --rm ingest   # once: build docs index
```

Or run only the DB in Docker and the server on your machine: `docker compose -f docker-compose.yml -f compose.dev.yml up -d db`.

**Production** (DB not exposed, server behind HTTPS):

```bash
cp .env.example .env        # set POSTGRES_PASSWORD, MCP_API_KEYS, OPENAI_API_KEY, ERP_*
docker compose up -d        # db → migrate → mcp
docker compose run --rm ingest   # first time, then on a schedule (incremental)
```

Updating: `git pull && docker compose up -d --build`. Migrations run before the server starts. For a managed Postgres, set `DATABASE_URL` in `.env`, remove the `db` service and the `environment.DATABASE_URL` lines. The image health check calls `/healthz`, which also pings the database.

Production checklist: HTTPS in front; strong `MCP_API_KEYS` and `POSTGRES_PASSWORD`; dedicated ERPNext API user with only the roles needed; `READ_ONLY=true` on any site where changes must not be made through the tool; leave `ALLOW_DESTRUCTIVE` and `ALLOW_SERVER_SCRIPTS` off unless needed; test changes on a test site and move them to live via `erp_export_changes`.

## Tests and quality

```bash
npm run typecheck
npm test               # node:test via tsx; tests sit next to the code (*.test.ts)
npm run format:check
```

Coverage focuses on the risky pure logic: payload builders, apply/undo inverses, guardrails, error parsing, docs chunking and ranking. There are no automated tests against a live ERPNext site.

## Troubleshooting

| Symptom                                                 | Cause / fix                                                                              |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `Database is not initialised` / `schema is out of date` | Run `npm run migrate`                                                                    |
| `MCP_API_KEYS is required when HOST is …`               | Binding to a non-loopback host needs at least one token                                  |
| `401 unauthorized` from `/mcp`                          | Missing or wrong `Authorization: Bearer <token>`                                         |
| Docs tools missing                                      | `DATABASE_URL` not set, or nothing ingested yet (`npm run dev -- status`)                |
| ERP tools missing                                       | `ERP_URL` not set; write tools are also hidden when `READ_ONLY=true`                     |
| `ERP writes need both ERP_URL and DATABASE_URL`         | The change log needs Postgres; set both                                                  |
| `ERPNext 401/403 …`                                     | Sign in again; your ERPNext user may lack the needed roles                              |
| `… is disabled on this server`                          | Set `ALLOW_DESTRUCTIVE` / `ALLOW_SERVER_SCRIPTS`, or add the method to `ALLOWED_METHODS` |
| `Plan … expired` / `… is applied; cannot apply`         | Plans last 1 hour and apply once; ask for a fresh preview                                |
| Change failed midway                                    | The error lists what was applied; call `erp_undo_last`, fix the cause, preview again     |
| `erp-check` warns about version                         | The tool targets ERPNext/Frappe v16                                                      |
| Server Script rejected by the site                      | Enable `server_script_enabled` on the bench/site                                         |

Logs go to stderr/stdout via `src/shared/logger.ts`; set `LOG_LEVEL=debug` or `LOG_FORMAT=json` for more detail. Credentials and full document bodies are not logged.

## Visuals

This is a headless server with no UI of its own, so there are no application screenshots or GIFs; the two Mermaid diagrams above render natively on GitHub. If a client-side walkthrough is added later, store captures under a dedicated assets folder that is **not** `DOCS_DIR` (the docs fetcher manages that directory), and never include real site URLs or data.

## ERP access: OAuth (no API keys)

With `ERP_URL` set, `/mcp` requires an OAuth sign-in; ERPNext (Frappe v16) is the authorization server and every ERP call runs as the signed-in user, with that user's permissions. `MCP_API_KEYS` applies only when ERP is off.

1. Set `ERP_URL` (how the server reaches ERPNext), `ERP_PUBLIC_URL` (the same site as your browser sees it) and `MCP_PUBLIC_URL` (this server as clients see it, e.g. `http://localhost:8090`).
2. Add the server in an OAuth-capable client, with no headers: `claude mcp add --transport http erpnext http://localhost:8090/mcp`, then run `/mcp` in Claude Code and choose **Authenticate**.
3. The browser opens ERPNext's login and consent page. Sign in as an ERPNext user; the tools then act as that user.

The server publishes OAuth metadata at `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server` (Frappe's metadata with browser-reachable URLs). The server is HTTP-only (there is no stdio mode).
