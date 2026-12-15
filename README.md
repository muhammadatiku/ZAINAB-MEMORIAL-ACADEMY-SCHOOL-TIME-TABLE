# Zainab Memorial Academy timetable

Logins: admin / ZMAK123 | students: ss2 / ZMA-SS2 (same pattern per class) | demo teacher: teacher / teacher123. Change them in Admin after first login.

The browser application is a React/Vite project inside `packages/client`. The Express API and server-side business logic live inside `packages/server`.

## Local development

- Install dependencies from the repository root with `bun install`.
- Run both frontend and backend with `bun run dev`.
- Build and run the production app locally with `bun start`.
- The server listens on `PORT` (defaults to `3000`). The Vite development proxy reads `PORT` from `packages/server/.env`.
- API base URL: `/api`. Endpoints include `GET /ping`, `POST /login`, `GET /state`, `PUT /state`, and `POST /test-email`.
- The OpenAPI specification is served at `/api/openapi.yaml` and maintained in `packages/server/src/swagger/openapi.yaml`.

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

Open `http://localhost:3000/` for the frontend. The backend is served from the same host: check it at `http://localhost:3000/api/ping`; API routes use the `/api` prefix and documentation is at `http://localhost:3000/api/v1/docs`. Replace the placeholder values with your real MongoDB URI and a unique secret; do not commit them. Allow the machine running Docker in MongoDB Atlas Network Access.

## Deploy to Render with Docker

The root [Dockerfile](./Dockerfile) builds the frontend and serves it with the API from one Render web service. The [Render Blueprint](./render.yaml) creates this service and prompts for required secrets.

1. Push this repository to GitHub and connect it to Render, or use Render's Blueprint flow to apply `render.yaml`.
2. Set `PROD_MONGO_URI` to the production MongoDB connection string in Render's environment settings. Do not put the production URI in the repository or Docker image.
3. Configure MongoDB Atlas Network Access to allow connections from the Render service. Use Render static outbound IPs if available on the selected plan; otherwise configure an appropriate Atlas IP access rule.
4. Set a strong `DOCS_PASSWORD` in Render. Render generates `JWT_SECRET` from the Blueprint.
5. Deploy. The health check is `/api/ping`; the frontend is available at the root of the Render URL, and API routes use `/api` on that same URL.

Production timetable state is stored in the `timetable_states` collection in the `zainab_memorial_academy` database selected by the server, so it survives container restarts. The separate `users` collection uses the same MongoDB database. Local development uses `zainab_memorial_academy_dev` when MongoDB is available, or `state.json` when it is not.

Optional email delivery uses `BREVO_API_KEY` and `MAIL_FROM`. Without those settings, email is logged as a dry run.
