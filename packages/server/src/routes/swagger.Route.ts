import express from "express";
import swaggerUi from "swagger-ui-express";
import YAML from "yamljs";
import path from "path";

const router = express.Router();

// Load YAML file
const swaggerPath = path.join(__dirname, "../swagger/openapi.yaml");
const swaggerDocument = YAML.load(swaggerPath);

const options = {
  explorer: true,
  swaggerOptions: {
    persistAuthorization: false,
  },
  customSiteTitle: "School Timetable API Docs",
};

router.use("/", swaggerUi.serve, swaggerUi.setup(swaggerDocument, options));

export default router;