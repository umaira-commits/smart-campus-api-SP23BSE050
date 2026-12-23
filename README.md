# Smart Campus Service Request API

A REST API where students submit service requests (IT support, maintenance, library, transport,
lost & found, facilities) and administrators assign them and track them to completion.

Built with **Node.js, Express, MongoDB (Mongoose) and JWT authentication**.

## Requirements

- Node.js 18 or newer
- A MongoDB server (local install or a free MongoDB Atlas cluster)
- Optional: Postman or Thunder Client for trying the API by hand

## Setup

```bash
npm install
cp .env.example .env        # on Windows: copy .env.example .env
npm run seed                # creates demo users and requests
npm start                   # http://localhost:3000
```

Demo accounts created by `npm run seed`:

| Role | Email | Password |
|---|---|---|
| Administrator | admin@campus.edu | Admin@123 |
| Student | ali@campus.edu | Student@123 |
| Student | sara@campus.edu | Student@123 |

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Starts the API |
| `npm run dev` | Starts the API and restarts it when files change |
| `npm run seed` | Resets the database with demo data |
| `npm test` | Runs the tests in `tests/` (starts a temporary in-memory MongoDB; the first run downloads it, so it needs internet) |
| `npm run lint` | Runs ESLint |

To run the tests against a MongoDB you already have, set `TEST_MONGODB_URI`, for example
`mongodb://127.0.0.1:27017`. The tests use their own temporary database.

## How the API should behave

### Roles

- **Student**: registers, logs in, creates requests, and can see, edit and delete **only their own** requests
  (editing and deleting are allowed only while a request is still `Submitted`).
- **Administrator**: can see every request, edit any request, change its status, assign it, delete it,
  and read the statistics. Administrators are created by `npm run seed`; registration always creates a student.

### Request life cycle

```
Submitted -> Assigned -> In Progress -> Resolved -> Closed
```

A request moves forward one step at a time. It cannot skip a step, go backwards or repeat a status.
**Open** statuses are `Submitted`, `Assigned` and `In Progress`. **Finished** statuses are `Resolved` and `Closed`.

### Endpoints

All `/api/requests` endpoints need the header `Authorization: Bearer <token>`.

| Method | Path | Who | Description |
|---|---|---|---|
| POST | `/api/auth/register` | anyone | Create a student account |
| POST | `/api/auth/login` | anyone | Returns `{ token, user }` |
| GET | `/api/auth/me` | logged in | Returns `{ user }` |
| POST | `/api/requests` | logged in | Create a request: `category`, `description`, optional `priority` |
| GET | `/api/requests` | logged in | List requests. Query: `status`, `category`, `page` (default 1), `limit` (default 10, max 50). Returns `{ data, page, limit, total }` |
| GET | `/api/requests/:id` | owner or admin | One request: `{ request }` |
| PUT | `/api/requests/:id` | owner or admin | Edit `category`, `description`, `priority` |
| PATCH | `/api/requests/:id/status` | admin | Body `{ status }` |
| PATCH | `/api/requests/:id/assign` | admin | Body `{ assignedTo }`, moves the request to `Assigned` |
| DELETE | `/api/requests/:id` | owner or admin | Returns 204 |
| GET | `/api/requests/stats/unresolved-by-category` | admin | Number of unresolved (open) requests in each category: `{ data: [{ category, count }] }` sorted by category |

Categories: `IT Support`, `Maintenance`, `Library`, `Transport`, `Lost & Found`, `Facilities`.
Priorities: `Low`, `Medium` (default), `High`.

### Status codes

`200`/`201`/`204` success, `400` invalid input, `401` missing or invalid token, `403` not allowed,
`404` not found, `409` conflict, `500` unexpected server error.

## Project structure

```
src/
  app.js                 Express app (routes + middleware)
  server.js              Connects to MongoDB and starts listening
  config.js              Settings read from .env
  seed.js                Demo data
  middleware/            authenticate, requireAdmin, errorHandler
  models/                User, ServiceRequest
  routes/                auth, requests
  utils/                 constants, workflow rules, async helper
tests/                   Jest + Supertest
```

## Working in this repository

Keep file names, routes and response shapes as they are. Your submission may be checked automatically,
so changing them can break the checks.
