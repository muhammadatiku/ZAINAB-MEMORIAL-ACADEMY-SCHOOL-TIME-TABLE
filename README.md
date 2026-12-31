# Zainab Memorial Academy timetable

The app requires sign-in. Teachers can register their own accounts; their role is always `teacher`. Administrator access comes from the stored account's `role` and is never selectable during public registration. Newly registered teachers appear in the admin dashboard and must be assigned subjects and classes before their timetable is shown. Teachers have a read-only dashboard for their assigned lessons; administrators can manage the timetable and staff.

The browser application is a React/Vite project inside `packages/client`. The Express API and server-side business logic live inside `packages/server`.

## Local development

- Install dependencies from the repository root with `bun install`.
- Run both frontend and backend side by side with `bun run dev`.
- Run only the API with `bun run dev:server` or only the Vite client with `bun run dev:client` (the client proxies `/api` requests to the server port).
- Run the API locally with `bun start`; run the frontend separately with `bun run dev:client`.
- The API listens on `PORT` (defaults to `3000`; the checked-in development environment uses `3001`). Vite runs on port `5173` by default.
- API base URL: `/api`. Public routes include `GET /ping`, `POST /login` (signs in a stored admin or teacher account), `POST /teacher/login` (teacher-only compatibility endpoint), and `POST /register` (teacher sign-up). Authenticated routes include `GET /me`, `GET /teacher/dashboard`, `GET/PUT /state`, and admin-only CRUD routes: `GET/POST /teachers`, `GET/PUT/DELETE /teachers/:email`, `GET/POST /classes`, `GET/PUT/DELETE /classes/:name`, `GET/POST /courses`, `GET/PUT/DELETE /courses/:name`, and `GET/POST /timetables`, `GET/PUT/DELETE /timetables/:className`.
- The OpenAPI specification is served at `/api/openapi.yaml` and maintained in `packages/server/src/swagger/openapi.yaml`.

Set a long, random `JWT_SECRET` on the server. Sign-in verifies the stored account password and uses that account's `role` (`admin` or `teacher`) to select the dashboard. Public registration always creates a teacher account. Provision an administrator in the `accounts` collection (or local `accounts.json`) with a bcrypt `passwordHash` and `role: "admin"`; never accept an admin role from public registration. When MongoDB is configured, accounts are stored in the `accounts` collection. Without MongoDB, local development stores accounts in `accounts.json` beside `state.json`.

## Deploy frontend and backend to Render

The Render Blueprint deploys two separate services: a static React/Vite frontend and a Docker-based Express API. The API Dockerfile is [packages/server/Dockerfile](./packages/server/Dockerfile), and both services are defined in [render.yaml](./render.yaml).

### Required configuration

| Location | Name | Value |
| --- | --- | --- |
| Render Static Site environment | `VITE_API_BASE_URL` | Public API URL, for example `https://zmak-timetable-remainder.onrender.com/api` (the `/api` suffix is optional) |
| Repository Actions **Variables** | `API_BASE_URL` | Optional override for the scheduled mailer; defaults to the Render API URL above |
| Repository Actions **Secrets** | `MAILER_TRIGGER_SECRET` | The same long random secret configured on the API server |
| Render/environment | `PROD_MONGO_URI` | MongoDB production connection string |
| Render/environment | `JWT_SECRET` | Long random authentication signing secret |
| Render/environment | `BREVO_API_KEY` | Brevo API key, if email alerts are used |
| Render/environment | `MAIL_FROM` | Brevo sender address, if email alerts are used |
| Render/environment | `MAILER_TRIGGER_SECRET` | Same value as the Actions secret |

### Deployment steps

1. Connect the GitHub repository to Render and create a Blueprint deployment from `render.yaml`.
2. Configure `PROD_MONGO_URI`, `JWT_SECRET`, `BREVO_API_KEY`, `MAIL_FROM`, and `MAILER_TRIGGER_SECRET` on the API service. Do not put secrets in the repository or Docker image.
3. Confirm the Static Site's `VITE_API_BASE_URL` matches the public API URL, including `/api` if desired. If your API uses a different host, set its URL as the GitHub Actions `API_BASE_URL` repository variable too.
4. Add `MAILER_TRIGGER_SECRET` as a GitHub Actions repository secret, using the same value as the API service.
5. Deploy both services. Confirm `/api/ping` is reachable on the API URL, then open the generated Static Site URL.

The static site is built with `/` as its base path and rewrites unknown routes to `index.html` for client-side navigation. Never put MongoDB credentials, JWT secrets, Brevo keys, or the mailer trigger secret in the static site's environment variables.

