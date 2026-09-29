export const API = 'https://pokeapi.co/api/v2';
const CONCURRENCY = 8;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Fetches a URL as JSON or a Buffer, retrying transient failures. Returns null on 404. */
export async function fetchRetry(url, kind) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return kind === 'json' ? await res.json() : Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (attempt >= 4) throw new Error(`${url}: ${err.message}`);
      await sleep(500 * attempt);
    }
  }
}

/** Runs fn over items with a fixed number in flight, logging progress. */
export async function mapPool(items, fn, label) {
  const out = new Array(items.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
        if (++done % 100 === 0 || done === items.length) console.log(`${label}: ${done}/${items.length}`);
      }
    }),
  );
  return out;
}

export const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
export const idFromUrl = (url) => Number(url.match(/\/(\d+)\/?$/)[1]);
export const english = (list, key) => list?.find((e) => e.language.name === 'en')?.[key] ?? null;
