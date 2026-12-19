import mongoose from "mongoose";
import { app } from "./api.mjs";
await mongoose.connect(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/subtrack",
  { serverSelectionTimeoutMS: 5000 },
);
const port = Number(process.env.PORT || 4160);
app.listen(port, "127.0.0.1", () =>
  console.log("SubTrack running at http://127.0.0.1:" + port),
);
