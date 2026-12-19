import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const random = () => randomBytes(32).toString("hex");
const hash = (password, salt) =>
  derive(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 192 * 1024 * 1024,
  });
const User = mongoose.model(
  "User",
  new mongoose.Schema({
    email: { type: String, unique: true },
    name: String,
    salt: String,
    digest: Buffer,
    sessionKey: String,
    budget: { type: Number, default: 0 },
  }),
);
const profile = ({ id, name, email, budget }) => ({ id, name, email, budget });
const cookie = {
  httpOnly: true,
  sameSite: "strict",
  path: "/",
  secure: process.env.NODE_ENV === "production",
};
const denied = (res) =>
  res.status(401).json({ error: "Please sign in again." });
async function requireUser(req, res, next) {
  const token = req.headers.cookie
    ?.split(/;\s*/)
    .find((s) => s.startsWith("subtrack="))
    ?.slice(9);
  if (!token) return denied(res);
  // Only use the unverified subject to find the signing key.
  const id = jwt.decode(token)?.sub;
  if (typeof id !== "string" || !mongoose.isObjectIdOrHexString(id))
    return denied(res);
  const user = await User.findById(id).select("-salt -digest");
  if (!user?.sessionKey) return denied(res);
  try {
    jwt.verify(token, user.sessionKey, { algorithms: ["HS256"], subject: id });
  } catch {
    return denied(res);
  }
  if (req.get("X-Account") && req.get("X-Account") !== user.id)
    return denied(res);
  req.user = user;
  next();
}
export function installAuth(app) {
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.method !== "GET" &&
      (!req.is("application/json") ||
        req.get("Sec-Fetch-Site") === "cross-site")
    )
      return res.status(403).json({ error: "Invalid request." });
    next();
  });
  const limit = rateLimit({
    windowMs: 60000,
    limit: 15,
    message: { error: "Too many attempts. Try again in a minute." },
  });
  app.post(["/api/register", "/api/login"], limit, async (req, res) => {
    const register = req.path === "/api/register";
    const { email: raw, password, name } = req.body || {};
    const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128 ||
      !password.trim() ||
      (register &&
        (typeof name !== "string" || !name.trim() || name.length > 50))
    )
      return res
        .status(400)
        .json({
          error: "Check your details. Use a password of 12–128 characters.",
        });
    let user;
    const sessionKey = random();
    if (register) {
      await User.init();
      const salt = random();
      try {
        user = await User.create({
          email,
          name: name.trim(),
          salt,
          digest: await hash(password, salt),
          sessionKey,
        });
      } catch (e) {
        if (e.code === 11000)
          return res
            .status(409)
            .json({
              error: "This email is already registered. Sign in instead.",
            });
        throw e;
      }
    } else {
      user = await User.findOne({ email });
      const digest = await hash(password, user?.salt || random());
      if (!user || !timingSafeEqual(digest, user.digest))
        return res.status(401).json({ error: "Incorrect email or password." });
      user.sessionKey = sessionKey;
      await user.save();
    }
    const token = jwt.sign({ sub: user.id }, sessionKey, {
      algorithm: "HS256",
      expiresIn: "7d",
    });
    res
      .cookie("subtrack", token, { ...cookie, maxAge: 604800000 })
      .json(profile(user));
  });
  app.use("/api", requireUser);
  app.get("/api/me", (req, res) => res.json(profile(req.user)));
  app.post("/api/logout", async (req, res) => {
    await User.updateOne(
      { _id: req.user.id, sessionKey: req.user.sessionKey },
      { $unset: { sessionKey: 1 } },
    );
    res.clearCookie("subtrack", cookie).json({ ok: true });
  });
  app.put("/api/budget", async (req, res) => {
    const budget = req.body?.budget;
    if (
      !Number.isFinite(budget) ||
      budget < 0 ||
      budget > 1e8 ||
      Number(budget.toFixed(2)) !== budget
    )
      return res.status(400).json({ error: "Invalid budget." });
    await User.updateOne({ _id: req.user.id }, { budget });
    res.json({ budget });
  });
}
