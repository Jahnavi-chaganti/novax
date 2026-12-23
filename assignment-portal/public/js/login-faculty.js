document.getElementById("fill-demo").addEventListener("click", () => {
  document.getElementById("email").value = "faculty@college.edu";
  document.getElementById("password").value = "Faculty@123";
});

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errBox = document.getElementById("error-box");
  const btn = document.getElementById("submit-btn");
  errBox.classList.add("hidden");
  btn.disabled = true;

  try {
    const data = await PortalUI.api("/api/auth/login/faculty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: document.getElementById("email").value.trim(),
        password: document.getElementById("password").value,
      }),
    });
    if (data.user.must_change_password) {
      window.location.href = "/change-password.html?forced=1";
    } else {
      window.location.href = "/faculty.html";
    }
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove("hidden");
  } finally {
    btn.disabled = false;
  }
});
