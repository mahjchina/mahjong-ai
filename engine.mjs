// Load exactly the two content-addressed assets used by the public calculator.
// Never send a hand, a URL supplied by the caller or an account token.
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';

const assets = [
  ['go-runtime.0c949f4996f9.js', 16992, '0c949f4996f9a89698e4b5c586de32249c3b69b7baadb64d220073cc04acba14'],
  ['rule-engine.09ff4bb0956a.wasm', 3672969, '09ff4bb0956a13937b206eaa965b10f512f62a64b4ce4ccd4057591d6fcca674']
];
const cache = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'mahjong-ai');
const origin = 'https://mahjchina.com';
// The stable path also works when a dated release is retired but hashes are unchanged.
const paths = ['/releases/20261214-search-01/site-assets/', '/site-assets/'];

async function load([file, length, sha]) {
  const matches = data => data.length === length && createHash('sha256').update(data).digest('hex') === sha;
  const dest = join(cache, file);
  const cached = await readFile(dest).catch(() => null);
  if (cached && matches(cached)) return cached;
  if (process.env.MAHJONG_OFFLINE === '1') throw Error('Verified assets missing from offline cache.');
  for (const path of paths) {
    try {
      const res = await fetch(origin + path + file, { redirect: 'error', signal: AbortSignal.timeout(20000) });
      if (!res.ok || !res.body) { await res.body?.cancel(); continue; }
      const chunks = [];
      let size = 0;
      for await (const chunk of res.body) {
        size += chunk.length;
        if (size > length) throw Error('Oversized resource');
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      if (!matches(data)) continue;
      await mkdir(cache, { recursive: true, mode: 0o700 });
      const temp = dest + '.' + crypto.randomUUID();
      try {
        await writeFile(temp, data, { mode: 0o600, flag: 'wx' });
        await rename(temp, dest);
      } finally {
        await rm(temp, { force: true });
      }
      return data;
    } catch { /* Try only the other pinned URL. */ }
  }
  throw Error('Could not retrieve and verify the calculator. Check network, cache or package updates.');
}

async function start() {
  const [runtime, wasm] = await Promise.all(assets.map(load));
  new Script(runtime.toString('utf8'), { filename: assets[0][0] }).runInThisContext();
  const go = new globalThis.Go();
  const { instance } = await WebAssembly.instantiate(wasm, go.importObject);
  void go.run(instance);
  if (typeof globalThis.mahjchinaCalculate !== 'function') throw Error('Calculator failed to start');
  return request => JSON.parse(globalThis.mahjchinaCalculate(JSON.stringify(request)));
}

let ready;
export async function calculate(request) {
  ready ??= start().catch(error => { ready = undefined; throw error; });
  return (await ready)(request);
}
