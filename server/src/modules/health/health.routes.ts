import { Router } from "express";
import { logger } from "../../lib/logger";
import { prisma } from "../../lib/prisma";

export const healthRouter = Router();

// Liveness: confirms the Node.js process is up and accepting requests.
// Does NOT touch the database so a brief DB blip won't restart healthy containers.
healthRouter.get("/live", (_req, res) => {
  res.status(200).json({
    status: "ok",
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

// Readiness: confirms the API can actually query PostgreSQL before serving traffic.
healthRouter.get("/ready", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: "ready",
      db: "up",
    });
  } catch (err) {
    logger.error({ err, requestId: req.id }, "Database readiness check failed");
    res.status(503).json({
      status: "degraded",
      db: "down",
    });
  }
});
