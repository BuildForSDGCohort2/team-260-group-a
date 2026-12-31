const { pool } = require("../db");

// Postgres returns NUMERIC as text; prices here are small enough for a number.
const COLUMNS = `id, title, description, price::float8 AS price, image_url AS "imageUrl",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

async function findAll() {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM products ORDER BY id`);
  return rows;
}

async function findById(id) {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM products WHERE id = $1`, [id]);
  return rows[0];
}

async function create({ title, description, price, imageUrl }) {
  const { rows } = await pool.query(
    `INSERT INTO products (title, description, price, image_url)
     VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
    [title, description, price, imageUrl]
  );
  return rows[0];
}

async function update(id, { title, description, price, imageUrl }) {
  const { rowCount } = await pool.query(
    `UPDATE products
     SET title = $2, description = $3, price = $4, image_url = $5, updated_at = now()
     WHERE id = $1`,
    [id, title, description, price, imageUrl]
  );
  return rowCount > 0;
}

async function remove(id) {
  const { rowCount } = await pool.query("DELETE FROM products WHERE id = $1", [id]);
  return rowCount > 0;
}

module.exports = { findAll, findById, create, update, remove };
