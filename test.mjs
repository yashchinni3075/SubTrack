import test from "node:test";
import jwt from "jsonwebtoken";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { app } from "./api.mjs";
import { renewal, annual } from "./billing.mjs";
import { once } from "node:events";
test("month end and leap years", () => {
  assert.equal(
    renewal({ date: "2024-01-31", cycle: "Monthly" }, "2025-02-02"),
    "2025-02-28",
  );
  assert.equal(
    renewal({ date: "2024-02-29", cycle: "Annual" }, "2027-03-01"),
    "2028-02-29",
  );
  assert.equal(
    renewal({ date: "2024-01-31", cycle: "Monthly" }, "2025-03-01"),
    "2025-03-31",
  );
});
test("annual costs exclude cancelled plans", () =>
  assert.equal(
    annual([
      { active: true, amount: 10.1, cycle: "Monthly" },
      { active: true, amount: 5, cycle: "Annual" },
      { active: false, amount: 200 },
    ]),
    126.2,
  ));
test("subscription schema rejects unsupported categories and billing cycles", () => {
  const Plan = mongoose.model("Subscription");
  const invalid = new Plan({
    owner: new mongoose.Types.ObjectId(),
    category: "Unknown",
    cycle: "Daily",
  }).validateSync();
  assert.equal(invalid.errors.category.kind, "enum");
  assert.equal(invalid.errors.cycle.kind, "enum");
});
test("subscription API and optional browser checks", async (t) => {
  const db = "subtrack_test_" + crypto.randomUUID().replaceAll("-", "");
  const port = Number(process.env.TEST_MONGO_PORT || 27017);
  await mongoose.connect(`mongodb://127.0.0.1:${port}/` + db, {
    serverSelectionTimeoutMS: 4000,
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    try {
      await mongoose.connection.collection("subscriptions").deleteMany({});
      await mongoose.connection.collection("users").deleteMany({});
    } finally {
      await mongoose.disconnect();
    }
  });
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  let cookie = "";
  const auth = (path, data) =>
    fetch(origin + "/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify(data),
    });
  const credentials = {
    email: "one@example.test",
    name: "One",
    password: crypto.randomUUID(),
  };
  const token = (r) => r.headers.get("set-cookie").split(";")[0];
  const call = (method, id = "", data) =>
    fetch(origin + "/api/subscriptions" + id, {
      method,
      headers: { "Content-Type": "application/json", cookie },
      body: method === "GET" ? undefined : JSON.stringify(data || {}),
    });
  const plan = {
    name: "Music",
    amount: 100,
    category: "Other",
    active: true,
    date: "2026-09-30",
    cycle: "Monthly",
  };
  assert.equal((await call("GET")).status, 401);
  assert.equal(
    (await auth("register", { ...credentials, password: "short" })).status,
    400,
  );
  const first = await auth("register", credentials);
  assert.equal(first.status, 200);
  const original = token(first);
  assert.equal((await auth("register", credentials)).status, 409);
  assert.equal(
    (await auth("login", { ...credentials, password: crypto.randomUUID() }))
      .status,
    401,
  );
  const record = await mongoose.connection
    .collection("users")
    .findOne({ email: credentials.email });
  cookie =
    "subtrack=" +
    jwt.sign({ sub: String(record._id) }, record.sessionKey, { expiresIn: -1 });
  assert.equal((await call("GET")).status, 401);
  cookie = original;
  const setBudget = (budget) =>
    fetch(origin + "/api/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ budget }),
    });
  const readBudget = async () => {
    const response = await fetch(origin + "/api/me", { headers: { cookie } });
    assert.equal(response.status, 200);
    return (await response.json()).budget;
  };
  assert.equal((await setBudget(1250.75)).status, 200);
  for (const invalid of [-1, 0.001, 100000001, "100", null]) {
    assert.equal((await setBudget(invalid)).status, 400);
  }
  assert.equal(await readBudget(), 1250.75);
  for (const fields of [
    { amount: 0 },
    { date: "2026-02-31" },
    { name: "  " },
    { cycle: "Daily" },
  ])
    assert.equal((await call("POST", "", { ...plan, ...fields })).status, 400);
  const created = await call("POST", "", plan);
  assert.equal(created.status, 201);
  const id = "/" + (await created.json())._id;
  cookie = token(
    await auth("register", { ...credentials, email: "two@example.test" }),
  );
  assert.equal(await readBudget(), 0);
  assert.equal((await setBudget(900)).status, 200);
  assert.equal(await readBudget(), 900);
  assert.deepEqual(await (await call("GET")).json(), []);
  assert.equal((await call("PUT", id, plan)).status, 404);
  assert.equal((await call("DELETE", id)).status, 404);
  assert.equal((await auth("logout", {})).status, 200);
  assert.equal((await call("GET")).status, 401);
  cookie = original;
  assert.equal(await readBudget(), 1250.75);
  assert.equal((await setBudget(0)).status, 200);
  assert.equal(await readBudget(), 0);
  const revised = {
    ...plan,
    active: false,
    amount: 725.5,
    cycle: "Annual",
    category: "Design",
  };
  const updated = await call("PUT", id, revised);
  assert.equal(updated.status, 200);
  const returned = await updated.json();
  for (const [key, value] of Object.entries(revised)) {
    assert.equal(returned[key], value);
  }
  for (const invalid of [{ category: "Unknown" }, { cycle: "Daily" }]) {
    assert.equal(
      (await call("PUT", id, { ...revised, ...invalid })).status,
      400,
    );
  }
  assert.deepEqual(await (await call("GET")).json(), [returned]);
  const renewed = token(await auth("login", credentials));
  assert.equal((await call("GET")).status, 401);
  cookie = "theme=dark; " + renewed + "; language=en";
  assert.equal((await call("GET")).status, 200);
  assert.equal((await (await call("GET")).json())[0].active, false);
  assert.equal((await call("DELETE", id)).status, 200);
  assert.equal((await call("DELETE", id)).status, 404);
  assert.deepEqual(await (await call("GET")).json(), []);
  if (process.env.UI_TEST !== "1") return;
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 980 },
    });
    page.setDefaultTimeout(9000);
    await page.goto(origin);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Try demo");
    await page.waitForSelector("em.on");
    await page.screenshot({ path: "dashboard.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await click("Toggle theme");
    await click("View due");
    await page.screenshot({ path: "mobile.png", fullPage: true });
    await click("Toggle theme");
    await page.setViewportSize({ width: 1360, height: 980 });
    await click("Exit demo");
    await page.screenshot({ path: "signin.png" });
    await click("Create an account");
    await page.fill("[name=name]", "Tester");
    await page.fill("[name=email]", "browser@example.test");
    await page.fill("[name=password]", credentials.password);
    const password = page.locator("[name=password]");
    assert.equal(await password.getAttribute("type"), "password");
    await click("Show password");
    assert.equal(await password.getAttribute("type"), "text");
    await click("Hide password");
    assert.equal(await password.getAttribute("type"), "password");
    assert.equal(await password.inputValue(), credentials.password);
    await click("Create account");
    await click("Add subscription");
    await page.fill("[name=name]", "Music");
    await page.fill("[name=amount]", "100");
    await click("Save subscription");
    await page.waitForSelector('[aria-label="Edit Music"]');
    await click("Set budget");
    await page.fill("[name=limit]", "75");
    await click("Save budget");
    await page.waitForSelector(".budget .excess");
    await page.reload();
    await click("Edit Music");
    assert.match(await page.innerText(".budget"), /₹25 over/);
    await page.fill("[name=amount]", "1200");
    await page.selectOption("[name=cycle]", "Annual");
    await click("Save subscription");
    await page.waitForSelector('.row small:text("Annual")');
    assert.equal(await page.textContent("h2"), "₹100");
    assert.match(await page.innerText(".hero"), /1,200 per year/);
    assert.equal(await page.textContent(".chart strong"), "100%");
    assert.match(await page.innerText("section article:last-child"), /Music/);
    await click("Edit Music");
    await page.selectOption("[name=status]", "Cancelled");
    await click("Save subscription");
    await page.waitForSelector('em:text("Cancelled")');
    assert.equal(await page.textContent("h2"), "₹0");
    assert.equal(await page.locator(".chart strong").count(), 0);
    assert.equal(await page.locator("section article:last-child p").count(), 0);
    page.once("dialog", (d) => d.accept());
    await click("Delete Music");
    await page.waitForSelector("center");
    await click("Try demo");
    await page.waitForSelector("em.on");
    assert.match(await page.innerText(".alerts"), /₹1,849/);
    await click("View due");
    assert.equal(await page.locator("em").count(), 2);
    const download = page.waitForEvent("download");
    await click("Export CSV");
    const { readFile } = await import("node:fs/promises");
    const csv = await readFile(await (await download).path(), "utf8");
    assert.equal(csv.split("\r\n").length, 3);
    assert.match(csv, /Netflix/);
    assert.match(csv, /Figma/);
    assert.doesNotMatch(csv, /Spotify/);
    await click("Show all");
    const status = '[aria-label="Filter status"]';
    await page.selectOption(status, "Active");
    assert.equal(await page.locator("em").count(), 5);
    await page.selectOption(status, "Cancelled");
    assert.equal(await page.locator("em").count(), 1);
    await page.selectOption(status, "All");
    await page.setViewportSize({ width: 390, height: 844 });
    await click("Toggle theme");
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.fill('[aria-label="Search subscriptions"]', "spotify");
    assert.equal(await page.locator("em").count(), 1);
    await click("Edit Spotify");
    await page.fill("[name=amount]", "0");
    await click("Save subscription");
    assert.ok(await page.locator("form:invalid").count());
    await page.fill("[name=amount]", "350");
    await click("Save subscription");
    await page.waitForSelector("dialog[open]", { state: "detached" });
    assert.equal(await page.textContent(".row > div strong"), "₹350");
    await click("Exit demo");
    assert.match(await page.innerText(".budget"), /₹75 left/);
    await page.waitForSelector("center");
    await page.reload();
    await page.waitForSelector("#root > .dark");
    await page.waitForSelector("button:enabled");
    await click("Log out");
    await page.fill("[name=email]", "browser@example.test");
    await page.fill("[name=password]", credentials.password);
    await page.route(
      "**/api/login",
      (route) =>
        route.fulfill({
          status: 502,
          contentType: "text/html",
          body: "<html>Unavailable</html>",
        }),
      { times: 1 },
    );
    await click("Sign in");
    await page.getByText(/Unexpected server response/).waitFor();
    await click("Sign in");
    await page.waitForSelector(".budget progress");
    assert.match(await page.innerText(".budget"), /₹75 left/);
    assert.deepEqual(await (await call("GET")).json(), []);
  } finally {
    await browser.close();
  }
});
