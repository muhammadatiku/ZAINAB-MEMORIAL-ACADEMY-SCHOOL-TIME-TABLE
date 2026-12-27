import { Router } from "express";
import { requireAdmin } from "../controllers/auth.Controller";
import {
  createUserController,
  type UserControllerDependencies,
} from "../controllers/user.Controller";

export function createUserRoutes(dependencies: UserControllerDependencies) {
  const router = Router();
  const controller = createUserController(dependencies);

  router.get("/", requireAdmin, controller.getUsers);
  router.post("/", requireAdmin, controller.createUser);
  router.get("/:email", requireAdmin, controller.getUser);
  router.put("/:email", requireAdmin, controller.updateUser);
  router.delete("/:email", requireAdmin, controller.deleteUser);

  return router;
}
