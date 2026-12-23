(async function () {
  const { esc, toast, api } = window.PortalUI;
  const accountSelect = document.getElementById("test-account");
  const modeBadge = document.getElementById("mode-badge");
  const logContainer = document.getElementById("results-log");
  const errorBox = document.getElementById("test-error-box");
  const history = [];

  function showError(msg) {
    if (!msg) {
      errorBox.classList.add("hidden");
      errorBox.textContent = "";
      return;
    }
    errorBox.textContent = msg;
    errorBox.classList.remove("hidden");
  }

  try {
    const data = await api("/api/test/accounts");
    modeBadge.textContent = "TEST_MODE: ENABLED";
    modeBadge.className = "badge badge-green";

    const students = (data.accounts || []).filter((a) => a.role === "student");
    if (students.length === 0) {
      showError("No student test accounts are available.");
      return;
    }

    accountSelect.innerHTML = students
      .map(
        (a) =>
          `<option value="${esc(a.email)}">${esc(a.full_name)} — ${esc(a.email)} (${esc(a.class_name || "Student")})</option>`
      )
      .join("");
  } catch (err) {
    modeBadge.textContent = "TEST_MODE: DISABLED";
    showError(err.message);
    logContainer.innerHTML = `<p class="muted">Test controls are disabled because TEST_MODE is off.</p>`;
    document.querySelectorAll("#btn-wrong-pw, #btn-correct-new-ip, #btn-protected-page").forEach((b) => {
      b.disabled = true;
    });
    return;
  }

  document.querySelectorAll("[data-ip]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("sim-ip").value = btn.getAttribute("data-ip");
      showError("");
    });
  });

  function renderLog() {
    if (history.length === 0) {
      logContainer.innerHTML = `<p class="muted">Click one of the test buttons above to see the backend result here.</p>`;
      return;
    }
    logContainer.innerHTML = `<table>
      <thead>
        <tr><th>Time</th><th>Test</th><th>Student Target</th><th>Simulated IP</th><th>Outcome</th><th>Details</th></tr>
      </thead>
      <tbody>
        ${history
          .map(
            (r) => `<tr>
              <td class="muted">${esc(r.time)}</td>
              <td><strong>${esc(r.scenario.replace(/_/g, " "))}</strong></td>
              <td class="mono">${esc(r.targetAccount)}</td>
              <td class="mono">${esc(r.simulatedIp)}</td>
              <td><span class="badge ${r.succeeded ? "badge-amber" : "badge-red"}">${esc(r.outcome)}</span></td>
              <td style="font-size:12px;">${esc(r.message)}</td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table>`;
  }

  async function runScenario(scenario) {
    showError("");
    const email = accountSelect.value;
    const simulatedIp = document.getElementById("sim-ip").value.trim();

    if (!simulatedIp) {
      showError("Please enter a simulated IP address (for example: 203.0.113.45).");
      return;
    }

    try {
      const res = await api("/api/test/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario, email, simulatedIp }),
      });
      history.unshift({ ...res, time: new Date().toLocaleTimeString() });
      renderLog();
      toast(res.outcome, res.succeeded ? "info" : "danger");
    } catch (err) {
      showError(err.message);
      toast(err.message, "danger");
    }
  }

  document.getElementById("btn-wrong-pw").addEventListener("click", () => runScenario("wrong_password"));
  document.getElementById("btn-correct-new-ip").addEventListener("click", () => runScenario("correct_password_new_ip"));
  document.getElementById("btn-protected-page").addEventListener("click", () => runScenario("protected_unauthenticated"));
  document.getElementById("clear-log").addEventListener("click", () => {
    history.length = 0;
    renderLog();
    showError("");
  });
})();
