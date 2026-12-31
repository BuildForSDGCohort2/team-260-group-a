// Runs the real app against a real Postgres. It empties the database, so it
// only ever uses TEST_DATABASE_URL.
const { test, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");

if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL is not set");
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.TOKEN_SECRET = "test-secret";

const app = require("../app");
const { pool, createTables } = require("../db");

let server;
let base;

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* plain text */ }
  return { status: res.status, data, text };
}

const muffins = {
  title: "24 Baked Muffins",
  description: "Fresh this morning",
  price: "49.99",
  imageUrl: "https://example.com/muffins.jpg"
};
const person = { name: "Test Person", email: "Test@Example.com", password: "correct-horse" };

before(async () => {
  await pool.query("DROP TABLE IF EXISTS users, products");
  await Promise.all([createTables(), createTables(), createTables()]);
  await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(() => pool.query("TRUNCATE users, products RESTART IDENTITY"));
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test("health check", async () => {
  assert.deepEqual((({ status, text }) => ({ status, text }))(await call("GET", "/health")), { status: 200, text: "ok" });
});

test("creating the tables again keeps the data", async () => {
  await call("POST", "/api/products", muffins);
  await createTables();
  assert.equal((await call("GET", "/api/products")).data.length, 1);
});

test("products: add, read, change, delete", async () => {
  const added = await call("POST", "/api/products", muffins);
  assert.equal(added.status, 200);
  assert.equal(added.data.price, 49.99);
  const path = `/api/products/${added.data.id}`;

  const changed = await call("PUT", path, { ...muffins, price: 19.5, imageUrl: "" });
  assert.equal(changed.status, 200);
  const read = (await call("GET", path)).data;
  assert.equal(read.price, 19.5);
  assert.equal(read.imageUrl, null);
  assert.equal(read.title, muffins.title);

  assert.equal((await call("DELETE", path)).status, 200);
  assert.equal((await call("GET", path)).status, 404);
  assert.deepEqual((await call("GET", "/api/products")).data, []);
});

test("products: missing ones are 404, impossible ids are 400", async () => {
  for (const [method, body] of [["GET"], ["PUT", muffins], ["DELETE"]]) {
    assert.equal((await call(method, "/api/products/999", body)).status, 404, method);
    for (const id of ["abc", "0", "99999999999"]) {
      assert.equal((await call(method, `/api/products/${id}`, body)).status, 400, `${method} ${id}`);
    }
  }
});

test("products: bad input is refused and changes nothing", async () => {
  const { id } = (await call("POST", "/api/products", muffins)).data;
  const bad = [
    { title: "short" }, { title: ["an array", "of titles"] }, { description: "" }, { price: "free" },
    { price: 0 }, { price: 0.001 }, { price: 1e12 }, { imageUrl: "javascript:alert(1)" }
  ];
  for (const change of bad) {
    const body = { ...muffins, ...change };
    assert.equal((await call("POST", "/api/products", body)).status, 400, JSON.stringify(change));
    assert.equal((await call("PUT", `/api/products/${id}`, body)).status, 400, JSON.stringify(change));
  }
  assert.equal((await call("POST", "/api/products")).status, 400);
  assert.equal((await call("POST", "/api/products", "{not json")).status, 400);
  const all = (await call("GET", "/api/products")).data;
  assert.equal(all.length, 1);
  assert.equal(all[0].title, muffins.title);
});

test("SQL in a field is stored as text", async () => {
  const title = "'); DROP TABLE products; --";
  await call("POST", "/api/products", { ...muffins, title });
  assert.equal((await call("GET", "/api/products")).data[0].title, title);
});

test("register, log in, and use the token", async () => {
  assert.equal((await call("POST", "/api/users/register", person)).status, 200);
  const { rows } = await pool.query("SELECT email, password, is_admin FROM users");
  assert.equal(rows[0].email, "test@example.com");
  assert.match(rows[0].password, /^\$2/);
  assert.equal(rows[0].is_admin, false);

  const login = await call("POST", "/api/users/login", { email: "test@example.com", password: person.password });
  assert.equal(login.status, 200);
  assert.equal((await call("GET", "/secret", undefined, { "auth-token": login.text })).status, 200);
  assert.equal((await call("GET", "/secret")).status, 401);
  assert.equal((await call("GET", "/secret", undefined, { "auth-token": "nonsense" })).status, 400);
});

test("nobody can register as an admin", async () => {
  await call("POST", "/api/users/register", { ...person, isAdmin: true, is_admin: true });
  assert.equal((await pool.query("SELECT is_admin FROM users")).rows[0].is_admin, false);
});

test("an email address registers once, even at the same moment", async () => {
  const results = await Promise.all([1, 2, 3].map(() => call("POST", "/api/users/register", person)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400, 400]);
});

test("wrong logins look the same, and a refused password isn't sent back", async () => {
  await call("POST", "/api/users/register", person);
  const wrong = await call("POST", "/api/users/login", { ...person, password: "wrong-password" });
  const unknown = await call("POST", "/api/users/login", { ...person, email: "nobody@example.com" });
  assert.equal(wrong.status, 400);
  assert.deepEqual(wrong, unknown);

  const long = "x".repeat(73);
  const refused = await call("POST", "/api/users/register", { ...person, email: "b@example.com", password: long });
  assert.equal(refused.status, 400);
  assert.ok(!refused.text.includes(long));
});
