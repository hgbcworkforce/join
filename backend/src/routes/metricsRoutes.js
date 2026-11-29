import { Router } from "express";
import { getDashboardMetrics } from "../controllers/metricsController.js";
import { authenticateToken, requireRoles } from "../middlewares/authMiddleware.js";

const router = Router();

router.get("/", authenticateToken, requireRoles("pastor", "admin"), getDashboardMetrics);

export default router;
