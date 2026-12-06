import { Router } from "express";
import {
  createFirstTimer,
  getFirstTimers,
  getFirstTimerById,
  getFollowUpNotes,
  createFollowUpNote,
  getEngagementEvents,
  createEngagementEvent,
  updateFirstTimer,
  deleteFirstTimer,
  exportCSV,
} from "../controllers/firstTimerController.js";
import { authenticateToken, requireAdmin, requireRoles } from "../middlewares/authMiddleware.js";
import { submissionLimiter } from "../middlewares/rateLimiter.js";
import { USER_ROLE } from "../../../shared/userRoles.js";

const router = Router();

// Public route for form submission from landing page
router.post("/", submissionLimiter, createFirstTimer);

router.get("/", authenticateToken, requireRoles(USER_ROLE.TEAM_MEMBER, USER_ROLE.PASTOR, USER_ROLE.ADMIN), getFirstTimers);
router.get("/export", authenticateToken, requireAdmin, exportCSV);
router.get("/:id/follow-up-notes", authenticateToken, requireRoles(USER_ROLE.TEAM_MEMBER, USER_ROLE.PASTOR, USER_ROLE.ADMIN), getFollowUpNotes);
router.post("/:id/follow-up-notes", authenticateToken, requireRoles(USER_ROLE.TEAM_MEMBER, USER_ROLE.PASTOR, USER_ROLE.ADMIN), createFollowUpNote);
router.get("/:id/engagement-events", authenticateToken, requireRoles(USER_ROLE.TEAM_MEMBER, USER_ROLE.PASTOR, USER_ROLE.ADMIN), getEngagementEvents);
router.post("/:id/engagement-events", authenticateToken, requireRoles(USER_ROLE.TEAM_MEMBER, USER_ROLE.PASTOR, USER_ROLE.ADMIN), createEngagementEvent);
router.get("/:id", authenticateToken, requireRoles(USER_ROLE.TEAM_MEMBER, USER_ROLE.PASTOR, USER_ROLE.ADMIN), getFirstTimerById);

router.patch("/:id", authenticateToken, requireRoles(USER_ROLE.TEAM_MEMBER, USER_ROLE.PASTOR, USER_ROLE.ADMIN), updateFirstTimer);
router.delete("/:id", authenticateToken, requireAdmin, deleteFirstTimer);

export default router;
