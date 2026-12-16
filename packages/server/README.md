# Zainab Memorial Academy server

The root workspace installs dependencies and builds the React client. From the repository root, run:

```bash
bun install
bun start
```

The server listens on port `3000` by default and binds to all interfaces for container hosting. Set `PORT` to change it. For development, run both the API and React client with `bun run dev` from the repository root.

For local configuration, create a `.env` file in this directory. Production requires `PROD_MONGO_URI`; timetable data is stored in MongoDB rather than the container filesystem. See the repository [deployment instructions](../../README.md#deploy-to-render-with-docker).

Emails use the Brevo API (`BREVO_API_KEY` and `MAIL_FROM`) and are rendered from `src/templates/email.pug` using the school colors and typography. Without both email settings, the admin-only `POST /api/test-email` endpoint logs a dry-run instead of sending.
