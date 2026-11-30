import { Router } from "express";
import {
  getAllUsers,
  updateUserRole,
  updateUserStatus,
  deleteUser,
  createUser,
} from "../controllers/userController.js";
import { authenticateToken, requireAdmin, requireRoles } from "../middlewares/authMiddleware.js";
import { USER_ROLE } from "../../../shared/userRoles.js";

const router = Router();

// All routes require authentication
router.use(authenticateToken);

router.get("/", requireRoles(USER_ROLE.PASTOR, USER_ROLE.ADMIN), getAllUsers);

router.post("/", requireAdmin, createUser);
router.patch("/:id/role", requireAdmin, updateUserRole);
router.patch("/:id/status", requireAdmin, updateUserStatus);
router.delete("/:id", requireAdmin, deleteUser);

export default router;
