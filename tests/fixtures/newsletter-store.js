import { randomBytes } from "node:crypto";

function matches(row, filter = {}) {
  return Object.entries(filter).every(([key, query]) => {
    if (key === "$or") return query.some(item => matches(row, item));
    const value = row[key];
    if (query?.$exists !== undefined) return (value !== undefined) === query.$exists;
    if (query?.$in) return (Array.isArray(value) ? value : [value]).some(item => query.$in.includes(item));
    if (query?.$type) return query.$type === "date" ? value instanceof Date : typeof value === query.$type;
    if (query?.$ne !== undefined) return value !== query.$ne;
    if (query?.$gt !== undefined) return value > query.$gt;
    if (query?.$lte !== undefined) return value <= query.$lte;
    if (query?.$regex !== undefined) return new RegExp(query.$regex, query.$options).test(value);
    if (query instanceof Date) return value instanceof Date && value.getTime() === query.getTime();
    return value === query;
  });
}

function query(execute) {
  let order, offset = 0, count = Infinity, fields;
  function project(row) {
    if (!row || !fields) return structuredClone(row);
    return structuredClone(Object.fromEntries([["_id", row._id], ...fields.split(" ").filter(key => key !== "_id").map(key => [key, row[key]])]));
  }
  return {
    select(value) { fields = value; return this; }, sort(value) { order = value; return this; },
    skip(value) { offset = value; return this; }, limit(value) { count = value; return this; },
    async lean() {
      const result = execute();
      if (!Array.isArray(result)) return project(result);
      if (order) result.sort((a, b) => {
        for (const [key, direction] of Object.entries(order)) {
          const left = a[key], right = b[key];
          const difference = left instanceof Date ? left - right : String(left).localeCompare(String(right));
          if (difference) return difference * direction;
        }
        return 0;
      });
      return result.slice(offset, offset + count).map(project);
    },
  };
}

export function newsletterStore(defaults = {}, uniqueEmail = false) {
  const rows = [];
  function create(values) {
    if (uniqueEmail && rows.some(row => row.email === values.email)) throw Object.assign(new Error("Duplicate fixture email"), { code: 11000 });
    const row = { ...structuredClone(defaults), _id: randomBytes(12).toString("hex"), createdAt: new Date(), updatedAt: new Date(), ...structuredClone(values) };
    rows.push(row);
    return row;
  }
  function update(filter, values, options) {
    let row = rows.find(item => matches(item, filter));
    if (!row && !options?.upsert) return null;
    if (!row) row = create(values.$set);
    else Object.assign(row, structuredClone(values.$set));
    for (const key of Object.keys(values.$unset || {})) delete row[key];
    row.updatedAt = new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1));
    return row;
  }
  return { rows, model: {
    async init() {},
    async create(values) { return structuredClone(create(values)); },
    find(filter) { return query(() => rows.filter(row => matches(row, filter))); },
    findOne(filter) { return query(() => rows.find(row => matches(row, filter)) || null); },
    findById(id) { return this.findOne({ _id: id }); },
    async exists(filter) { return rows.some(row => matches(row, filter)); },
    async countDocuments(filter) { return rows.filter(row => matches(row, filter)).length; },
    findOneAndUpdate(filter, values, options) { return query(() => update(filter, values, options)); },
    async updateOne(filter, values, options) { return { modifiedCount: Number(Boolean(update(filter, values, options))) }; },
  } };
}

export function createNewsletterStores() {
  return {
    subscribers: newsletterStore({ status: "pending" }, true),
    campaigns: newsletterStore({ status: "draft", deliveries: [], recipientCount: 0, successCount: 0, failureCount: 0 }),
  };
}
