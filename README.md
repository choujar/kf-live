# KF Live Scores

Live fantasy score overlay for [KeeperFantasy](https://keeperfantasy.com) using [FanFooty](https://www.fanfooty.com.au) live data.

Shows real-time fantasy scores next to player names on your KeeperFantasy matchup, lineup, and stats pages during live AFL games.

## Features

- Live score badges next to every player name on KF pages
- Hover badges for full stat breakdown (K, H, M, T, G, HO)
- Floating panel with team totals and match status
- Auto-refreshes every 30 seconds during live games
- KeeperFantasy scoring: AFL Fantasy + 9pt goals (configurable)

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) for your browser
2. **[Click here to install KF Live Scores](https://raw.githubusercontent.com/choujar/kf-live/main/kf-live.user.js)**
3. Click "Install" when Tampermonkey prompts you
4. Open any KeeperFantasy league page — scores appear automatically during live games

## How it works

During live AFL games, FanFooty publishes real-time player stats as plain text files. This script:

1. Checks FanFooty for active games every 30 seconds
2. Matches players on your KF page by name
3. Calculates KF-adjusted scores (AFL Fantasy points + 3 per goal for 9pt goal leagues)
4. Injects score badges and a summary panel

## Badge colours

- 🔵 **Blue** — game in progress (live score)
- 🟢 **Green** — game finished (final score)
- ⚫ **Grey** — game not started yet

## Scoring

Default: AFL Fantasy scoring with goals worth 9 points (instead of 6).

The extra +3 per goal is added automatically. If your league uses standard AFL Fantasy scoring (6pt goals), set `GOAL_BONUS = 0` at the top of the script.

## Notes

- Only works during live games — outside game time, the panel shows "No live games"
- Player matching is by name (first initial + last name) which works for 99% of cases
- FanFooty data is typically ~30 seconds behind the broadcast
- No authentication required — all data sources are public

## License

MIT
