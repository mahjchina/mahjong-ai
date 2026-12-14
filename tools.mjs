import { z } from 'zod';
import catalog from './rules.json' with { type: 'json' };
import { calculate } from './engine.mjs';

const game = z.enum(['hongkong', 'mcr', 'sichuan', 'taiwan', 'riichi']);
const lang = z.enum(['en', 'zh-cn', 'zh-tw', 'ja', 'es', 'th', 'vi']).default('en');
const tile = z.string().regex(/^(?:[1-9][mps]|[1-7]z)$/);
const wind = z.int().min(1).max(4).describe('1 East, 2 South, 3 West, 4 North');
const ref = z.strictObject({
  game, lang,
  pattern: z.string().trim().min(1).max(90).optional().describe('Exact pattern ID or name in any supported language')
});
const meld = z.strictObject({
  kind: z.enum(['chow', 'pung', 'kong', 'concealed_kong', 'added_kong']),
  tile: tile.describe('Lowest tile for a chow')
});
const integer = (max = 100) => z.int().min(0).max(max);
const hand = z.strictObject({
  game, lang, seatWind: wind, roundWind: wind.optional().describe('Required for Hong Kong, MCR and Riichi. 1 East to 4 North'),
  source: z.union([z.literal(-1), z.int().min(1).max(3)]).describe('-1 self draw, 1 to 3 discarder relative to winner at 0'),
  tiles: z.array(tile).min(1).max(17).describe('Concealed tiles, winning tile last and included once. m characters, p dots, s bamboo, 1z to 7z East South West North Red Green White'),
  melds: z.array(meld).max(5).default([]),
  event: z.enum(['normal', 'last', 'rob', 'replacement', 'heavenly', 'earthly', 'flower', 'after_kong', 'exposed_kong']).default('normal'),
  flowers: z.array(z.int().min(1).max(8)).max(8).optional().describe('Unique flower IDs for Hong Kong, MCR or Taiwan'),
  publicDiscards: z.array(tile).max(136).optional().describe('MCR public tiles excluding this hand and winning tile'),
  missingSuit: z.int().min(1).max(3).optional().describe('Required for Sichuan. 1 characters, 2 dots, 3 bamboo'),
  activeOpponents: z.array(z.boolean()).length(3).optional(),
  lastTile: z.boolean().optional(), eventCap: z.boolean().optional(),
  discards: integer(200).optional().describe('Taiwan total discards so far, default 20'),
  dealerWins: integer().optional(), originalReady: z.boolean().optional(),
  riichi: integer(2).optional().describe('0 none, 1 riichi, 2 double riichi'),
  indicators: z.array(tile).min(1).max(5).optional().describe('Required for Riichi. Visible dora indicators, not the dora themselves'),
  hiddenIndicators: z.array(tile).max(5).optional(), ownDiscards: z.array(tile).max(136).optional(),
  ippatsu: z.boolean().optional(), temporaryFuriten: z.boolean().optional(),
  riichiFuriten: z.boolean().optional(), honba: integer().optional(), deposits: integer().optional()
});

const options = {
  hongkong: ['roundWind', 'flowers'],
  mcr: ['roundWind', 'flowers', 'publicDiscards'],
  sichuan: ['missingSuit', 'activeOpponents', 'lastTile', 'eventCap'],
  taiwan: ['flowers', 'discards', 'dealerWins', 'originalReady'],
  riichi: ['roundWind', 'riichi', 'indicators', 'hiddenIndicators', 'ownDiscards', 'ippatsu', 'temporaryFuriten', 'riichiFuriten', 'honba', 'deposits']
};
const events = {
  hongkong: ['replacement', 'heavenly', 'earthly'], mcr: ['flower'],
  sichuan: ['replacement', 'heavenly', 'earthly', 'after_kong', 'exposed_kong'],
  taiwan: ['heavenly', 'earthly'], riichi: ['replacement', 'heavenly', 'earthly']
};

function check(q, allowPartial) {
  const common = ['lang', 'game', 'tiles', 'melds', 'source', 'seatWind', 'event'];
  const wrong = Object.keys(q).find(k => !common.includes(k) && !options[q.game].includes(k));
  if (wrong) return wrong + ' does not apply to ' + q.game;
  if (options[q.game].includes('roundWind') && !q.roundWind) return 'Specify roundWind';
  if (q.game === 'sichuan' && !q.missingSuit) return 'Specify missingSuit';
  if (q.game === 'riichi' && !q.indicators) return 'Specify visible dora indicators';
  if (new Set(q.flowers).size !== (q.flowers?.length || 0)) return 'Duplicate flower ID';
  if (!['normal', 'last', 'rob', ...events[q.game]].includes(q.event)) return 'Unsupported event for this game';
  if (q.game === 'sichuan' && q.source > 0 && q.activeOpponents?.[q.source-1] === false) return 'The payer must still be active';
  if (['replacement', 'flower', 'heavenly'].includes(q.event) && q.source !== -1) return 'This event requires a draw';
  if (['rob', 'after_kong', 'exposed_kong'].includes(q.event) && q.source === -1) return 'Identify the payer';
  if (q.hiddenIndicators?.length && (!q.riichi || q.hiddenIndicators.length !== q.indicators.length)) return 'Check riichi and ura indicator count';
  if (q.ippatsu && !q.riichi) return 'Ippatsu requires riichi';
  const count = (q.game === 'taiwan' ? 17 : 14) - 3 * q.melds.length;
  if (q.tiles.length > count || (!allowPartial && q.tiles.length !== count)) return 'Expected ' + count + ' concealed tiles including the winning tile';
  const all = [...q.tiles, ...(q.indicators ?? []), ...(q.hiddenIndicators ?? []), ...(q.ownDiscards ?? []), ...(q.publicDiscards ?? [])];
  for (const { kind, tile: t } of q.melds) {
    if (kind === 'chow') {
      if (q.game === 'sichuan' || t[1] === 'z' || +t[0] > 7) return 'Invalid chow';
      all.push(t, (+t[0] + 1) + t[1], (+t[0] + 2) + t[1]);
    } else all.push(...Array(kind === 'pung' ? 3 : 4).fill(t));
  }
  const counts = new Map();
  for (const t of all) {
    if (q.game === 'sichuan' && t.endsWith('z')) return 'Sichuan uses suited tiles';
    counts.set(t, (counts.get(t) ?? 0) + 1);
    if (counts.get(t) > 4) return 'More than four copies of ' + t;
  }
}

