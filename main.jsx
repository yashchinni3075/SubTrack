import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Account, api } from "./Account.jsx";
import {
  Layers,
  Sun,
  Moon,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  CalendarDays,
  ArrowUpRight,
} from "lucide-react";
import { annual, renewal, categories, cycles, iso } from "./billing.mjs";
import "./style.css";
import { Budget, Alerts, ExportButton } from "./Insights.jsx";
const colors = ["#7556ef", "#21bda4", "#ff9461", "#55a4fc", "#ea68aa"];
const money = (n) =>
  n.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
const short = (d) =>
  new Date(d + "T12:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const today = () => iso(new Date());
function sample() {
  return [
    ["Netflix", 649, 0, 1],
    ["Figma", 1200, 2, 3],
    ["Spotify", 119, 0, 6],
    ["Notion", 800, 1, 12],
    ["Google One", 1300, 3, 19],
    ["YouTube Premium", 149, 0, 23],
  ].map(([name, amount, c, days], i) => {
    let d = new Date();
    d.setDate(d.getDate() + days);
    return {
      name,
      amount,
      category: categories[c],
      date: iso(d),
      cycle: i === 4 ? "Annual" : "Monthly",
      active: i !== 5,
      _id: String(i),
    };
  });
}
function App({ user, logout, saveBudget }) {
  const request = (method = "GET", item) =>
    api(
      "subscriptions" + (item?._id ? "/" + item._id : ""),
      method,
      item,
      user.id,
    );
  const [day, setDay] = useState(today);
  useEffect(() => {
    const timer = setInterval(() => setDay(today()), 30000);
    return () => clearInterval(timer);
  }, []);
  const cutoff = new Date(day + "T12:00:00");
  cutoff.setDate(cutoff.getDate() + 3);
  const end = iso(cutoff);
  const soon = (i) => i.active && i.next <= end;
  const [saved, save] = useState([]),
    [demo, setDemo] = useState(() => (user.id ? null : sample())),
    [dark, theme] = useState(localStorage.theme === "dark"),
    [q, search] = useState(""),
    [status, filter] = useState("All"),
    [edit, open] = useState(null),
    [error, warn] = useState(""),
    [busy, wait] = useState(!!user.id);
  useEffect(() => {
    if (!user.id) return;
    request()
      .then(save)
      .catch((e) => warn(e.message))
      .finally(() => wait(false));
  }, []);
  const items = demo || saved;
  const list = items
    .map((i) => ({ ...i, next: renewal(i, day) }))
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) || a.next.localeCompare(b.next),
    );
  const active = list.filter((i) => i.active),
    total = annual(active);
  let start = 0;
  const groups = categories
    .map((name, i) => ({
      name,
      color: colors[i],
      sum: annual(active.filter((a) => a.category === name)),
    }))
    .filter((g) => g.sum);
  const segments = groups
    .map((g) => {
      const from = start;
      start += (100 * g.sum) / total;
      return g.color + " " + from + "% " + start + "%";
    })
    .join(",");
  const rows = list.filter(
    (i) =>
      i.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (status === "Due soon"
        ? soon(i)
        : status === "All" || i.active === (status === "Active")),
  );
  async function change(method, item) {
    wait(true);
    warn("");
    try {
      const result = demo
        ? { ...item, _id: item._id || crypto.randomUUID() }
        : await request(method, item);
      const rest = items.filter((i) => i._id !== result._id);
      (demo ? setDemo : save)(method === "DELETE" ? rest : [...rest, result]);
      open(null);
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    change(edit._id ? "PUT" : "POST", {
      ...data,
      _id: edit._id,
      amount: Number(data.amount),
      active: data.status === "Active",
    });
  }
  return (
    <div className={dark ? "dark" : ""}>
      <header>
        <nav>
          <strong>
            <b>
              <Layers />
            </b>
            SubTrack
          </strong>
          <span className="grow" />
          {user.id && (
            <span className="person" title={user.email}>
              {user.name}
            </span>
          )}
          <button
            disabled={busy}
            onClick={() => {
              if (!user.id) return logout();
              setDemo(demo ? null : sample());
              filter("All");
              search("");
            }}
          >
            {demo ? "Exit demo" : "Try demo"}
          </button>
          <button
            aria-label="Toggle theme"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              theme(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {user.id && (
            <button
              disabled={busy}
              onClick={() => logout().catch((e) => warn(e.message))}
            >
              Log out
            </button>
          )}
        </nav>
      </header>
      <main>
        {demo && (
          <aside>Demo mode · Changes disappear when you exit or refresh.</aside>
        )}
        <div className="bar">
          <div className="grow">
            <h1>Overview</h1>
            <span>{short(today())}</span>
          </div>
          <button
            className="primary"
            disabled={busy}
            onClick={() => open({ active: true, date: today() })}
          >
            <Plus /> Add subscription
          </button>
        </div>
        {error && !edit && <aside role="alert">{error}</aside>}
        <section>
          <article className="hero">
            <label>Average monthly spend</label>
            <h2>{money(total / 12)}</h2>
            <div>{money(total)} per year</div>
            <footer>
              {active.length} active subscriptions <ArrowUpRight />
            </footer>
          </article>
          <article>
            <h3>Spending by category</h3>
            <div className="chart">
              <div
                className="ring"
                style={{
                  background: total
                    ? "conic-gradient(" + segments + ")"
                    : "var(--line)",
                }}
              >
                <b>
                  {groups.length}
                  <small>categories</small>
                </b>
              </div>
              <div className="grow">
                {groups.map((g) => (
                  <p key={g.name}>
                    <i style={{ background: g.color }} />
                    {g.name}
                    <strong>{Math.round((g.sum / total) * 100)}%</strong>
                  </p>
                ))}
                {!total && "No active plans"}
              </div>
            </div>
          </article>
          <article>
            <h3>
              <CalendarDays /> Next renewals
            </h3>
            {active.slice(0, 3).map((i) => (
              <p key={i._id}>
                <span className="grow">
                  {i.name}
                  <small className={soon(i) ? "urgent" : ""}>
                    {i.next === day ? "Today" : short(i.next)}
                  </small>
                </span>
                <strong>{money(i.amount)}</strong>
              </p>
            ))}
            {!total && "Your next three payments will appear here."}
          </article>
        </section>
        <div className="insights">
          <Budget
            accountLimit={user.budget}
            saveBudget={saveBudget}
            key={demo ? "demo" : "saved"}
            demo={!!demo}
            monthly={total / 12}
            money={money}
          />
          <Alerts
            due={active.filter(soon)}
            money={money}
            selected={status === "Due soon"}
            toggle={() => {
              search("");
              filter(status === "Due soon" ? "All" : "Due soon");
            }}
          />
        </div>
        <div className="bar tools">
          <h3 className="grow">Subscriptions ({rows.length})</h3>
          <div className="search">
            <Search />
            <input
              aria-label="Search subscriptions"
              placeholder="Search subscriptions"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => filter(e.target.value)}
          >
            {["All", "Active", "Cancelled", "Due soon"].map((s) => (
              <option key={s} value={s}>
                {s === "All" ? "All statuses" : s}
              </option>
            ))}
          </select>
          <ExportButton rows={rows} date={day} />
        </div>
        <article className="table">
          <div className="row head">
            {[
              "Service",
              "Category",
              "Price",
              "Next renewal",
              "Status",
              "Actions",
            ].map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
          {rows.map((i) => (
            <div className="row" key={i._id}>
              <strong>
                <b
                  style={{
                    background:
                      {
                        Netflix: "#17171b",
                        Spotify: "#19b966",
                        Figma: "#ff7043",
                        Notion: "#242331",
                        "Google One": "#4186ed",
                        "YouTube Premium": "#ed3544",
                      }[i.name] || "#7657ee",
                    color: i.name === "Netflix" ? "#ff2433" : "white",
                  }}
                >
                  {i.name[0].toUpperCase()}
                </b>
                {i.name}
              </strong>
              <span>{i.category}</span>
              <div>
                <strong>{money(i.amount)}</strong>
                <small>{i.cycle}</small>
              </div>
              <span className={soon(i) ? "urgent" : ""}>
                {i.active ? (i.next === day ? "Today" : short(i.next)) : "—"}
              </span>
              <em className={i.active ? "on" : ""}>
                {i.active ? "Active" : "Cancelled"}
              </em>
              <div>
                <button
                  disabled={busy}
                  aria-label={"Edit " + i.name}
                  onClick={() => open(i)}
                >
                  <Pencil />
                </button>
                <button
                  disabled={busy}
                  aria-label={"Delete " + i.name}
                  onClick={() =>
                    confirm("Delete " + i.name + "?") && change("DELETE", i)
                  }
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          ))}
          {!rows.length && (
            <center>
              {busy
                ? "Loading…"
                : items.length
                  ? "No matches. Try another search or status."
                  : "Add your first subscription or try the demo."}
            </center>
          )}
        </article>
      </main>
      {edit && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) open(null);
          }}
        >
          <form onSubmit={submit}>
            <h3>
              {edit._id ? "Edit" : "Add"} subscription
              <button
                aria-label="Close"
                type="button"
                disabled={busy}
                onClick={() => open(null)}
              >
                <X />
              </button>
            </h3>
            <label>
              Service name
              <input
                name="name"
                required
                maxLength="50"
                pattern=".*\S.*"
                defaultValue={edit.name}
              />
            </label>
            <label>
              Price (₹)
              <input
                name="amount"
                required
                type="number"
                min=".01"
                max="10000000"
                step=".01"
                defaultValue={edit.amount}
              />
            </label>
            {[
              ["category", categories, edit.category],
              ["cycle", cycles, edit.cycle],
              [
                "status",
                ["Active", "Cancelled"],
                edit.active ? "Active" : "Cancelled",
              ],
            ].map(([key, options, value]) => (
              <label key={key}>
                {key}
                <select name={key} defaultValue={value}>
                  {options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Billing date
              <input
                type="date"
                name="date"
                required
                min="1000-01-01"
                max="2999-12-31"
                defaultValue={edit.date}
              />
            </label>
            <small>Past dates roll forward to the next billing cycle.</small>
            {error && <aside role="alert">{error}</aside>}
            <button disabled={busy} className="primary">
              Save subscription
            </button>
          </form>
        </dialog>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Account Dashboard={App} />);
