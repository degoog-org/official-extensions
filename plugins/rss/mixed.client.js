const _time = ({ pubDate }) => (pubDate ? new Date(pubDate).getTime() : 0);

export const mixed = (items) => {
  const bySource = new Map();
  for (const item of [...items].sort((a, b) => _time(b) - _time(a))) {
    bySource.set(item.source, [...(bySource.get(item.source) ?? []), item]);
  }
  const turns = [...bySource.values()].flatMap((own) =>
    own.map((item, turn) => ({ item, turn })),
  );
  return turns.sort((a, b) => a.turn - b.turn).map(({ item }) => item);
};
