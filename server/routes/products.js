const express = require("express");
const { body, param, matchedData } = require("express-validator");

const products = require("../models/products");
const validate = require("./validate");

const router = express.Router();

const MAX_ID = 2147483647;
const NOT_FOUND = { message: "Product not found." };

const checkId = [
  param("id").isInt({ min: 1, max: MAX_ID }),
  validate
];

const checkProduct = [
  body("title").isString().trim().isLength({ min: 6, max: 255 }),
  body("description").isString().trim().isLength({ min: 6, max: 255 }),
  body("price").isFloat({ min: 0.01, max: 99999999 }),
  body("imageUrl")
    .optional({ values: "falsy" })
    .isString()
    .isLength({ max: 1024 })
    .isURL({ protocols: ["http", "https"], require_protocol: true }),
  validate
];

// Only the checked fields, with an empty image saved as "no image".
function productFrom(req) {
  const { title, description, price, imageUrl } = matchedData(req, { locations: ["body"] });
  return { title, description, price, imageUrl: imageUrl || null };
}

router.get("/", async (req, res) => {
  res.json(await products.findAll());
});

router.get("/:id", checkId, async (req, res) => {
  const product = await products.findById(req.params.id);
  if (!product) return res.status(404).json(NOT_FOUND);
  res.json(product);
});

router.post("/", checkProduct, async (req, res) => {
  res.json(await products.create(productFrom(req)));
});

router.put("/:id", checkId, checkProduct, async (req, res) => {
  const found = await products.update(req.params.id, productFrom(req));
  if (!found) return res.status(404).json(NOT_FOUND);
  res.json({ message: "Product has been updated." });
});

router.delete("/:id", checkId, async (req, res) => {
  const found = await products.remove(req.params.id);
  if (!found) return res.status(404).json(NOT_FOUND);
  res.json({ message: "Product has been deleted." });
});

module.exports = router;
