// Assemble only the server, pinned production dependencies and public notices.
// Run this script from the repository root with Node.js and npm.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import meta from './package.json' with { type: 'json' };
import { tools } from './tools.mjs';

const repo = 'https://github.com/mahjchina/mahjong-ai';
const stage = mkdtempSync(join(tmpdir(), 'mahjong-ai-'));
const out = resolve('dist');
mkdirSync(out, {recursive: true});
const artifact = join(out, 'mahjong-ai.mcpb');
const json = value => JSON.stringify(value, null, 2) + '\n';
const config = {
  manifest_version: '0.3', name: meta.name, display_name: 'Mahjong AI', version: meta.version,
  description: meta.description,
  long_description: 'Check mahjchina teaching rules, explain payments and create a review link. The first calculation downloads and verifies 3.7 MB of calculator files from mahjchina.com. Hands are scored locally. Anyone with a review link can read the hand.',
  author: {name: 'mahjchina', url: 'https://mahjchina.com/'},
  repository: {type: 'git', url: repo}, homepage: meta.homepage,
  documentation: repo + '#readme', support: repo + '/issues',
  server: {type: 'node', entry_point: 'mcp.mjs', mcp_config: {command: 'node', args: ['${__dirname}/mcp.mjs']}},
  tools: Object.entries(tools).map(([name, {description}]) => ({name, description})),
  license: meta.license, compatibility: {runtimes: {node: meta.engines.node}}
};
try {
  for (const name of ['LICENSE', 'package.json', 'package-lock.json', 'mcp.mjs', 'tools.mjs', 'engine.mjs', 'rules.json']) {
    copyFileSync(name, join(stage, name));
  }
  writeFileSync(join(stage, 'manifest.json'), json(config));
  const run = (command, args, cwd) => execFileSync(command, args, {cwd, stdio: 'inherit'});
  run('npm', ['ci', '--ignore-scripts', '--no-bin-links', '--omit=dev', '--no-fund', '--no-audit'], stage);
  run('npx', ['--yes', '@anthropic-ai/mcpb@2.1.2', 'pack', stage, artifact], out);
  const fileSha256 = createHash('sha256').update(readFileSync(artifact)).digest('hex');
  writeFileSync(join(out, 'SHA256SUMS'), fileSha256 + '  mahjong-ai.mcpb\n');
  writeFileSync(join(out, 'server.json'), json({
    $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
    name: 'io.github.mahjchina/mahjong-ai', title: config.display_name,
    description: meta.description, version: meta.version, websiteUrl: meta.homepage,
    repository: {url: repo, source: 'github'},
    packages: [{
      registryType: 'mcpb',
      identifier: repo + '/releases/download/v' + meta.version + '/mahjong-ai.mcpb',
      fileSha256, transport: {type: 'stdio'}
    }]
  }));
} finally {
  rmSync(stage, {recursive: true, force: true});
}
