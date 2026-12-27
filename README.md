# Zainab Memorial Academy timetable

The app requires sign-in. Teachers can register their own accounts; their role is always `teacher`. Administrator access comes from the stored account's `role` and is never selectable during public registration. Newly registered teachers appear in the admin dashboard and must be assigned subjects and classes before their timetable is shown. Teachers have a read-only dashboard for their assigned lessons; administrators can manage the timetable and staff.

The browser application is a React/Vite project inside `packages/client`. The Express API and server-side business logic live inside `packages/server`.

## Local development

- Install dependencies from the repository root with `bun install`.
- Run both frontend and backend side by side with `bun run dev`.
- Run only the API with `bun run dev:server` or only the Vite client with `bun run dev:client` (the client proxies `/api` requests to the server port).
- Build and run the production app locally with `bun start`.
- The API listens on `PORT` (defaults to `3000`; the checked-in development environment uses `3001`). Vite runs on port `5173` by default.
- API base URL: `/api`. Public routes include `GET /ping`, `POST /login` (signs in a stored admin or teacher account), `POST /teacher/login` (teacher-only compatibility endpoint), and `POST /register` (teacher sign-up). Authenticated routes include `GET /me`, `GET /teacher/dashboard`, `GET/PUT /state`, and admin-only CRUD routes: `GET/POST /teachers`, `GET/PUT/DELETE /teachers/:email`, `GET/POST /classes`, `GET/PUT/DELETE /classes/:name`, `GET/POST /courses`, `GET/PUT/DELETE /courses/:name`, and `GET/POST /timetables`, `GET/PUT/DELETE /timetables/:className`.
- The OpenAPI specification is served at `/api/openapi.yaml` and maintained in `packages/server/src/swagger/openapi.yaml`.

Set a long, random `JWT_SECRET` on the server. Sign-in verifies the stored account password and uses that account's `role` (`admin` or `teacher`) to select the dashboard. Public registration always creates a teacher account. Provision an administrator in the `accounts` collection (or local `accounts.json`) with a bcrypt `passwordHash` and `role: "admin"`; never accept an admin role from public registration. When MongoDB is configured, accounts are stored in the `accounts` collection. Without MongoDB, local development stores accounts in `accounts.json` beside `state.json`.

## Deploy frontend to GitHub Pages

GitHub Pages hosts only the React/Vite frontend. The Express API must be deployed separately, for example to Render.

### Required configuration

| Location | Name | Value |
| --- | --- | --- |
| Repository Actions **Variables** | `API_BASE_URL` | Public API origin, for example `https://your-api.example.com` (no trailing `/api`) |
| Repository Actions **Secrets** | `MAILER_TRIGGER_SECRET` | The same long random secret configured on the API server |
| Render/environment | `PROD_MONGO_URI` | MongoDB production connection string |
| Render/environment | `JWT_SECRET` | Long random authentication signing secret |
| Render/environment | `BREVO_API_KEY` | Brevo API key, if email alerts are used |
| Render/environment | `MAIL_FROM` | Brevo sender address, if email alerts are used |
| Render/environment | `MAILER_TRIGGER_SECRET` | Same value as the Actions secret |

### Deployment steps

1. Deploy the API and MongoDB. The API health check must succeed at `https://your-api.example.com/api/ping`.
2. In the repository, open **Settings → Secrets and variables → Actions → Variables** and add `API_BASE_URL`.
3. Open **Settings → Secrets and variables → Actions → Secrets** and add `MAILER_TRIGGER_SECRET`.
4. Open **Settings → Pages** and select **GitHub Actions** as the build and deployment source.
5. Push to `main`, or open **Actions → Deploy frontend to GitHub Pages → Run workflow**.
6. Open the published `https://<owner>.github.io/<repository>/` URL. GitHub Pages may take a few minutes to finish deploying.

