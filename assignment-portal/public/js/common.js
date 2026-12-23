// Shared frontend utilities (XSS-safe escaping, fetch wrapper, toasts, SSE, faculty alerts)
window.PortalUI = (function () {
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso.includes("T") ? iso : iso.replace(" ", "T") + "Z");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString();
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function toast(message, variant = "info") {
    let container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      document.body.appendChild(container);
    }
    const el = document.createElement("div");
    el.className = `toast ${variant}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 5500);
  }

  function setInlineMessage(el, message, variant = "error") {
    if (!el) return;
    if (!message) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.className = `banner banner-${variant}`;
    el.textContent = message;
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: "same-origin",
      ...options,
    });
    const contentType = res.headers.get("content-type") || "";
    const data = contentType.includes("application/json") ? await res.json() : null;
    if (!res.ok) {
      const err = new Error(data?.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function renderFacultySecurityAlerts(container, alerts, onActionDone, onError) {
    if (!alerts || alerts.length === 0) {
      container.innerHTML = `<div class="card"><p class="muted">No student security alerts recorded yet.</p></div>`;
      return;
    }

    container.innerHTML = alerts
      .map((a) => {
        const cls =
          a.status === "trusted"
            ? "trusted"
            : a.status === "secured"
              ? "secured"
              : a.is_new_ip
                ? "open-new"
                : "";
        const outcomeBadge = a.succeeded
          ? `<span class="badge badge-amber">Succeeded</span>`
          : `<span class="badge badge-red">Failed / Blocked</span>`;
        const statusBadge =
          a.status === "trusted"
            ? `<span class="badge badge-green">Trusted IP</span>`
            : a.status === "secured"
              ? `<span class="badge badge-blue">Secured</span>`
              : `<span class="badge badge-red">Open Alert</span>`;

        const hasStudent = a.user_id !== null && a.target_role === "student";
        const studentLabel = a.student_name
          ? `${a.student_name}${a.student_class ? ` (${a.student_class})` : ""}`
          : a.target_email || "Unauthenticated Visitor";

        return `
          <div class="alert-card ${cls}" data-alert-card="${a.id}">
            <div class="flex-gap" style="justify-content:space-between;">
              <strong>${esc(a.action)}</strong>
              <div class="flex-gap">
                ${a.is_new_ip ? `<span class="badge badge-red">New IP</span>` : ""}
                ${a.is_ip_blocked ? `<span class="badge badge-red">IP Blocked</span>` : ""}
                ${a.is_ip_trusted ? `<span class="badge badge-green">IP Trusted</span>` : ""}
                ${outcomeBadge}
                ${statusBadge}
              </div>
            </div>
            <div class="alert-meta">
              <span><strong>Student:</strong> ${esc(studentLabel)}${a.target_email ? ` &lt;${esc(a.target_email)}&gt;` : ""}</span>
              <span><strong>IP:</strong> <span class="mono">${esc(a.ip_address)}</span></span>
              <span><strong>Date &amp; Time:</strong> ${esc(formatDate(a.created_at))}</span>
              <span><strong>Browser:</strong> ${esc(a.browser || "Unknown")}</span>
              <span><strong>Device:</strong> ${esc(a.device || "Unknown")}</span>
              ${hasStudent ? `<span><strong>Active Sessions (this IP):</strong> ${Number(a.active_sessions_from_ip || 0)}</span>` : ""}
            </div>
            ${a.details ? `<p class="muted mb-16">${esc(a.details)}</p>` : ""}
            <div class="banner banner-error hidden" id="alert-err-${a.id}"></div>
            ${
              hasStudent
                ? `<div class="alert-actions">
                     <button type="button" class="btn btn-success btn-sm" data-trust-ip="${a.id}">Mark IP Trusted</button>
                     <button type="button" class="btn btn-danger btn-sm" data-block-ip="${a.id}">Block IP</button>
                     <button type="button" class="btn btn-warning btn-sm" data-end-session="${a.id}">End Intruder Session</button>
                     <button type="button" class="btn btn-outline btn-sm" data-toggle-reset="${a.id}">Reset Student Password</button>
                   </div>
                   <form class="hidden mt-12" id="reset-form-${a.id}" data-reset-form="${a.id}" style="background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                     <input type="password" id="reset-pw-${a.id}" minlength="8" placeholder="New temp password (min 8 chars)" style="max-width:260px;" required />
                     <button type="submit" class="btn btn-primary btn-sm">Save &amp; Force Change</button>
                     <button type="button" class="btn btn-outline btn-sm" data-cancel-reset="${a.id}">Cancel</button>
                   </form>`
                : a.status === "open"
                  ? `<div class="alert-actions">
                       <button type="button" class="btn btn-outline btn-sm" data-dismiss-alert="${a.id}">Mark Reviewed</button>
                     </div>`
                  : ""
            }
          </div>
        `;
      })
      .join("");

    const showErr = (id, msg) => {
      const box = document.getElementById(`alert-err-${id}`);
      setInlineMessage(box, msg, "error");
      if (onError) onError(msg);
      toast(msg, "danger");
    };

    container.querySelectorAll("[data-trust-ip]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-trust-ip");
        try {
          const res = await api(`/api/alerts/${id}/trust-ip`, { method: "POST" });
          toast(res.message, "success");
          if (onActionDone) onActionDone(res);
        } catch (err) {
          showErr(id, err.message);
        }
      });
    });

    container.querySelectorAll("[data-block-ip]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-block-ip");
        try {
          const res = await api(`/api/alerts/${id}/block-ip`, { method: "POST" });
          toast(res.message, "danger");
          if (onActionDone) onActionDone(res);
        } catch (err) {
          showErr(id, err.message);
        }
      });
    });

    container.querySelectorAll("[data-end-session]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-end-session");
        try {
          const res = await api(`/api/alerts/${id}/end-session`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endAll: true }),
          });
          toast(res.message, "info");
          if (onActionDone) onActionDone(res);
        } catch (err) {
          showErr(id, err.message);
        }
      });
    });

    container.querySelectorAll("[data-toggle-reset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-toggle-reset");
        const form = document.getElementById(`reset-form-${id}`);
        if (form) form.classList.toggle("hidden");
      });
    });

    container.querySelectorAll("[data-cancel-reset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-cancel-reset");
        const form = document.getElementById(`reset-form-${id}`);
        if (form) form.classList.add("hidden");
      });
    });

    container.querySelectorAll("[data-reset-form]").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const id = form.getAttribute("data-reset-form");
        const pwInput = document.getElementById(`reset-pw-${id}`);
        const newPassword = pwInput ? pwInput.value.trim() : "";
        if (newPassword.length < 8) {
          showErr(id, "Temporary password must be at least 8 characters long.");
          return;
        }
        try {
          const res = await api(`/api/alerts/${id}/reset-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ newPassword }),
          });
          toast(res.message, "success");
          if (onActionDone) onActionDone(res);
        } catch (err) {
          showErr(id, err.message);
        }
      });
    });

    container.querySelectorAll("[data-dismiss-alert]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-dismiss-alert");
        try {
          const res = await api(`/api/alerts/${id}/dismiss`, { method: "POST" });
          toast(res.message, "success");
          if (onActionDone) onActionDone(res);
        } catch (err) {
          showErr(id, err.message);
        }
      });
    });
  }

  function connectLiveEvents(onEvent) {
    try {
      const es = new EventSource("/api/alerts/stream");
      es.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          onEvent(data);
        } catch {
          // ignore
        }
      };
      return es;
    } catch {
      return null;
    }
  }

  return {
    esc,
    formatDate,
    formatBytes,
    toast,
    setInlineMessage,
    api,
    renderFacultySecurityAlerts,
    connectLiveEvents,
  };
})();
