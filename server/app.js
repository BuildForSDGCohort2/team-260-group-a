const express = require("express");

const { pool } = require("./db");
const auth = require("./routes/verifyToken");

const app = express();

app.use(express.json());

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.send("ok");
  } catch (error) {
    console.error("Health check failed:", error.message);
    res.status(503).send("database unavailable");
  }
});

app.get("/secret", auth, (req, res) => {
  res.send({ message: "You should not be able to see this." });
});

app.use("/api/users", require("./routes/users"));
app.use("/api/products", require("./routes/products"));

// Express calls this when a request fails; it needs all four arguments.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ message: status >= 500 ? "Something went wrong." : "Invalid request." });
});

module.exports = app;
