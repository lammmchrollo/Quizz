// backend/server.js
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import open from "open";

import authRoutes from "./routes/auth.routes.js";
import quizRoutes from "./routes/quiz.routes.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const app = express();

// Middleware
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// API routes (đặt TRƯỚC static)
app.use("/api/auth", authRoutes);
app.use("/api/quizzes", quizRoutes);

// Serve frontend
const frontendPath = path.join(__dirname, "..", "frontend");
app.use(express.static(frontendPath));

// Catch-all => SPA
app.get("*", (req, res) => {
  res.sendFile(path.join(frontendPath, "index.html"));
});

const { MONGO_URI, PORT = 3000 } = process.env;

// Start
let opened = false;

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("✅ MongoDB connected");
    app.listen(PORT, async () => {
      const url = `http://localhost:${PORT}`;
      console.log(`🚀 Server running at ${url}`);
      if (!opened) {
        opened = true;
        try {
          await open(url);
        } catch (e) {
          console.log("Cannot auto-open browser:", e.message);
        }
      }
    });
  })
  .catch(err => {
    console.error("❌ Mongo connect error:", err.message);
    process.exit(1);
  });
