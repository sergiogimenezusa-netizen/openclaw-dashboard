const overallLabel = document.querySelector("#overall-label");
const generatedAt = document.querySelector("#generated-at");
const gatewayBadges = document.querySelector("#gateway-badges");
const gatewayMeta = document.querySelector("#gateway-meta");
const supervisorMeta = document.querySelector("#supervisor-meta");
const authMeta = document.querySelector("#auth-meta");
const modelsGrid = document.querySelector("#models-grid");
const usageDate = document.querySelector("#usage-date");
const usageTotals = document.querySelector("#usage-totals");
const usageAgents = document.querySelector("#usage-agents");
const usageModels = document.querySelector("#usage-models");
const eventsList = document.querySelector("#events-list");
const issuesList = document.querySelector("#issues-list");
const actionOutput = document.querySelector("#action-output");
const refreshButton = document.querySelector("#refresh-button");
const scanButton = document.querySelector("#scan-button");
const restartButton = document.querySelector("#restart-button");

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(value || 0);
}

function formatDate(value) {
  if (!value) return "unknown";
  return new Date(value).toLocaleString();
}

function badge(text, tone = "neutral") {
  return `<span class="badge badge-${tone}">${text}</span>`;
}

function renderMeta(target, rows) {
  target.innerHTML = rows
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join("");
}

function renderUsageList(target, map) {
  const entries = Object.entries(map || {});
  if (!entries.length) {
    target.innerHTML = `<p class="empty">No data.</p>`;
    return;
  }

  target.innerHTML = entries
    .map(
      ([name, stats]) => `
        <div class="list-row">
          <div>
            <strong>${name}</strong>
            <p>turns ${formatNumber(stats.turns)}</p>
          </div>
          <div class="row-metrics">
            <span>total ${formatNumber(stats.total)}</span>
            <span>input ${formatNumber(stats.input)}</span>
            <span>output ${formatNumber(stats.output)}</span>
          </div>
        </div>
      `,
    )
    .join("");
}

function renderTimeline(target, items, formatter) {
  if (!items.length) {
    target.innerHTML = `<p class="empty">No items.</p>`;
    return;
  }

  target.innerHTML = items.map(formatter).join("");
}

function renderReport(report) {
  document.body.dataset.overall = report.overall;
  overallLabel.textContent = `Overall status: ${report.overall}`;
  generatedAt.textContent = `Generated ${formatDate(report.generatedAt)}`;

  gatewayBadges.innerHTML = [
    badge(report.gateway.probeOk ? "Probe OK" : "Probe Fail", report.gateway.probeOk ? "ok" : "critical"),
    badge(report.gateway.liveListener ? "Listener Present" : "Listener Missing", report.gateway.liveListener ? "ok" : "critical"),
    badge(`Supervisor ${report.gateway.activeSupervisor}`, report.gateway.activeSupervisor === "system" ? "ok" : "warning"),
  ].join("");

  renderMeta(gatewayMeta, [
    ["Port", report.gateway.port],
    ["System state", `${report.gateway.systemService.activeState}/${report.gateway.systemService.subState}`],
    ["User service configured", report.gateway.userServiceConfigured ? "yes" : "no"],
  ]);

  renderMeta(supervisorMeta, [
    ["System PID", report.gateway.systemService.mainPid],
    ["User state", `${report.gateway.userService.activeState}/${report.gateway.userService.subState}`],
    ["User PID", report.gateway.userService.mainPid],
  ]);

  renderMeta(authMeta, [
    ["OpenAI Codex", report.auth.openaiCodex ? "present" : "missing"],
    ["DeepSeek", report.auth.deepseek ? "present" : "missing"],
  ]);

  modelsGrid.innerHTML = Object.entries(report.models.agents)
    .map(
      ([agentId, config]) => `
        <article class="model-card">
          <p class="eyebrow">${agentId}</p>
          <h4>${config.primary || "none"}</h4>
          <p class="muted">fallbacks: ${(config.fallbacks || []).join(", ") || "none"}</p>
        </article>
      `,
    )
    .join("");

  usageDate.textContent = report.usage.today;
  usageTotals.innerHTML = [
    ["Turns", report.usage.totals.turns],
    ["Total", report.usage.totals.total],
    ["Input", report.usage.totals.input],
    ["Output", report.usage.totals.output],
    ["Cache Read", report.usage.totals.cacheRead],
  ]
    .map(
      ([label, value]) => `
        <div class="metric">
          <span>${label}</span>
          <strong>${formatNumber(value)}</strong>
        </div>
      `,
    )
    .join("");

  renderUsageList(usageAgents, report.usage.byAgent);
  renderUsageList(usageModels, report.usage.byModel);

  renderTimeline(
    eventsList,
    report.recentEvents.events || [],
    (event) => `
      <article class="timeline-item">
        <div class="timeline-head">
          ${badge(event.severity || "info", event.severity || "neutral")}
          <span>${event.type}</span>
        </div>
        <p>${event.message || ""}</p>
        <time>${formatDate(event.ts || event.recordedAt)}</time>
      </article>
    `,
  );

  renderTimeline(
    issuesList,
    report.currentIssues || [],
    (issue) => `
      <article class="timeline-item">
        <div class="timeline-head">
          ${badge(issue.severity, issue.severity)}
          <span>${issue.code}</span>
        </div>
        <p>${issue.message}</p>
      </article>
    `,
  );
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || "request_failed");
  }
  return data;
}

async function refresh() {
  refreshButton.disabled = true;
  refreshButton.textContent = "Refreshing...";
  try {
    const data = await fetchJson("/api/summary");
    renderReport(data.report);
  } catch (error) {
    overallLabel.textContent = "Failed to load dashboard";
    generatedAt.textContent = String(error);
  } finally {
    refreshButton.disabled = false;
    refreshButton.textContent = "Refresh";
  }
}

async function runAction(url, button, label) {
  button.disabled = true;
  button.textContent = `${label}...`;
  actionOutput.textContent = "Running...";
  try {
    const result = await fetchJson(url, { method: "POST" });
    actionOutput.textContent = result.stdout || result.stderr || JSON.stringify(result, null, 2);
    await refresh();
  } catch (error) {
    actionOutput.textContent = String(error);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

refreshButton.addEventListener("click", refresh);
scanButton.addEventListener("click", () => runAction("/api/actions/scan-events", scanButton, "Scan Events"));
restartButton.addEventListener("click", () => runAction("/api/actions/restart-check", restartButton, "Run Restart Check"));

refresh();