The workflow sets `VITE_BASE_PATH` for the repository subpath and passes `VITE_API_BASE_URL` into the Vite build. Never put MongoDB credentials, JWT secrets, Brevo keys, or the mailer trigger secret in `API_BASE_URL` or any `VITE_*` variable.

### Scheduled email alerts

The `Send timetable emails` workflow runs weekdays at five-minute intervals. Its schedule uses UTC and the server evaluates timetable times in the `Africa/Lagos` timezone.

1. Configure `BREVO_API_KEY`, `MAIL_FROM`, `JWT_SECRET`, and `MAILER_TRIGGER_SECRET` on the API server.
2. Add the same `MAILER_TRIGGER_SECRET` as a GitHub Actions repository secret.
3. Add `API_BASE_URL` as a GitHub Actions repository variable.
4. Enable the desired digest/start/end alerts in the application's **Alerts** tab.
5. Use **Actions → Send timetable emails → Run workflow** to trigger it manually.

GitHub scheduled workflows may be delayed. Also note that GitHub Actions may disable scheduled workflows automatically after prolonged repository inactivity. The manual workflow remains available while it is enabled.

### Deployment troubleshooting

- **Frontend returns network/API errors:** confirm `API_BASE_URL` contains only the API origin and that `/api/ping` is publicly reachable.
- **CORS errors:** confirm that the API is reachable and that its CORS configuration permits the GitHub Pages frontend origin.
- **Pages build exits at API_BASE_URL:** add or update the `API_BASE_URL` repository Actions variable, then rerun the workflow.
- **Scheduled mailer returns 401:** make sure the Render/API `MAILER_TRIGGER_SECRET` and GitHub Actions secret have exactly the same value.
- **Scheduled mailer returns 503:** configure `MAILER_TRIGGER_SECRET` on the API server and redeploy it.
- **No MongoDB data:** verify `PROD_MONGO_URI`, MongoDB Atlas network access, and the server database permissions.

## Run the Docker image locally

From the repository root, build and run the combined frontend/API container:

```sh
docker build -t zma-timetable .
docker run --rm -p 3000:3000 \
  -e NODE_ENV=production \
  -e PROD_MONGO_URI='YOUR_PRODUCTION_MONGODB_URI' \
  -e JWT_SECRET='YOUR_LONG_RANDOM_SECRET' \
  zma-timetable
```

Open `http://localhost:3000/` for the frontend. The backend is served from the same host: check it at `http://localhost:3000/api/ping`; API routes use the `/api` prefix and documentation is at `http://localhost:3000/api/v1/docs`. Replace the MongoDB placeholder with your real connection string and allow the machine running Docker in MongoDB Atlas Network Access.

## Deploy to Render with Docker

The root [Dockerfile](./Dockerfile) builds the frontend and serves it with the API from one Render web service. The [Render Blueprint](./render.yaml) creates this service and prompts for required secrets.

1. Push this repository to GitHub and connect it to Render, or use Render's Blueprint flow to apply `render.yaml`.
2. Set `PROD_MONGO_URI`, `JWT_SECRET`, `BREVO_API_KEY`, `MAIL_FROM`, and `MAILER_TRIGGER_SECRET` in Render's environment settings. Do not put secrets in the repository or Docker image.
3. Configure MongoDB Atlas Network Access to allow connections from the Render service. Use Render static outbound IPs if available on the selected plan; otherwise configure an appropriate Atlas IP access rule.
4. Deploy. The health check is `/api/ping`; the frontend is available at the root of the Render URL, and API routes use `/api` on that same URL.

Timetable state and teacher accounts are stored in the `timetable_states` and `accounts` collections in the `zainab_memorial_academy` database selected by the server, so they survive container restarts. Local development uses `zainab_memorial_academy_dev` when MongoDB is available, or `state.json` and `accounts.json` when it is not.

The scheduled GitHub Action calls `/api/internal/scheduled-mailer` using `MAILER_TRIGGER_SECRET`. The API sends email through Brevo using its `BREVO_API_KEY` and `MAIL_FROM` settings.
