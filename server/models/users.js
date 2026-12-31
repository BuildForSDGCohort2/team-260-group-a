const { pool } = require("../db");

// Returns undefined when the email address is already in use.
async function create({ name, email, password }) {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [name, email, password]
  );
  return rows[0];
}

async function findByEmail(email) {
  const { rows } = await pool.query("SELECT id, password FROM users WHERE email = $1", [email]);
  return rows[0];
}

module.exports = { create, findByEmail };
