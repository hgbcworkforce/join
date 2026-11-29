import { Router } from "express";
import {
  getAllUsers,
  updateUserRole,
  updateUserStatus,
  deleteUser,
  createUser,
} from "../controllers/userController.js";
import { authenticateToken, requireAdmin, requireRoles } from "../middlewares/authMiddleware.js";

const router = Router();

// All routes require authentication
router.use(authenticateToken);

router.get("/", requireRoles("pastor", "admin"), getAllUsers);

router.post("/", requireAdmin, createUser);
router.patch("/:id/role", requireAdmin, updateUserRole);
router.patch("/:id/status", requireAdmin, updateUserStatus);
router.delete("/:id", requireAdmin, deleteUser);

export default router;
