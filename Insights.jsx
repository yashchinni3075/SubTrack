import React, { useState, useRef } from "react";
import { Wallet, Bell, Download, X } from "lucide-react";

export function Budget({ demo, monthly, money, accountLimit, saveBudget }) {
  const [limit, setLimit] = useState(() => (demo ? 4000 : accountLimit));
  const dialog = useRef(null);
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  async function update(value) {
    if (!demo) {
      setPending(true);
      try {
        await saveBudget(value);
        setProblem("");
      } catch (e) {
        setProblem(e.message);
        return;
      } finally {
        setPending(false);
      }
    }
    setLimit(value);
    dialog.current.close();
  }
  const balance = Math.round(limit * 100) - Math.round(monthly * 100);
  return (
    <article className="budget">
      <div className="line">
        <Wallet />
        <strong>Monthly budget</strong>
        <button
          onClick={() => {
            dialog.current.querySelector("form").reset();
            dialog.current.showModal();
          }}
        >
          {limit ? "Edit budget" : "Set budget"}
        </button>
      </div>
      {limit > 0 ? (
        <>
          <div className="line">
            <span>
              {money(monthly)} of {money(limit)}
            </span>
            <strong className={balance < 0 ? "excess" : ""}>
              {money(Math.abs(balance) / 100)} {balance < 0 ? "over" : "left"}
            </strong>
          </div>
          <progress
            aria-label="Monthly budget used"
            max={limit}
            value={Math.min(limit, monthly)}
            className={balance < 0 ? "excess" : ""}
          />
        </>
      ) : (
        <small>Set a spending limit to track how much you have left.</small>
      )}
      <dialog ref={dialog}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            update(Number(e.currentTarget.limit.value));
          }}
        >
          <h3>
            Monthly budget
            <button
              type="button"
              aria-label="Close budget"
              onClick={() => dialog.current.close()}
            >
              <X />
            </button>
          </h3>
          <label>
            Monthly limit (₹)
            <input
              name="limit"
              type="number"
              min="0.01"
              step="0.01"
              max="100000000"
              required
              defaultValue={limit || ""}
            />
          </label>
          <small>
            {demo
              ? "Demo changes are temporary."
              : "Saved to your account. Annual plans count at one twelfth of their price."}
          </small>
          {problem && <aside role="alert">{problem}</aside>}
          <button disabled={pending} className="primary">
            Save budget
          </button>
          {limit > 0 && (
            <button
              disabled={pending}
              type="button"
              className="remove"
              onClick={() => {
                dialog.current.querySelector("form").reset();
                update(0);
              }}
            >
              Remove budget
            </button>
          )}
        </form>
      </dialog>
    </article>
  );
}
export function Alerts({ due, money, selected, toggle }) {
  const sum = due.reduce((s, i) => s + Math.round(i.amount * 100), 0) / 100;
  return (
    <article className="alerts">
      <div className="line">
        <Bell />
        <strong>Due within 3 days</strong>
        <button disabled={!due.length && !selected} onClick={toggle}>
          {selected ? "Show all" : "View due"}
        </button>
      </div>
      <div className="line">
        <strong>{money(sum)}</strong>
        <span>
          {due.length} {due.length === 1 ? "renewal" : "renewals"}
        </span>
      </div>
    </article>
  );
}
export function ExportButton({ rows, date }) {
  function download() {
    const quote = (value) => '"' + String(value).replaceAll('"', '""') + '"';
    const data = rows.map((i) =>
      [
        /^[=+@-]/.test(i.name) ? "'" + i.name : i.name,
        i.category,
        i.amount.toFixed(2),
        i.cycle,
        i.date,
        i.active ? i.next : "",
        i.active ? "Active" : "Cancelled",
      ]
        .map(quote)
        .join(","),
    );
    const csv = [
      "Service,Category,Price INR,Cycle,Billing date,Next renewal,Status",
      ...data,
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "subtrack-" + date + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <button
      className="export"
      aria-label="Export CSV"
      title="Download visible subscriptions"
      disabled={!rows.length}
      onClick={download}
    >
      <Download />
      <span>Export CSV</span>
    </button>
  );
}
