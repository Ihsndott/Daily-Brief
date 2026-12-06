export function rateLimitCollection(now = Date.now) {
  const rows = new Map();
  return {
    rows,
    async findOneAndUpdate({ _id }, [{ $set }]) {
      const time = now();
      let row = rows.get(_id);
      if (!row || row.expiresAt.getTime() <= time) {
        row = { _id, expiresAt: new Date(time + $set.expiresAt.$cond[1].$add[1]) };
        if ($set.count) row.count = 1;
        else row.owner = $set.owner.$cond[1];
        rows.set(_id, row);
      } else if ($set.count) row.count = Math.min($set.count.$cond[2].$min[0], row.count + 1);
      return structuredClone(row);
    },
    async deleteOne({ _id, owner }) {
      if (rows.get(_id)?.owner === owner) rows.delete(_id);
    },
    async updateOne({ _id, expiresAt }, { $inc }) {
      const row = rows.get(_id);
      if (row?.expiresAt.getTime() === expiresAt.getTime() && row.count > 0) row.count += $inc.count;
    },
  };
}
