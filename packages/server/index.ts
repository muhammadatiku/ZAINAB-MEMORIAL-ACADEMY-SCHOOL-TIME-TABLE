import path from "path";
import { fileURLToPath } from "url";
import { config } from "dotenv";
const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(serverDirectory, ".env") });
process.env.TZ = process.env.TZ || "Africa/Lagos";

import express from "express";
import cors from "cors";
import timetableRoutes from "./src/routes/timetable.Routes";
import swaggerRoutes from "./src/routes/swagger.Route";

const app = express();

const apiBase = "/api/v1";
app.use(express.json());
app.use(cors({ origin: true, credentials: true }));

// serve swagger UI at /api/v1/docs
app.use(`${apiBase}/docs`, swaggerRoutes);
app.use("/api", timetableRoutes);

const port = Number(process.env.PORT || 3000);
app.listen(port, "0.0.0.0", () => {
  console.log(`School timetable server running on port ${port}`);
  console.log(`API documentation: http://localhost:${port}/api/v1/docs`);
});

export default app;