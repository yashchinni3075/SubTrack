import React, { useEffect, useState } from "react";
import { Layers, ArrowRight, CheckCircle2 } from "lucide-react";
import "./account.css";

export async function api(path, method = "GET", data, account) {
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(account ? { "X-Account": account } : {}),
    },
    body: data && JSON.stringify(data),
  });
  if (response.status === 401 && account)
    window.dispatchEvent(new Event("expired"));
  const result = await response.json().catch(() => {
    throw Error("Unexpected server response. Refresh the page and try again.");
  });
  if (!response.ok)
    throw Error(result?.error || "Request failed. Please try again.");
  return result;
}
export function Account({ Dashboard }) {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [register, toggle] = useState(false),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    function expired() {
      setUser(null);
      toggle(false);
      warn("Your session ended. Please sign in again.");
    }
    function changed(e) {
      if (e.key === "accountChange") location.reload();
    }
    window.addEventListener("expired", expired);
    window.addEventListener("storage", changed);
    api("me")
      .then(setUser)
      .catch((e) => {
        if (e.message !== "Please sign in again.") warn(e.message);
      })
      .finally(() => setLoading(false));
    return () => {
      window.removeEventListener("expired", expired);
      window.removeEventListener("storage", changed);
    };
  }, []);
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    wait(true);
    warn("");
    try {
      setUser(await api(register ? "register" : "login", "POST", data));
      localStorage.accountChange = crypto.randomUUID();
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  async function logout() {
    if (user.id) {
      await api("logout", "POST", {}, user.id);
      localStorage.accountChange = crypto.randomUUID();
    }
    setUser(null);
    toggle(false);
    warn("");
  }
  if (loading)
    return (
      <div>
        <center>Opening SubTrack…</center>
      </div>
    );
  if (user)
    return (
      <Dashboard
        key={user.id || "guest"}
        user={user}
        logout={logout}
        saveBudget={async (budget) => {
          await api("budget", "PUT", { budget }, user.id);
          setUser({ ...user, budget });
        }}
      />
    );
  return (
    <div className={localStorage.theme === "dark" ? "dark" : ""}>
      <main className="gateway">
        <article className="intro">
          <strong>
            <Layers /> SubTrack
          </strong>
          <h1>Keep track of every renewal.</h1>
          {[
            "See your monthly spend",
            "Set a budget that fits",
            "Spot upcoming charges",
          ].map((s) => (
            <p key={s}>
              <CheckCircle2 />
              {s}
            </p>
          ))}
        </article>
        <article className="access">
          <h1>{register ? "Create account" : "Welcome back"}</h1>
          <small>
            {register
              ? "Set up your personal dashboard."
              : "Sign in to manage your subscriptions."}
          </small>
          <form onSubmit={submit} key={String(register)}>
            {register && (
              <label>
                Name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={50}
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
            <PasswordField register={register} />
            {register && <small>Use at least 12 characters.</small>}
            {error && <aside role="alert">{error}</aside>}
            <button disabled={busy} className="primary">
              {register ? "Create account" : "Sign in"}
              <ArrowRight />
            </button>
          </form>
          <button
            disabled={busy}
            className="switch"
            onClick={() => {
              toggle(!register);
              warn("");
            }}
          >
            {register ? "Already registered? Sign in" : "Create an account"}
          </button>
          <button disabled={busy} onClick={() => setUser({})}>
            Try demo
          </button>
        </article>
      </main>
    </div>
  );
}

function PasswordField({ register }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label htmlFor="password">Password</label>
      <div className="password-field">
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          minLength={12}
          maxLength={128}
          required
          autoComplete={register ? "new-password" : "current-password"}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible(!visible)}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </>
  );
}