If configuring the Render Static Site manually, use these exact settings:

| Setting | Value |
| --- | --- |
| Root Directory | `packages/client` |
| Build Command | `npm install && npm run build` |
| Publish Directory | `dist` |

The publish directory is relative to the root directory. Do not enter `packages/client/` as the publish directory; the build output is `packages/client/dist` from the repository root, or simply `dist` with the client root directory set.

### Scheduled email alerts

The `Send timetable emails` workflow calls the API's protected `/api/internal/scheduled-mailer` endpoint every five minutes on weekdays, between 06:00 and 11:55 UTC. It uses the configured `API_BASE_URL`, or defaults to `https://zmak-timetable-remainder.onrender.com/api`. The server evaluates timetable times in the `Africa/Lagos` timezone. Enable the master **Alerts switched ON for teachers** setting and the desired digest/start/end alerts in the admin dashboard for emails to be sent.

1. Configure `BREVO_API_KEY`, `MAIL_FROM`, `JWT_SECRET`, and `MAILER_TRIGGER_SECRET` on the API server.
2. Add the same `MAILER_TRIGGER_SECRET` as a GitHub Actions repository secret.
3. If the API URL differs from `https://zmak-timetable-remainder.onrender.com/api`, set `API_BASE_URL` as a GitHub Actions repository variable.
4. Enable the desired digest/start/end alerts in the application's **Alerts** tab.
5. Use **Actions → Send timetable emails → Run workflow** to trigger it manually.

GitHub scheduled workflows may be delayed. Also note that GitHub Actions may disable scheduled workflows automatically after prolonged repository inactivity. The manual workflow remains available while it is enabled.

### Deployment troubleshooting

- **Frontend returns network/API errors:** confirm `VITE_API_BASE_URL` points to the API host and that `/api/ping` is publicly reachable.
- **Sign-in reports an invalid JSON response:** confirm the Static Site's `VITE_API_BASE_URL` points to the deployed API.
- **CORS errors:** confirm that the API is reachable and permits requests from the Render Static Site origin.
- **Static Site build fails:** confirm its root directory is `packages/client` and its build command is `npm install && npm run build`.
- **Scheduled mailer returns 401:** make sure the Render/API `MAILER_TRIGGER_SECRET` and GitHub Actions secret have exactly the same value.
- **Scheduled mailer returns 503:** configure `MAILER_TRIGGER_SECRET` on the API server and redeploy it.
- **No MongoDB data:** verify `PROD_MONGO_URI`, MongoDB Atlas network access, and the server database permissions.

## Run the backend Docker image locally

Build and run the API container from the server directory:

```sh
docker build -t zma-timetable-api packages/server
docker run --rm -p 3000:3000 \
  -e NODE_ENV=production \
  -e PROD_MONGO_URI='YOUR_PRODUCTION_MONGODB_URI' \
  -e JWT_SECRET='YOUR_LONG_RANDOM_SECRET' \
  zma-timetable-api
```

Check the API at `http://localhost:3000/api/ping`; API routes use the `/api` prefix and documentation is at `http://localhost:3000/api/v1/docs`. Replace the MongoDB placeholder with your real connection string and allow the machine running Docker in MongoDB Atlas Network Access.

## Deploy the API to Render with Docker

The [Render Blueprint](./render.yaml) deploys the API from `packages/server/Dockerfile` separately from the static frontend and prompts for required secrets.

1. Push this repository to GitHub and connect it to Render, or use Render's Blueprint flow to apply `render.yaml`.
2. Set `PROD_MONGO_URI`, `JWT_SECRET`, `BREVO_API_KEY`, `MAIL_FROM`, and `MAILER_TRIGGER_SECRET` in the API service's Render environment. Do not put secrets in the repository or Docker image.
3. Configure MongoDB Atlas Network Access to allow connections from the Render service. Use Render static outbound IPs if available on the selected plan; otherwise configure an appropriate Atlas IP access rule.
4. Deploy. The API health check is `/api/ping`; the frontend is served by the separate Render Static Site.

Timetable state and teacher accounts are stored in the `timetable_states` and `accounts` collections in the `zainab_memorial_academy` database selected by the server, so they survive container restarts. Local development uses `zainab_memorial_academy_dev` when MongoDB is available, or `state.json` and `accounts.json` when it is not.

The scheduled GitHub Action calls `/api/internal/scheduled-mailer` using `MAILER_TRIGGER_SECRET`. The API sends email through Brevo using its `BREVO_API_KEY` and `MAIL_FROM` settings.
