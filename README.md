# Mahjong AI · mahjchina

**Why does the same hand collect 96 on a self-draw and 64 on a discard?** Try the two calls below. The hand stays in the same scoring band. Who pays double changes.

An [Agent Skill](SKILL.md), a local MCP server and a command line calculator for [mahjchina](https://mahjchina.com/en/) teaching rules. Each profile has worked examples and a calculator you can use to check the result. No account or API key is needed.

| Profile | Input ID | Unit | Review a hand |
| --- | --- | --- | --- |
| [Hong Kong](https://mahjchina.com/en/games/hongkong/) | `hongkong` | fan | [Calculator](https://mahjchina.com/en/calculators/hongkong/) |
| [Chinese Official](https://mahjchina.com/en/games/mcr/) | `mcr` | points | [Calculator](https://mahjchina.com/en/calculators/mcr/) |
| [Sichuan](https://mahjchina.com/en/games/sichuan/) | `sichuan` | base and roots | [Calculator](https://mahjchina.com/en/calculators/sichuan/) |
| [Taiwanese](https://mahjchina.com/en/games/taiwan/) | `taiwan` | tai | [Calculator](https://mahjchina.com/en/calculators/taiwan/) |
| [Riichi](https://mahjchina.com/en/games/riichi/) | `riichi` | han and fu | [Calculator](https://mahjchina.com/en/calculators/riichi/) |

## Try it in a terminal

Use Node.js 22.20 or newer and npm. The first score downloads about 3.7 MB of verified calculator assets. Rule lookups and link generation work offline immediately after installation.

```sh
git clone https://github.com/Qizhou-Guo/mahjong-ai.git
cd mahjong-ai
npm ci --ignore-scripts
node cli.mjs explain_hand hongkong
node cli.mjs calculate_score '{"game":"hongkong","tiles":["2m","2m","2m","3p","3p","3p","5m","5m"],"melds":[{"kind":"pung","tile":"1m"},{"kind":"pung","tile":"4s"}],"source":1,"seatWind":1,"roundWind":1,"flowers":[]}'
```

| Winning tile | Fan | Base | Winner | Player 1 | Player 2 | Player 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Self-draw | 5 | 16 | +96 | −32 | −32 | −32 |
| Discard by player 1 | 4 | 16 | +64 | −32 | −16 | −16 |

Both examples use two exposed pungs. [Try the same comparison in your browser](https://mahjchina.com/en/calculators/hongkong/#practice-cases).

## Use with an agent

Install the skill into a project with the Skills CLI. The repository root is the skill directory.

```sh
npx skills add Qizhou-Guo/mahjong-ai --skill mahjong-ai
```

The skill teaches an agent to identify the right profile, check the winning tile and explain payments. For calculations, connect the MCP server below or run the CLI from a copy with dependencies installed. Installing a skill alone does not register an MCP server.

For a local stdio client, complete the terminal setup and replace the example path with the absolute path to your clone.

```json
{
  "mcpServers": {
    "mahjong-ai": {
      "command": "node",
      "args": ["/absolute/path/to/mahjong-ai/mcp.mjs"]
    }
  }
}
```

Try asking “Use mahjong-ai to explain why a flower cannot take a seven-point MCR hand over the minimum.” Or paste one of the [five sample hands](examples.json) and ask who pays on a discard.

## Tools

| Name | Input | Result |
| --- | --- | --- |
| `lookup_rules` | `game`, optional `lang` and `pattern` | Profile summary and pattern IDs, or the named pattern with value, conditions and source |
| `calculate_score` | Completed hand | Applied patterns and four seat deltas in winner, player 1, player 2, player 3 order |
| `explain_hand` | Completed hand | Score with localized pattern conditions and rule links |
| `create_hand_link` | Complete or partial hand | A calculator URL that restores the tiles and scoring settings |

```sh
node cli.mjs lookup_rules '{"game":"hongkong","lang":"zh-cn","pattern":"all_triplets"}'
node cli.mjs create_hand_link taiwan
node cli.mjs calculate_score riichi
```

Each tool takes a JSON object. The CLI also accepts JSON on stdin or a sample game ID for hand tools. Use `en`, `zh-cn`, `zh-tw`, `ja`, `es`, `th` or `vi` for rule text and names. Input keys and validation diagnostics use English.

### Hand input

See the [notation guide](SKILL.md#map-a-hand). Set `game`, `tiles`, `source`, `seatWind`, and the required game fields below. Put the winning tile last in the concealed tiles. Specify called sets and concealed kongs in `melds`. Source −1 means self-draw and 1–3 identify the discarder. For a Sichuan exposed-kong draw, specify the sole payer.

| Game | Additional required fields | Optional facts |
| --- | --- | --- |
| Hong Kong | `roundWind` | `flowers` |
| MCR | `roundWind` | `flowers`, `publicDiscards` excluding this hand and the winning tile |
| Sichuan | `missingSuit` | `activeOpponents` as three booleans, `lastTile`, `eventCap` |
| Taiwan | None | `flowers`, `discards`, `dealerWins`, `originalReady` |
| Riichi | `roundWind`, `indicators` | `riichi` (0/1/2), `ippatsu`, `hiddenIndicators`, `ownDiscards`, `temporaryFuriten`, `riichiFuriten`, `honba`, `deposits` |

The default `event` is `normal`. All profiles support `last` and `rob`. Additional choices depend on the game. Hong Kong, Riichi and Sichuan accept `replacement`. MCR accepts `flower`. The other four accept `heavenly` and `earthly`. Sichuan also accepts `after_kong` and `exposed_kong`. Defaults are empty lists, zero counts, false flags, three active opponents and 20 discards for Taiwan.

**Scope.** These are mahjchina game profiles. Local tables may differ. Version 0.1 covers one winner. It omits standalone flower wins, Riichi liability overrides, earlier kong transfers, draw penalties, game progression and currency conversion. It cannot read a live table or perform game actions.

## Privacy and verification

Scores use the public website's compiled calculator on your device. Only the Go runtime and WebAssembly asset are fetched from fixed mahjchina.com paths. Both must match pinned sizes and SHA-256 hashes before use. If a release is retired and the same assets are unavailable, update the package or use the website. There is no fallback estimate.

The tools make no network request containing hand data. Your AI client can still see the conversation and tool results. Review links encode the hand in a URL fragment. Anyone with a copy can read it. The server listens on standard input and writes MCP responses to standard output.

Run `npm test` for example payouts, rule lookup, invalid inputs and an MCP client round trip. After one successful calculation, set `MAHJONG_OFFLINE=1` to disallow further asset downloads. Assets live under `$XDG_CACHE_HOME/mahjong-ai` or `~/.cache/mahjong-ai`.

The [rule catalog](rules.json) covers 204 scoring entries in seven languages from the public mahjchina pages, snapshot 2026-12-14. The [MIT license](LICENSE) covers the files in this repository. Separately fetched calculator assets retain their own terms. The private scoring engine source is not distributed here.
