import express from "express";
import { installAuth } from "./auth.mjs";
import mongoose from "mongoose";
import { categories, cycles, valid } from "./billing.mjs";
const Plan = mongoose.model(
  "Subscription",
  new mongoose.Schema(
    {
      name: String,
      owner: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        index: true,
      },
      category: { type: String, enum: categories, required: true },
      amount: Number,
      cycle: { type: String, enum: cycles, required: true },
      date: String,
      active: Boolean,
    },
    { versionKey: false },
  ),
);
export const app = express();
app.use(express.json({ limit: "8kb" }));
installAuth(app);
const path = "/api/subscriptions";
app.get(path, async (req, res) =>
  res.json(await Plan.find({ owner: req.user.id }).lean()),
);
app.param("id", (req, res, next, id) =>
  mongoose.isObjectIdOrHexString(id)
    ? next()
    : res.status(400).json({ error: "Invalid ID" }),
);
function check(req, res, next) {
  if (!valid(req.body))
    return res
      .status(400)
      .json({ error: "Check the subscription details, price and date." });
  const { name, amount, category, cycle, date, active } = req.body;
  res.locals.plan = {
    owner: req.user.id,
    name: name.trim(),
    amount,
    category,
    cycle,
    date,
    active,
  };
  next();
}
app.post(path, check, async (req, res) =>
  res.status(201).json(await Plan.create(res.locals.plan)),
);
function respond(res, item) {
  return item
    ? res.json(item)
    : res
        .status(404)
        .json({ error: "Subscription no longer exists. Refresh the page." });
}
app.put(path + "/:id", check, async (req, res) =>
  respond(
    res,
    await Plan.findOneAndUpdate(
      { _id: req.params.id, owner: req.user.id },
      res.locals.plan,
      { new: true, runValidators: true },
    ),
  ),
);
app.delete(path + "/:id", async (req, res) =>
  respond(
    res,
    await Plan.findOneAndDelete({ _id: req.params.id, owner: req.user.id }),
  ),
);
app.use(express.static("dist"));
app.use((err, req, res, next) =>
  res.status(err.status || 500).json({
    error: err.status ? "Invalid request" : "Database unavailable. Try again.",
  }),
);
