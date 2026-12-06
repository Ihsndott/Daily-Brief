// In-memory adapter used only by the explicit isolated HTTP/browser server.
import Article from "../../models/Article.js";

const rows = [
  {
    _id: "555555555555555555555555",
    title: "Returned culture feature", slug: "returned-culture-feature",
    summary: "An article returned with feedback in the isolated fixture.",
    content: "<p>This feature needs a direct quote and a second source before it can move back to review.</p>",
    author: "222222222222222222222222", category: "Culture", status: "changes_requested",
    adminFeedback: "Add a quote from the curator.", createdAt: new Date(), updatedAt: new Date(),
  },
  {
    _id: "666666666666666666666666",
    title: "Another writer’s private draft", slug: "another-writers-private-draft",
    summary: "Private draft for ownership verification.",
    content: "<p>This private fixture belongs to another journalist and should not appear in the dashboard.</p>",
    author: "333333333333333333333333", category: "Culture", status: "draft",
    createdAt: new Date(), updatedAt: new Date(),
  },
];
function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === "$or") return value.some(option => matches(row, option));
    if (value?.$regex !== undefined) return new RegExp(value.$regex, value.$options).test(row[key]);
    if (value?.$in) return value.$in.includes(row[key]);
    if (value?.$ne === null) return row[key] != null;
    if (value?.$ne !== undefined) return row[key] !== value.$ne;
    if (value?.$gt !== undefined) return row[key] > value.$gt;
    if (value instanceof Date) return new Date(row[key]).getTime() === value.getTime();
    return String(row[key]) === String(value);
  });
}
function query(execute) {
  let skip = 0, limit = Infinity, sortOrder;
  return {
    select() { return this; }, sort(order) { sortOrder = order; return this; },
    skip(value) { skip = value; return this; }, limit(value) { limit = value; return this; },
    async lean() {
      const result = await execute();
      if (!Array.isArray(result)) return structuredClone(result);
      if (sortOrder) result.sort((left, right) => {
        for (const [field, direction] of Object.entries(sortOrder)) {
          const order = field === "_id" ? String(left[field]).localeCompare(String(right[field]))
            : new Date(left[field] ?? 0) - new Date(right[field] ?? 0);
          if (order) return order * direction;
        }
        return 0;
      });
      return structuredClone(result.slice(skip, skip + limit));
    },
  };
}
Article.init = async () => Article;
Article.create = async values => {
  const doc = new Article(values);
  await doc.validate();
  if (rows.some(row => row.slug === values.slug || row._id === String(doc._id))) {
    throw Object.assign(new Error("Duplicate"), { code: 11000 });
  }
  const row = { ...doc.toObject(), _id: String(doc._id), author: String(doc.author), createdAt: new Date(), updatedAt: new Date() };
  rows.push(row); return row;
};
Article.find = filter => query(() => rows.filter(row => matches(row, filter)));
Article.findOne = filter => query(() => rows.find(row => matches(row, filter)) || null);
Article.countDocuments = async filter => rows.filter(row => matches(row, filter)).length;
Article.findOneAndUpdate = (filter, update, options) => query(() => {
  // Exercise Mongoose's strict update casting before applying the in-memory write.
  new Article.Query({}, {}, Article, Article.collection)._castUpdate(structuredClone(update));
  const row = rows.find(row => matches(row, filter));
  if (!row) return null;
  if (update.$set.slug && rows.some(other => other._id !== row._id && other.slug === update.$set.slug)) throw Object.assign(new Error("Duplicate"), { code: 11000 });
  Object.assign(row, update.$set, options?.timestamps === false ? {} : { updatedAt: new Date() }); return row;
});
Article.findOneAndDelete = filter => query(() => {
  const index = rows.findIndex(row => matches(row, filter));
  return index < 0 ? null : rows.splice(index, 1)[0];
});
