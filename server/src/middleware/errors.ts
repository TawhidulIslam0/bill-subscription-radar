import type { Request, Response, NextFunction } from "express";
export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: "Route not found." });
}
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  console.error(JSON.stringify({
    event: "request_failed",
    error: err instanceof Error ? err.message : "Unexpected server error."
  }));
  const message = err instanceof Error ? err.message : "Unexpected server error.";
  res.status(500).json({ error: process.env.NODE_ENV === "production" ? "Internal server error." : message });
}
