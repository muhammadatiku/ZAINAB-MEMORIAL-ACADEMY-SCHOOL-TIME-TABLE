import path from "path";
import { fileURLToPath } from "url";
import { config } from "dotenv";
const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(serverDirectory, ".env") });
process.env.TZ = process.env.TZ || "Africa/Lagos";

import express from "express";
import cors from "cors";
import authRoutes from "./src/routes/auth.Routes";
import userRoutes from "./src/routes/user.Routes";
import timetableRoutes from "./src/routes/timetable.Routes";
import swaggerRoutes from "./src/routes/swagger.Route";

const app = express();

const apiBase = "/api/v1";
app.use(express.json());
app.use(cors({ origin: true, credentials: true }));

// serve swagger UI at /api/v1/docs
app.use(`${apiBase}/docs`, swaggerRoutes);
// Mount routes
app.use(`${apiBase}/auth`, authRoutes);
app.use(`${apiBase}/users`, userRoutes);
app.use("/api", timetableRoutes);

const clientDist = path.resolve(serverDirectory, "../client/dist");
app.use(express.static(clientDist));
app.use((request, response, next) => {
  if (request.path.startsWith("/api/") || request.path.startsWith("/api/v1/")) return next();
  if (request.method !== "GET") return next();
  response.sendFile(path.join(clientDist, "index.html"), error => {
    if (error) next(error);
  });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, "0.0.0.0", () => {
  console.log(`School timetable server running on port ${port}`);
  console.log(`API documentation: http://localhost:${port}/api/v1/docs`);
});

export default app;