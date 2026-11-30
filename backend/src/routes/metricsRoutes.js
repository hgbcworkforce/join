import { Router } from "express";
import { getDashboardMetrics } from "../controllers/metricsController.js";
import { authenticateToken, requireRoles } from "../middlewares/authMiddleware.js";
import { USER_ROLE } from "../../../shared/userRoles.js";

const router = Router();

router.get("/", authenticateToken, requireRoles(USER_ROLE.PASTOR, USER_ROLE.ADMIN), getDashboardMetrics);

export default router;
