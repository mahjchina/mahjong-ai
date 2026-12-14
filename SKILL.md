---
name: mahjong-ai
description: Score and explain a completed Hong Kong, MCR, Sichuan, Taiwanese or Riichi mahjong hand, compare self-draw with discard payments, check a scoring pattern, or build a hand review link using mahjchina profiles. For four-player tile mahjong, not solitaire, American cards or live play.
license: MIT
---

# Mahjong scoring with mahjchina

Answer in the user's language. Confirm the variant if unclear. Label the result as a mahjchina teaching profile. If house rules differ, separate those differences from the computed result. For a rule question, ask only for context that can change the answer.

## Select the tool

- Use `lookup_rules` with `game`, optional `lang` and optional exact `pattern` ID or localized name. Omit the pattern to list the profile and its IDs.
- Use `calculate_score` for a payout or `explain_hand` for a breakdown. For a comparison, call the tool twice with only the intended change. Name any additional differences.
- Use `create_hand_link` when the user wants a review link. The fragment includes the tiles and settings. Anyone who sees the link can reconstruct them. Partial hands are valid for review only.
- If MCP is unavailable, the same tools run as `node cli.mjs TOOL` in this skill directory with one JSON object on standard input, after the dependencies in the README are installed. If computation is unavailable, explain known rules and identify what could not be verified. Never present a guessed payout as a computed one.

## Map a hand

Use `hongkong`, `mcr`, `sichuan`, `taiwan` or `riichi` as `game`. Use `en`, `zh-cn`, `zh-tw`, `ja`, `es`, `th` or `vi` as `lang`. Examples for every profile are in [examples.json](examples.json).

1. Ask for the winning tile, any exposed sets or concealed kongs, win method, winner's seat and other relevant facts if missing. State assumptions for hypothetical hands. Winds 1, 2, 3, 4 mean East, South, West, North. Set `seatWind` and, for Hong Kong, MCR and Riichi, `roundWind`. The winner is seat 0. Use `source: -1` for self-draw or 1, 2, 3 for the discarder.
2. Expand shorthand into individual strings. For example, 123萬 becomes `["1m","2m","3m"]`. Use m for characters, p for dots, s for bamboo. **These honor codes are profile specific.** 1z–4z are the winds, **5z red 中, 6z green 發, 7z white 白**. Translate other notation by tile identity.
3. Include the winning tile once at the end of `tiles`. Keep declared sets out of that array. Use `melds` of the form `{"kind":"chow","tile":"2m"}` for 234 characters. Other kinds are `pung`, `kong`, `added_kong` and `concealed_kong`. A declared set uses three slots even for a kong. Expect 14 slots, or 17 for Taiwan. Check physical counts across all visible inputs.
4. For Sichuan require `missingSuit` (1 m, 2 p, 3 s). For Riichi supply visible `indicators`, not dora tiles. Check declaration, discards and furiten before accepting ron. For Hong Kong, MCR and Taiwan use the actual flower IDs in `flowers`. Never invent unknown flowers or indicators. See [README.md](README.md) for advanced settings and unsupported events.

## Explain the result

Read `deltas` in winner, opponent 1, opponent 2, opponent 3 order. Separate the scoring unit, qualifying minimum, base and payments. Use the returned conditions for applied patterns. A limit flag is a capped hand. Riichi deposits can make deltas sum to more than zero. On an error, identify missing facts or the failed condition before retrying.

For the Hong Kong example below, the two called pungs matter. Keeping these sets concealed would change the hand.

```json
{"game":"hongkong","tiles":["2m","2m","2m","3p","3p","3p","5m","5m"],"melds":[{"kind":"pung","tile":"1m"},{"kind":"pung","tile":"4s"}],"source":-1,"seatWind":1,"roundWind":1,"flowers":[]}
```

Under this profile, all triplets, no flowers and self-draw give 5 fan. All opponents pay 32. Switch to `source: 1` for 4 fan. The base stays 16, but the discarder pays 32 and the others pay 16 each. Compare 96 with 64 and explain why the payment rule matters.
