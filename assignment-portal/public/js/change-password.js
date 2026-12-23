(async function () {
  const errBox = document.getElementById("error-box");
  const okBox = document.getElementById("ok-box");
  const forcedBanner = document.getElementById("forced-banner");
  let userRole = "student";

  try {
    const me = await PortalUI.api("/api/auth/me");
    userRole = me.user.role;
    if (me.user.must_change_password || new URLSearchParams(location.search).get("forced") === "1") {
      forcedBanner.classList.remove("hidden");
    }
  } catch {
    window.location.href = "/";
    return;
  }

  document.getElementById("pw-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    errBox.classList.add("hidden");
    okBox.classList.add("hidden");

    const currentPassword = document.getElementById("current-password").value;
    const newPassword = document.getElementById("new-password").value;
    const confirmPassword = document.getElementById("confirm-password").value;

    if (newPassword !== confirmPassword) {
      errBox.textContent = "New passwords do not match.";
      errBox.classList.remove("hidden");
      return;
    }

    try {
      const res = await PortalUI.api("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      okBox.textContent = res.message + " Redirecting...";
      okBox.classList.remove("hidden");
      setTimeout(() => {
        window.location.href = userRole === "faculty" ? "/faculty.html" : "/student.html";
      }, 1200);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove("hidden");
    }
  });
})();
