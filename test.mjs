import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { invoke } from './tools.mjs';
import examples from './examples.json' with { type: 'json' };
import rules from './rules.json' with { type: 'json' };

const hk = examples.hongkong.hand;
for (const [game, sample] of Object.entries(examples)) {
  test(game + ' payments, explanations and partial hands', async () => {
    for (const source of [-1, 1]) {
      const q = { ...sample.hand, source };
      const score = await invoke('calculate_score', q);
      assert.deepEqual(score.deltas, source === -1 ? sample.selfDraw : sample.discard);
      for (const lang of Object.keys(rules)) {
        const result = await invoke('explain_hand', { ...q, lang });
        assert.deepEqual(result.deltas, score.deltas);
        assert.ok(result.patterns.length && result.patterns.every(p => p.name && p.condition));
        const { url } = await invoke('create_hand_link', { ...q, lang });
        assert.ok(url.startsWith('https://mahjchina.com/' + lang + '/calculators/' + game + '/#hand='));
        const state = JSON.parse(Buffer.from(url.split('#hand=')[1], 'base64url'));
        assert.deepEqual(state.hand.tiles, q.tiles);
        assert.equal(state.fields.source, source);
        assert.equal(state.game, game);
      }
    }
    const short = { ...sample.hand, tiles: sample.hand.tiles.slice(0, -1) };
    assert.equal((await invoke('calculate_score', short)).error, 'input');
    assert.ok((await invoke('create_hand_link', short)).url);
  });
}
test('declines missing context, invalid tile counts and wrong-game options', async () => {
  for (const q of [
    { ...hk, roundWind: undefined }, { ...hk, flowers: [1,1] },
    { ...hk, tiles: Array(8).fill('2m') }, { ...hk, honba: 1 },
    { ...examples.riichi.hand, indicators: undefined },
    { ...examples.sichuan.hand, missingSuit: undefined }
  ]) assert.equal((await invoke('calculate_score', q)).error, 'input');
  for (const invalid of [{ source: 0 }, { game: 'other' }, { lang: 'de' }, { tiles: ['8z'] }, { url: 'https://example.org' }]) {
    await assert.rejects(invoke('create_hand_link', { ...hk, ...invalid }));
  }
});
test('look up a pattern across languages without inventing a result', async () => {
  const ref = await invoke('lookup_rules', { game: 'hongkong', pattern: 'All triplets', lang: 'zh-cn' });
  assert.equal(ref.id, 'all_triplets');
  assert.match(ref.name, /碰碰/);
  assert.equal((await invoke('lookup_rules', { game: 'riichi', pattern: 'toString' })).error, 'unknown_pattern');
});
test('MCP SDK negotiates stdio, calls all four tools and handles a bad hand', async () => {
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const env = {};
  for (const k of ['MAHJONG_OFFLINE', 'XDG_CACHE_HOME']) if (process.env[k]) env[k] = process.env[k];
  const transport = new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL('./mcp.mjs', import.meta.url))], env
  });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name).sort(), ['calculate_score','create_hand_link','explain_hand','lookup_rules']);
    for (const t of tools) {
      assert.equal(t.annotations.readOnlyHint, true);
      const res = await client.callTool({ name: t.name, arguments: t.name === 'lookup_rules' ? {game:'hongkong'} : hk });
      assert.ok(!res.isError, res.content[0].text);
      assert.deepEqual(JSON.parse(res.content[0].text), res.structuredContent);
      if (res.structuredContent.deltas) assert.deepEqual(res.structuredContent.deltas, examples.hongkong.selfDraw);
    }
    for (const args of [{...hk, tiles:['8z']}, {...hk, tiles:['1s']}, {...hk, extra:'reject'}]) {
      assert.equal((await client.callTool({name:'calculate_score',arguments:args})).isError,true);
    }
  } finally { await client.close(); }
});
