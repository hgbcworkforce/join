import { Router } from "express";
import {
  createFirstTimer,
  getFirstTimers,
  getFirstTimerById,
  updateFirstTimer,
  deleteFirstTimer,
  exportCSV,
} from "../controllers/firstTimerController.js";
import { authenticateToken, requireAdmin, requireRoles } from "../middlewares/authMiddleware.js";
import { submissionLimiter } from "../middlewares/rateLimiter.js";

const router = Router();

// Public route for form submission from landing page
router.post("/", submissionLimiter, createFirstTimer);

router.get("/", authenticateToken, requireRoles("team_member", "pastor", "admin"), getFirstTimers);
router.get("/export", authenticateToken, requireAdmin, exportCSV);
router.get("/:id", authenticateToken, requireRoles("team_member", "pastor", "admin"), getFirstTimerById);

router.patch("/:id", authenticateToken, requireRoles("team_member", "pastor", "admin"), updateFirstTimer);
router.delete("/:id", authenticateToken, requireAdmin, deleteFirstTimer);

export default router;
