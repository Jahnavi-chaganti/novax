(async function () {
  const { esc, formatDate, formatBytes, toast, setInlineMessage, api, connectLiveEvents } =
    window.PortalUI;

  const pageErr = document.getElementById("student-error-box");
  let currentUser = null;

  try {
    const me = await api("/api/auth/me");
    if (me.user.role !== "student") {
      window.location.href = "/login-student.html";
      return;
    }
    if (me.user.must_change_password) {
      window.location.href = "/change-password.html?forced=1";
      return;
    }
    currentUser = me.user;
    document.getElementById("user-name").textContent = currentUser.full_name;
    document.getElementById("user-email").textContent = currentUser.email;
    document.getElementById("student-class").textContent = `Class: ${currentUser.class_name || "General"}`;
    document.getElementById("welcome-heading").textContent = `Welcome, ${currentUser.full_name}`;
  } catch {
    window.location.href = "/login-student.html";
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
    if (tab === "dashboard" || tab === "assignments") loadDashboard();
    if (tab === "documents") loadDocuments();
    if (tab === "notifications") loadNotifications();
  }

  document.querySelectorAll(".nav-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });

  document.getElementById("logout-btn").addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" });
    window.location.href = "/login-student.html";
  });

  function updateNotifBadge(notifs) {
    const nb = document.getElementById("notif-badge");
    nb.textContent = notifs;
    nb.classList.toggle("hidden", notifs <= 0);
  }

  async function loadDashboard() {
    try {
      const data = await api("/api/student/dashboard");
      const s = data.summary;
      document.getElementById("kpi-pending").textContent = s.pending;
      document.getElementById("kpi-submitted").textContent = s.submitted;
      document.getElementById("kpi-overdue").textContent = s.overdue;
      document.getElementById("kpi-notifs").textContent = s.unreadNotifications;
      updateNotifBadge(s.unreadNotifications);

      const dp = document.getElementById("dash-pending");
      dp.innerHTML =
        data.pending.length === 0
          ? `<p class="muted">All caught up! No pending assignments.</p>`
          : data.pending
              .map(
                (a) => `<div style="padding:10px 0;border-bottom:1px solid var(--border);">
                  <strong>${esc(a.title)}</strong>
                  <div class="muted">Due ${esc(formatDate(a.due_date))} &middot; ${esc(a.faculty_name)}</div>
                </div>`
              )
              .join("");

      const other = [...data.overdue, ...data.submitted];
      document.getElementById("dash-other").innerHTML =
        other.length === 0
          ? `<p class="muted">No overdue or submitted assignments yet.</p>`
          : other
              .map(
                (a) => `<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:8px;">
                  <div>
                    <strong>${esc(a.title)}</strong>
                    <div class="muted">${a.marks !== null ? `Marks: ${a.marks}/100` : `Due ${esc(formatDate(a.due_date))}`}</div>
                  </div>
                  <span class="badge ${a.status === "submitted" ? "badge-green" : "badge-red"}">${esc(a.status)}</span>
                </div>`
              )
              .join("");

      const container = document.getElementById("assignments-container");
      if (data.assignments.length === 0) {
        container.innerHTML = `<div class="card"><p class="muted">No assignments have been assigned to you yet.</p></div>`;
        return;
      }

      container.innerHTML = data.assignments
        .map((a) => {
          const statusBadge =
            a.status === "submitted"
              ? `<span class="badge badge-green">Submitted</span>`
              : a.status === "overdue"
                ? `<span class="badge badge-red">Overdue</span>`
                : `<span class="badge badge-amber">Pending</span>`;

          return `<div class="card mb-16">
            <div class="card-title">
              <span>${esc(a.title)}</span>
              ${statusBadge}
            </div>
            <p style="font-size:13px;color:#334155;margin-bottom:8px;">${esc(a.description)}</p>
            <div class="muted mb-16">
              Faculty: ${esc(a.faculty_name)} &middot; Due: <strong>${esc(formatDate(a.due_date))}</strong>
            </div>

            ${
              a.documents.length
                ? `<div class="flex-gap mb-16">${a.documents
                    .map(
                      (d) => `<a class="btn btn-outline btn-sm" href="/api/student/documents/${d.id}/download">Download: ${esc(d.original_name)} (${esc(formatBytes(d.size_bytes))})</a>`
                    )
                    .join("")}</div>`
                : ""
            }

            ${
              a.submission_id
                ? `<div class="banner banner-success">
                     <strong>Submitted:</strong> <a href="/api/student/submissions/${a.submission_id}/download">${esc(a.submission_file)}</a>
                     (${esc(formatDate(a.submitted_at))})
                     ${a.submission_notes ? `<div>Notes: ${esc(a.submission_notes)}</div>` : ""}
                     ${
                       a.marks !== null
                         ? `<div style="margin-top:6px;"><strong>Marks: ${a.marks}/100</strong>${a.feedback ? ` &middot; Feedback: ${esc(a.feedback)}` : ""}</div>`
                         : `<div class="muted" style="margin-top:4px;">Awaiting grading from faculty.</div>`
                     }
                   </div>`
                : ""
            }

            <div class="banner banner-error hidden" id="sub-err-${a.id}"></div>

            ${
              a.is_overdue
                ? `<div class="banner banner-error">Deadline has passed — uploads are locked for this assignment.</div>`
                : `<form class="submit-form" data-assignment-id="${a.id}" style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:12px;">
                     <div class="grid-2">
                       <div class="form-group" style="margin-bottom:0;">
                         <label>${a.submission_id ? "Replace Submission File" : "Upload Submission File"} (PDF, DOCX, TXT, PPTX, CSV, Images, ZIP, PY/C/Java — max 10 MB)</label>
                         <input type="file" name="file" required />
                       </div>
                       <div class="form-group" style="margin-bottom:0;">
                         <label>Notes (optional)</label>
                         <input type="text" name="notes" placeholder="Add a short note for your faculty" />
                       </div>
                     </div>
                     <button type="submit" class="btn btn-primary btn-sm mt-12">${a.submission_id ? "Update Submission" : "Submit Assignment"}</button>
                   </form>`
            }
          </div>`;
        })
        .join("");

      container.querySelectorAll(".submit-form").forEach((form) => {
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const id = form.getAttribute("data-assignment-id");
          const errBox = document.getElementById(`sub-err-${id}`);
          setInlineMessage(errBox, "");
          const fd = new FormData(form);
          try {
            const res = await api(`/api/student/assignments/${id}/submit`, {
              method: "POST",
              body: fd,
            });
            toast(res.message, "success");
            loadDashboard();
          } catch (err) {
            setInlineMessage(errBox, err.message, "error");
            toast(err.message, "danger");
          }
        });
      });
    } catch (err) {
      setInlineMessage(pageErr, err.message, "error");
    }
  }

  async function loadDocuments() {
    try {
      const data = await api("/api/student/documents");
      const docs = data.documents || [];
      const wrap = document.getElementById("documents-table");
      if (docs.length === 0) {
        wrap.innerHTML = `<p class="muted">No documents shared with your class yet.</p>`;
        return;
      }
      wrap.innerHTML = `<table><thead><tr><th>Title</th><th>Uploaded By</th><th>File</th><th>Size</th><th>Action</th></tr></thead><tbody>${docs
        .map(
          (d) => `<tr>
            <td><strong>${esc(d.title)}</strong>${d.assignment_title ? `<div class="muted">${esc(d.assignment_title)}</div>` : ""}</td>
            <td>${esc(d.faculty_name)}</td>
            <td class="mono">${esc(d.original_name)}</td>
            <td class="muted">${esc(formatBytes(d.size_bytes))}</td>
            <td><a class="btn btn-primary btn-sm" href="/api/student/documents/${d.id}/download">Download</a></td>
          </tr>`
        )
        .join("")}</tbody></table>`;
    } catch (err) {
      setInlineMessage(pageErr, err.message, "error");
    }
  }

  async function loadNotifications() {
    try {
      const data = await api("/api/student/notifications");
      const list = document.getElementById("notifications-list");
      const items = (data.notifications || []).filter((n) => n.type !== "security");
      if (items.length === 0) {
        list.innerHTML = `<div class="card"><p class="muted">No notifications yet.</p></div>`;
        return;
      }
      list.innerHTML = items
        .map(
          (n) => `<div class="card mb-16" style="border-left:4px solid ${
            n.type === "grade" ? "var(--success)" : "var(--primary)"
          };opacity:${n.is_read ? "0.75" : "1"};">
            <div class="flex-gap" style="justify-content:space-between;">
              <strong>${esc(n.title)}</strong>
              <span class="badge ${n.type === "grade" ? "badge-green" : "badge-blue"}">${esc(n.type)}</span>
            </div>
            <p style="font-size:13px;color:#334155;margin:4px 0;">${esc(n.message)}</p>
            <span class="muted">${esc(formatDate(n.created_at))}</span>
          </div>`
        )
        .join("");
    } catch (err) {
      setInlineMessage(pageErr, err.message, "error");
    }
  }

  document.getElementById("mark-all-read").addEventListener("click", async () => {
    try {
      await api("/api/student/notifications/read-all", { method: "POST" });
      toast("All notifications marked as read.", "success");
      loadNotifications();
      loadDashboard();
    } catch (err) {
      setInlineMessage(pageErr, err.message, "error");
    }
  });

  // Live assignment & grade notifications ONLY (never security alerts)
  connectLiveEvents((evt) => {
    if (evt.type === "notification" && evt.payload?.type !== "security") {
      toast(evt.payload.title, "info");
      loadDashboard();
    }
  });

  await loadDashboard();
})();
