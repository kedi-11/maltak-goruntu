export const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

// İşleri aynı anda en fazla `limit` tane olacak şekilde yürütür.
export async function pool(list, limit, run) {
  const queue = [...list.entries()];
  await Promise.all(Array.from({ length: limit }, async () => {
    for (let next; (next = queue.shift());) await run(next[1], next[0]);
  }));
}
