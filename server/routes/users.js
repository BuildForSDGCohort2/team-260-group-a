const express = require("express");
const { body, matchedData } = require("express-validator");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const users = require("../models/users");
const validate = require("./validate");

const router = express.Router();

const WRONG_LOGIN = { message: "Username or Password incorrect" };

const checkEmail = body("email").isString().trim().toLowerCase().isEmail();
// bcrypt ignores everything after 72 bytes, so longer passwords are refused.
const checkPassword = body("password")
  .isString()
  .isLength({ min: 6 })
  .custom((value) => Buffer.byteLength(String(value)) <= 72);

router.post(
  "/register",
  body("name").isString().trim().isLength({ min: 2, max: 255 }),
  checkEmail,
  checkPassword,
  validate,
  async (req, res) => {
    const { name, email, password } = matchedData(req);
    const user = await users.create({ name, email, password: await bcrypt.hash(password, 10) });
    if (!user) return res.status(400).json({ message: "Email already in use." });
    res.json({ userId: user.id });
  }
);

router.post("/login", checkEmail, checkPassword, validate, async (req, res) => {
  const { email, password } = matchedData(req);
  const user = await users.findByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(400).json(WRONG_LOGIN);
  }

  const token = jwt.sign({ id: user.id }, process.env.TOKEN_SECRET, { expiresIn: "7d" });
  res.header("auth-token", token).send(token);
});

module.exports = router;
