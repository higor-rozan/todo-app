# Todo App

A todo list built with [Laravel for Rust](https://laravel.com/rust/docs): a JSON REST API, an OpenAPI document with Swagger UI, and an Inertia + React + TypeScript + Tailwind page that uses the API.

## Requirements

- Rust 1.99+, Node 22.18+ (or 24.11+), Docker
- The `laravel` CLI (optional, `cargo run -- <command>` works too)

## Run it

```sh
laravel key:generate      # or: cargo run -- key:generate; creates .env from .env.example and sets APP_KEY
docker compose up -d      # Postgres 17, published on 127.0.0.1:5432 only
npm install
laravel migrate           # or: cargo run -- migrate
laravel dev               # or: npm run dev (Rust server, queue worker, and Vite)
```

`key:generate` refuses to replace a key that's already set, so running it again won't overwrite yours. Without an `APP_KEY` the todo page at `/` responds with `500`. `DATABASE_URL` in `.env.example` already points at the Docker Postgres.

For a production-style run, build the assets once and start the server: `npm run build && cargo run`.

## URLs

| What | URL |
| --- | --- |
| Todo UI | http://localhost:8000/ |
| REST API | http://localhost:8000/api/todos |
| Swagger UI | http://localhost:8000/api/docs |
| OpenAPI 3.1 JSON | http://localhost:8000/api/docs/openapi.json |

## API

| Method | URI | Result |
| --- | --- | --- |
| `GET` | `/api/todos?completed=true\|false` | `200`, newest first; the filter is optional |
| `POST` | `/api/todos` | `201` with the todo, `422` on invalid input, `400` if the body isn't JSON |
| `GET` | `/api/todos/{todo}` | `200`, or `404` |
| `PUT` | `/api/todos/{todo}` | `200`; replaces `title`, `description`, `completed` (`422`/`400` as for `POST`) |
| `PATCH` | `/api/todos/{todo}` | `200`; changes only the fields sent (`"description": null` clears it; `422`/`400` as for `POST`) |
| `DELETE` | `/api/todos/{todo}` | `204` |

## Tests and checks

```sh
cargo test                   # needs the Docker Postgres running
cargo clippy --all-targets
cargo fmt --check
npm run types:check
npm run check
npm test                     # React component tests (Vitest + Testing Library, mocked fetch)
```

The tests read `DATABASE_URL` from `.env`, and Laravel runs them against numbered copies of that database (`todo_app_1`, `todo_app_2`, ...), each test in a rolled-back transaction, so your development data isn't touched.
