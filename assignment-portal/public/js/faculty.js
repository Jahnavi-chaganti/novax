(async function () {
  const {
    esc,
    formatDate,
    formatBytes,
    toast,
    setInlineMessage,
    api,
    renderFacultySecurityAlerts,
    connectLiveEvents,
  } = window.PortalUI;

  const pageErr = document.getElementById("faculty-error-box");
  let currentUser = null;
  let allStudents = [];
  let allClasses = [];

  try {
    const me = await api("/api/auth/me");
    if (me.user.role !== "faculty") {
      window.location.href = "/login-faculty.html";
      return;
    }
    if (me.user.must_change_password) {
      window.location.href = "/change-password.html?forced=1";
      return;
    }
    currentUser = me.user;
    document.getElementById("user-name").textContent = currentUser.full_name;
    document.getElementById("user-email").textContent = currentUser.email;
  } catch {
    window.location.href = "/login-faculty.html";
    return;
  }

  function switchTab(tab) {
    setInlineMessage(pageErr, "");
    document.querySelectorAll(".nav-btn[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-tab") === tab);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tab}`);
    });
    if (tab === "overview") loadOverview();
    if (tab === "students") loadStudents();
    if (tab === "assignments") loadAssignments();
    if (tab === "documents") loadDocuments();
    if (tab === "submissions") loadSubmissions();
    if (tab === "alerts") loadAlerts();
  }

  document.querySelectorAll(".nav-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });

  document.getElementById("go-alerts-btn").addEventListener("click", () => switchTab("alerts"));

  document.getElementById("logout-btn").addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" });
    window.location.href = "/login-faculty.html";
  });

  function resetDueDate() {
    const defaultDue = new Date(Date.now() + 3 * 24 * 3600 * 1000);
    defaultDue.setMinutes(defaultDue.getMinutes() - defaultDue.getTimezoneOffset());
    document.getElementById("asn-due").value = defaultDue.toISOString().slice(0, 16);
  }
  resetDueDate();

  const scopeSel = document.getElementById("asn-scope");
  function syncScopeUI() {
    const val = scopeSel.value;
    document.getElementById("scope-class-wrap").classList.toggle("hidden", val !== "class");
    document.getElementById("scope-single-wrap").classList.toggle("hidden", val !== "single");
    document.getElementById("scope-multi-wrap").classList.toggle("hidden", val !== "multiple");
  }
  scopeSel.addEventListener("change", syncScopeUI);

  function updateAlertBadge(count) {
    const badge = document.getElementById("alert-badge");
    badge.textContent = count;
    badge.classList.toggle("hidden", count <= 0);
    const statEl = document.getElementById("stat-alerts");
    if (statEl) statEl.textContent = count;
  }

  async function loadOverview() {
    try {
      const [ov, subs] = await Promise.all([
        api("/api/faculty/overview"),
        api("/api/faculty/submissions"),
      ]);
      document.getElementById("stat-students").textContent = ov.stats.studentsCount;
      document.getElementById("stat-assignments").textContent = ov.stats.assignmentsCount;
      document.getElementById("stat-submissions").textContent = ov.stats.submissionsCount;
      document.getElementById("stat-pending-grade").textContent = ov.stats.pendingGradeCount;
      document.getElementById("stat-docs").textContent = ov.stats.docsCount;
      updateAlertBadge(ov.stats.openAlertsCount);

      allClasses = ov.classes && ov.classes.length ? ov.classes : ["CS-301"];
      populateClassOptions();

      const rows = (subs.submissions || []).slice(0, 6);
      const wrap = document.getElementById("overview-submissions");
      if (rows.length === 0) {
        wrap.innerHTML = `<p class="muted">No student submissions yet.</p>`;
      } else {
        wrap.innerHTML = `<table><thead><tr><th>Student</th><th>Assignment</th><th>File</th><th>Submitted</th><th>Marks</th></tr></thead><tbody>${rows
          .map(
            (s) => `<tr>
              <td>${esc(s.student_name)}</td>
              <td>${esc(s.assignment_title)}</td>
              <td><a href="/api/faculty/submissions/${s.id}/download">${esc(s.original_name)}</a></td>
              <td class="muted">${esc(formatDate(s.submitted_at))}</td>
              <td>${s.marks !== null ? `<span class="badge badge-green">${s.marks}/100</span>` : `<span class="badge badge-amber">Ungraded</span>`}</td>
            </tr>`
          )
          .join("")}</tbody></table>`;
      }
    } catch (err) {
      setInlineMessage(pageErr, err.message, "error");
    }
  }

  function populateClassOptions() {
    const clsSelect = document.getElementById("asn-class");
    const prev = clsSelect.value;
    clsSelect.innerHTML = allClasses
      .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`)
      .join("");
    if (prev && allClasses.includes(prev)) clsSelect.value = prev;
  }

  async function loadStudents() {
    try {
      const data = await api("/api/faculty/students");
      allStudents = data.students || [];
      allClasses = Array.from(new Set(allStudents.map((s) => s.class_name).filter(Boolean)));
      populateClassOptions();

      document.getElementById("asn-single-student").innerHTML = allStudents
        .map((s) => `<option value="${s.id}">${esc(s.full_name)} (${esc(s.class_name || "No Class")})</option>`)
        .join("");
      document.getElementById("asn-multi-students").innerHTML = allStudents
        .map(
          (s) => `<label><input type="checkbox" name="multi-stu" value="${s.id}" /> ${esc(s.full_name)} — ${esc(s.class_name || "")}</label>`
        )
        .join("");

      const wrap = document.getElementById("students-table");
      if (allStudents.length === 0) {
        wrap.innerHTML = `<p class="muted">No students added yet.</p>`;
        return;
      }
      wrap.innerHTML = `<table><thead><tr><th>Name</th><th>Email</th><th>Roll ID</th><th>Class</th><th>Actions</th></tr></thead><tbody>${allStudents
        .map(
          (s) => `<tr>
            <td><strong>${esc(s.full_name)}</strong> ${s.is_test_account ? `<span class="badge badge-slate">Test</span>` : ""}</td>
            <td class="mono">${esc(s.email)}</td>
            <td>${esc(s.roll_or_emp_id || "—")}</td>
            <td><span class="badge badge-blue">${esc(s.class_name || "—")}</span></td>
            <td class="flex-gap">
              <button type="button" class="btn btn-outline btn-sm" data-edit-student="${s.id}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-del-student="${s.id}">Remove</button>
            </td>
          </tr>`
        )
        .join("")}</tbody></table>`;

      wrap.querySelectorAll("[data-edit-student]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = Number(btn.getAttribute("data-edit-student"));
          const stu = allStudents.find((x) => x.id === id);
          if (!stu) return;
          const fullName = prompt("Full name:", stu.full_name);
          if (fullName === null) return;
          const className = prompt("Class:", stu.class_name || "CS-301");
          if (className === null) return;
          const rollId = prompt("Roll number:", stu.roll_or_emp_id || "");
          if (rollId === null) return;
          try {
            await api(`/api/faculty/students/${id}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                full_name: fullName.trim(),
                class_name: className.trim(),
                roll_or_emp_id: rollId.trim(),
              }),
            });
            toast("Student details updated.", "success");
            loadStudents();
          } catch (err) {
            setInlineMessage(document.getElementById("stu-form-err"), err.message, "error");
            toast(err.message, "danger");
          }
        });
      });

      wrap.querySelectorAll("[data-del-student]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Remove this student and all their data?")) return;
          try {
            await api(`/api/faculty/students/${btn.getAttribute("data-del-student")}`, {
              method: "DELETE",
            });
            toast("Student removed.", "success");
            loadStudents();
          } catch (err) {
            toast(err.message, "danger");
          }
        });
      });
    } catch (err) {
      setInlineMessage(pageErr, err.message, "error");
    }
  }

  document.getElementById("add-student-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("stu-form-err");
    setInlineMessage(errBox, "");
    try {
      await api("/api/faculty/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: document.getElementById("stu-name").value.trim(),
          email: document.getElementById("stu-email").value.trim(),
          roll_or_emp_id: document.getElementById("stu-roll").value.trim(),
          class_name: document.getElementById("stu-class").value.trim(),
          password: document.getElementById("stu-password").value,
        }),
      });
      e.target.reset();
      document.getElementById("stu-class").value = "CS-301";
      toast("Student account added!", "success");
      loadStudents();
    } catch (err) {
      setInlineMessage(errBox, err.message, "error");
      toast(err.message, "danger");
    }
  });

  async function loadAssignments() {
    await loadStudents();
    const data = await api("/api/faculty/assignments");
    const list = document.getElementById("assignments-list");
    const rows = data.assignments || [];
    if (rows.length === 0) {
      list.innerHTML = `<p class="muted">No assignments created yet.</p>`;
      return;
    }
    list.innerHTML = rows
      .map(
        (a) => `<div style="border-bottom:1px solid var(--border);padding:12px 0;">
          <div class="flex-gap" style="justify-content:space-between;">
            <strong>${esc(a.title)}</strong>
            <div class="flex-gap">
              <span class="badge badge-blue">${esc(a.assign_scope)}${a.target_class ? `: ${esc(a.target_class)}` : ""}</span>
              <button type="button" class="btn btn-danger btn-sm" data-del-asn="${a.id}">Delete</button>
            </div>
          </div>
          <p class="muted" style="margin:4px 0;">${esc(a.description)}</p>
          <div class="muted">
            Due: <strong>${esc(formatDate(a.due_date))}</strong> &middot;
            Assigned to: ${a.target_count} student(s) &middot;
            Submissions: ${a.submission_count}
          </div>
          ${
            a.documents.length
              ? `<div class="flex-gap mt-12">${a.documents
                  .map(
                    (d) => `<a class="badge badge-slate" href="/api/faculty/documents/${d.id}/download">Attachment: ${esc(d.original_name)}</a>`
                  )
                  .join("")}</div>`
              : ""
          }
        </div>`
      )
      .join("");

    list.querySelectorAll("[data-del-asn]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Delete this assignment and its submissions?")) return;
        try {
          await api(`/api/faculty/assignments/${btn.getAttribute("data-del-asn")}`, {
            method: "DELETE",
          });
          toast("Assignment deleted.", "success");
          loadAssignments();
        } catch (err) {
          toast(err.message, "danger");
        }
      });
    });
  }

  document.getElementById("create-assignment-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("asn-form-err");
    setInlineMessage(errBox, "");

    const scope = scopeSel.value;
    const dueVal = document.getElementById("asn-due").value;
    if (!dueVal) {
      setInlineMessage(errBox, "Please choose a valid due date and time.", "error");
      return;
    }

    const fd = new FormData();
    fd.append("title", document.getElementById("asn-title").value.trim());
    fd.append("description", document.getElementById("asn-desc").value.trim());
    fd.append("due_date", dueVal);
    fd.append("assign_scope", scope);

    if (scope === "class") {
      const cls = document.getElementById("asn-class").value;
      if (!cls) {
        setInlineMessage(errBox, "Please select a target class first.", "error");
        return;
      }
      fd.append("target_class", cls);
    } else if (scope === "single") {
      const sid = Number(document.getElementById("asn-single-student").value);
      if (!sid) {
        setInlineMessage(errBox, "Please select a student.", "error");
        return;
      }
      fd.append("student_ids", JSON.stringify([sid]));
    } else {
      const checked = Array.from(document.querySelectorAll("input[name='multi-stu']:checked")).map((c) =>
        Number(c.value)
      );
      if (checked.length === 0) {
        setInlineMessage(errBox, "Please check at least one student to assign this work.", "error");
        return;
      }
      fd.append("student_ids", JSON.stringify(checked));
    }

    const files = document.getElementById("asn-files").files;
    if (files.length > 5) {
      setInlineMessage(errBox, "You can attach a maximum of 5 files per assignment.", "error");
      return;
    }
    for (const f of files) fd.append("files", f);

    try {
      const res = await api("/api/faculty/assignments", { method: "POST", body: fd });
      e.target.reset();
      resetDueDate();
      syncScopeUI();
      toast(`Assignment created & sent to ${res.recipients} student(s)!`, "success");
      loadAssignments();
    } catch (err) {
      setInlineMessage(errBox, err.message, "error");
      toast(err.message, "danger");
    }
  });

  async function loadDocuments() {
    try {
      const data = await api("/api/faculty/documents");
      const docs = data.documents || [];
      const wrap = document.getElementById("documents-table");
      if (docs.length === 0) {
        wrap.innerHTML = `<p class="muted">No documents uploaded yet.</p>`;
        return;
      }
      wrap.innerHTML = `<table><thead><tr><th>Title</th><th>File</th><th>Class</th><th>Size</th></tr></thead><tbody>${docs
        .map(
          (d) => `<tr>
            <td><strong>${esc(d.title)}</strong>${d.assignment_title ? `<div class="muted">${esc(d.assignment_title)}</div>` : ""}</td>
            <td><a href="/api/faculty/documents/${d.id}/download">${esc(d.original_name)}</a></td>
            <td><span class="badge badge-slate">${esc(d.target_class || "All")}</span></td>
            <td class="muted">${esc(formatBytes(d.size_bytes))}</td>
          </tr>`
        )
        .join("")}</tbody></table>`;
    } catch (err) {
      setInlineMessage(pageErr, err.message, "error");
    }
  }

  document.getElementById("upload-doc-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("doc-form-err");
    setInlineMessage(errBox, "");
    const fd = new FormData();
    fd.append("title", document.getElementById("doc-title").value.trim());
    fd.append("target_class", document.getElementById("doc-class").value.trim());
    const fileInput = document.getElementById("doc-file");
    if (!fileInput.files[0]) {
      setInlineMessage(errBox, "Please choose a file to upload.", "error");
      return;
    }
    fd.append("file", fileInput.files[0]);

    try {
      await api("/api/faculty/documents", { method: "POST", body: fd });
      e.target.reset();
      toast("Document uploaded and students notified!", "success");
      loadDocuments();
    } catch (err) {
      setInlineMessage(errBox, err.message, "error");
      toast(err.message, "danger");
    }
  });

  async function loadSubmissions() {
    const errBox = document.getElementById("grade-err");
    setInlineMessage(errBox, "");
    try {
      const data = await api("/api/faculty/submissions");
      const subs = data.submissions || [];
      const wrap = document.getElementById("submissions-table");
      if (subs.length === 0) {
        wrap.innerHTML = `<p class="muted">No submissions received yet.</p>`;
        return;
      }
      wrap.innerHTML = `<table><thead><tr><th>Student</th><th>Assignment</th><th>File &amp; Notes</th><th>Marks (0-100)</th><th>Feedback</th><th>Save</th></tr></thead><tbody>${subs
        .map(
          (s) => `<tr>
            <td><strong>${esc(s.student_name)}</strong><div class="muted">${esc(s.class_name || "")}</div></td>
            <td>${esc(s.assignment_title)}<div class="muted">${esc(formatDate(s.submitted_at))}</div></td>
            <td><a href="/api/faculty/submissions/${s.id}/download">${esc(s.original_name)}</a><div class="muted">${esc(s.notes || "")}</div></td>
            <td style="width:105px;"><input type="number" min="0" max="100" id="marks-${s.id}" value="${s.marks !== null ? s.marks : ""}" placeholder="0-100" /></td>
            <td style="min-width:200px;"><input type="text" id="fb-${s.id}" value="${esc(s.feedback || "")}" placeholder="Feedback for student" /></td>
            <td><button type="button" class="btn btn-primary btn-sm" data-grade="${s.id}">Post</button></td>
          </tr>`
        )
        .join("")}</tbody></table>`;

      wrap.querySelectorAll("[data-grade]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          setInlineMessage(errBox, "");
          const id = btn.getAttribute("data-grade");
          const marks = document.getElementById(`marks-${id}`).value;
          const feedback = document.getElementById(`fb-${id}`).value.trim();
          if (marks === "" || Number(marks) < 0 || Number(marks) > 100) {
            setInlineMessage(errBox, "Please enter marks between 0 and 100 before posting.", "error");
            return;
          }
          try {
            await api(`/api/faculty/submissions/${id}/grade`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ marks: Number(marks), feedback }),
            });
            toast("Marks & feedback saved! Student notified.", "success");
            loadSubmissions();
          } catch (err) {
            setInlineMessage(errBox, err.message, "error");
            toast(err.message, "danger");
          }
        });
      });
    } catch (err) {
      setInlineMessage(errBox, err.message, "error");
    }
  }

  async function loadAlerts() {
    try {
      const data = await api("/api/alerts");
      updateAlertBadge(data.openCount);

      document.getElementById("trusted-ips-box").innerHTML =
        data.trustedIps.length === 0
          ? `<p class="muted">No trusted student IPs recorded yet.</p>`
          : data.trustedIps
              .map(
                (ip) => `<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:12px;">
                  <strong>${esc(ip.student_name)}</strong>: <span class="mono">${esc(ip.ip_address)}</span>
                  <span class="badge badge-green" style="margin-left:6px;">Trusted</span>
                  <div class="muted">${esc(ip.label || "")} &middot; ${esc(formatDate(ip.created_at))}</div>
                </div>`
              )
              .join("");

      document.getElementById("blocked-sessions-box").innerHTML = `
        <div class="muted mb-16"><strong>Blocked Student IPs:</strong> ${
          data.blockedIps.length === 0
            ? "None"
            : data.blockedIps
                .map(
                  (b) => `<span class="badge badge-red mono" style="margin:2px 4px 2px 0;">
                    ${esc(b.student_name || "Global")}: ${esc(b.ip_address)}
                    <button type="button" data-unblock="${b.id}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:900;margin-left:4px;" title="Unblock IP">&times;</button>
                  </span>`
                )
                .join("")
        }</div>
        <div class="muted"><strong>Active Student Sessions (${data.activeSessions.length}):</strong></div>
        ${
          data.activeSessions.length === 0
            ? `<p class="muted">No active student sessions.</p>`
            : data.activeSessions
                .map(
                  (s) => `<div style="font-size:12px;padding:5px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:8px;align-items:center;">
                    <span><strong>${esc(s.student_name)}</strong> · <span class="mono">${esc(s.ip_address)}</span> · ${esc(s.browser)} (${esc(s.device)})</span>
                    <button type="button" class="btn btn-outline btn-sm" data-kill-session="${s.id}">End</button>
                  </div>`
                )
                .join("")
        }
      `;

      document.querySelectorAll("[data-unblock]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await api(`/api/alerts/blocked/${btn.getAttribute("data-unblock")}`, { method: "DELETE" });
            toast("IP address unblocked.", "success");
            loadAlerts();
          } catch (err) {
            toast(err.message, "danger");
          }
        });
      });

      document.querySelectorAll("[data-kill-session]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await api(`/api/alerts/sessions/${btn.getAttribute("data-kill-session")}`, { method: "DELETE" });
            toast("Student session terminated.", "info");
            loadAlerts();
          } catch (err) {
            toast(err.message, "danger");
          }
        });
      });

      renderFacultySecurityAlerts(document.getElementById("alerts-list"), data.alerts, () => {
        loadAlerts();
        loadOverview();
      });
    } catch (err) {
      setInlineMessage(pageErr, err.message, "error");
    }
  }

  document.getElementById("refresh-alerts").addEventListener("click", loadAlerts);

  // Instant real-time student security alerts via SSE (no refresh needed!)
  connectLiveEvents((evt) => {
    if (evt.type === "connected") {
      const badge = document.getElementById("live-status");
      if (badge) {
        badge.textContent = "Live Updates Active";
        badge.className = "badge badge-green";
      }
      return;
    }
    if (evt.type === "security_alert") {
      const who = evt.payload?.student_name || evt.payload?.target_email || "Student";
      toast(`SECURITY ALERT: ${who} — ${evt.payload?.action} (${evt.payload?.ip_address})`, "danger");
      loadAlerts();
      loadOverview();
    } else if (evt.type === "security_alert_updated") {
      loadAlerts();
      loadOverview();
    }
  });

  // Initial load
  await loadOverview();
})();