function link(q) {
  const { lang, game, tiles, melds, indicators = [], hiddenIndicators = [], ownDiscards = [],
    publicDiscards = [], flowers = [], activeOpponents, ...fields } = q;
  if (options[game].includes('flowers')) {
    for (let i = 1; i <= 8; i++) fields['flower' + i] = flowers.includes(i);
  }
  if (game === 'sichuan') {
    (activeOpponents ?? [true, true, true]).forEach((on, i) => fields['active' + (i+1)] = on);
  }
  const hand = { tiles, melds, indicators, hiddenIndicators, ownDiscards, publicDiscards };
  const data = JSON.stringify({ v: 1, game, hand, fields });
  return 'https://mahjchina.com/' + lang + '/calculators/' + game + '/#hand=' + Buffer.from(data).toString('base64url');
}

function request(q) {
  const { lang, activeOpponents, ...rest } = q;
  return { roundWind: 1, discards: 20, active: [true, ...(activeOpponents ?? [true, true, true])], ...rest };
}

function reference(q, page, base) {
  if (!q.pattern) return { ...base, unit: page.unit, rules: page.rules, patternIDs: Object.keys(page.patterns) };
  const term = q.pattern.toLowerCase();
  const id = Object.keys(page.patterns).find(id => id === term ||
    Object.values(catalog).some(language => language[q.game].patterns[id].name.toLowerCase() === term));
  if (!id) return { ...base, error: 'unknown_pattern', patternIDs: Object.keys(page.patterns) };
  return { ...base, id, ...page.patterns[id], unit: page.unit, url: base.rulesUrl + '#pattern-' + id };
}

export const tools = {
  lookup_rules: { schema: ref, description: 'Read a mahjchina scoring profile, or look up one exact pattern, its conditions and its source.' },
  calculate_score: { schema: hand, description: 'Score one completed teaching hand under the selected mahjchina profile. Return patterns and seat deltas in winner, 1, 2, 3 order.' },
  explain_hand: { schema: hand, description: 'Score the hand and explain each pattern with localized conditions, rules and references.' },
  create_hand_link: { schema: hand, description: 'Build a review link with hand and settings encoded in the fragment. Accepts partial hands. Anyone with the URL can read it. Does not score or submit the hand.' }
};

export async function invoke(name, input) {
  if (!Object.hasOwn(tools, name)) throw Error('Unknown tool');
  const q = tools[name].schema.parse(input);
  const { game, lang } = q;
  const page = catalog[lang][game];
  const base = { profile: 'mahjchina', game, lang, rulesUrl: 'https://mahjchina.com/' + lang + '/games/' + game + '/' };
  if (name === 'lookup_rules') return reference(q, page, base);
  const reason = check(q, name === 'create_hand_link');
  if (reason) return { ...base, error: 'input', message: reason };
  if (name === 'create_hand_link') return { ...base, url: link(q) };

  const result = await calculate(request(q));
  if (result.error) return { ...base, error: result.error, message: page.errors[result.error] ?? page.errors.input };
  const explain = name === 'explain_hand';
  const output = { ...base, ...result, unit: page.unit, source: q.source };
  if (game === 'sichuan') output.roots = result.roots ?? 0;
  if (result.limit || result.yakuman) {
    delete output.total;
    output.unit = result.limit ? page.labels.limit : 'yakuman';
  }
  if (game !== 'mcr') delete output.qualifying;
  output.patterns = (result.patterns ?? []).map(p => {
    const row = page.patterns[p.id];
    const item = { ...p, name: row?.name ?? page.labels[p.id] ?? p.id };
    if (result.limit) item.value = page.labels.limit;
    if (explain && row) Object.assign(item, { condition: row.condition, url: base.rulesUrl + '#pattern-' + p.id });
    return item;
  });
  if (result.fuParts) output.fuParts = result.fuParts.map(p => ({ ...p, name: page.labels['riichi.' + p.id] ?? p.id }));
  if (explain) output.rules = page.rules;
  return output;
}
