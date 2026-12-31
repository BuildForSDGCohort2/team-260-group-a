for (const name of ["DATABASE_URL", "TOKEN_SECRET"]) {
  if (!process.env[name]) {
    console.error(`${name} is not set. See README.md.`);
    process.exit(1);
  }
}

const app = require("./app");
const { pool, createTables } = require("./db");

const PORT = process.env.PORT || 3000;

async function start() {
  await createTables();
  const server = app.listen(PORT, (error) => {
    if (error) throw error;
    console.log(`Server running on port ${PORT}`);
  });

  // Finish the requests in progress before a new version takes over.
  for (const signal of ["SIGTERM", "SIGINT"]) {
    process.once(signal, () => server.close(() => pool.end()));
  }
}

start().catch((error) => {
  console.error("Could not start:", error.message || error);
  process.exit(1);
});
