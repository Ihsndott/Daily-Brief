import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Article from "../models/Article.js";

test("a pre-editorial cached Article model is replaced on reload without changing its collection", async () => {
  const oldSchema = Article.schema.clone();
  oldSchema.remove(["reviewedBy", "reviewedAt"]);
  mongoose.deleteModel("Article");
  const stale = mongoose.model("Article", oldSchema, Article.collection.name);
  const fields = {
    status: "changes_requested",
    reviewedBy: new mongoose.Types.ObjectId(),
    reviewedAt: new Date(),
    adminFeedback: "Please add attribution to the primary source.",
  };
  const castReview = Model => new Model.Query({}, {}, Model, Model.collection)._castUpdate({ $set: { ...fields } });
  try {
    assert.throws(() => castReview(stale), { name: "StrictModeError", path: "reviewedAt" });
    const { default: reloaded } = await import("../models/Article.js?review-schema-reload");
    assert.notEqual(reloaded, stale);
    assert.equal(reloaded.collection.name, stale.collection.name);
    assert.equal(mongoose.models.Article, reloaded);
    assert.deepEqual(castReview(reloaded).$set, fields);
    const { default: reused } = await import("../models/Article.js?current-schema-reload");
    assert.equal(reused, reloaded);
  } finally {
    mongoose.deleteModel("Article");
  }
});
