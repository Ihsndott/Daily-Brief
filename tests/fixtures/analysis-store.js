export function analysisModelFixture(rows = new Map()) {
  const clone = value => structuredClone(value);
  return {
    init: async () => {},
    findOne: ({ articleId }) => ({ lean: async () => clone(rows.get(String(articleId)) ?? null) }),
    deleteOne: async ({ articleId }) => ({ deletedCount: Number(rows.delete(String(articleId))) }),
    updateOne: async (query, change, { upsert } = {}) => {
      const articleId = String(query.articleId);
      let row = rows.get(articleId);
      const key = Object.keys(query).find(field => field.endsWith(".revision"));
      const slot = key?.split(".")[0];
      const current = row?.[slot]?.revision;
      const expected = query[key];
      const matches = row && (expected?.$exists === false ? current === undefined : current === expected);
      if (!matches) {
        if (!upsert) return { matchedCount: 0, upsertedCount: 0 };
        if (row) throw Object.assign(new Error("duplicate fixture key"), { code: 11000 });
        row = { articleId, createdAt: new Date() };
        rows.set(articleId, row);
      }
      Object.assign(row, clone(change.$set ?? {}), { updatedAt: new Date() });
      for (const property of Object.keys(change.$unset ?? {})) delete row[property];
      return { matchedCount: Number(Boolean(matches)), upsertedCount: Number(!matches) };
    },
  };
}
