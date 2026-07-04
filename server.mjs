#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { buildUnifiedReport, recentEvents } from "./scripts/openclaw-report-lib.mjs";
import { gatherOpsState } from "./scripts/openclaw-ops-lib.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "public");
const scriptsDir =
  process.env.OPENCLAW_DASHBOARD_SCRIPTS_DIR || path.join(__dirname, "scripts");
const host = process.env.OPENCLAW_DASHBOARD_HOST || "127.0.0.1";
const port = Number(process.env.OPENCLAW_DASHBOARD_PORT || 18890);

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload, null, 2));
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath);
  const type = contentTypes[ext] || "application/octet-stream";
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { "Content-Type": type });
    res.end(content);
  } catch {
    sendJson(res, 404, { ok: false, error: "not_found" });
  }
}

function runScript(scriptName) {
  return new Promise((resolve) => {
    execFile(
      "node",
      [path.join(scriptsDir, scriptName)],
      { encoding: "utf8" },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error?.code ?? 0,
          stdout: stdout?.trim() || "",
          stderr: stderr?.trim() || "",
        });
      },
    );
  });
}

async function handleApi(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/summary") {
    return sendJson(res, 200, { ok: true, report: buildUnifiedReport() });
  }

  if (req.method === "GET" && url.pathname === "/api/healthcheck") {
    return sendJson(res, 200, { ok: true, healthcheck: gatherOpsState() });
  }

  if (req.method === "GET" && url.pathname === "/api/events") {
    return sendJson(res, 200, { ok: true, events: recentEvents(72) });
  }

  if (req.method === "POST" && url.pathname === "/api/actions/scan-events") {
    const result = await runScript("openclaw-ops-events-scan.mjs");
    return sendJson(res, result.ok ? 200 : 500, result);
  }

  if (req.method === "POST" && url.pathname === "/api/actions/restart-check") {
    const result = await runScript("openclaw-restart-check.mjs");
    return sendJson(res, result.ok ? 200 : 500, result);
  }

  return sendJson(res, 404, { ok: false, error: "api_not_found" });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || `${host}:${port}`}`);

  if (url.pathname.startsWith("/api/")) {
    try {
      await handleApi(req, res, url);
    } catch (error) {
      sendJson(res, 500, { ok: false, error: "internal_error", message: String(error) });
    }
    return;
  }

  const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.join(publicDir, requestedPath);
  const normalized = path.normalize(filePath);
  if (!normalized.startsWith(publicDir)) {
    return sendJson(res, 403, { ok: false, error: "forbidden" });
  }

  sendFile(res, normalized);
});

server.listen(port, host, () => {
  console.log(`OpenClaw dashboard listening on http://${host}:${port}`);
});
