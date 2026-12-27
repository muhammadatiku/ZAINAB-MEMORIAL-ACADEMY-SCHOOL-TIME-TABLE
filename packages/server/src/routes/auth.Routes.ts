import { Router } from "express";
import {
  createAuthController,
  requireAuth,
} from "../controllers/auth.Controller";

type AuthRouteDependencies = Parameters<typeof createAuthController>[0];

export function createAuthRoutes(dependencies: AuthRouteDependencies) {
  const router = Router();
  const controller = createAuthController(dependencies);

  router.post("/login", controller.login);
  router.post("/register", controller.register);
  router.post("/teacher/login", controller.teacherLogin);
  router.get("/me", requireAuth, controller.currentUser);

  return router;
}
