# Football predictions engine

Produces `data/predictions.json`, the feed read by the mobile app. GitHub runs it every 2 hours, free, with no API keys.

- **Data:** results, shots, corners and cards from [datasets/football-datasets](https://github.com/datasets/football-datasets) (PDDL); fixtures from [openfootball](https://github.com/openfootball/football.json) (CC0). Kick-off times and the newest results come from ESPN's public, unofficial scoreboard when it is available.
- **Model:** time-weighted attack and defence ratings for goals, shots on target, corners and cards, turned into probabilities for about 90 betting options per match. No random picks.
- **Main pick:** the option that is both likely and clearly more likely than the league average.
- **Test:** see `data/model.json`. Settings learned on 2023/24 and 2024/25, scored on matches from 2025/26 onwards that were not used for learning.
- **Record:** `data/history.json` saves featured picks before kick-off and marks them won or lost afterwards.

`npm run predict` updates the feed, `npm run backtest` repeats the test, `npm test` runs the checks.
To move to a paid API later, change `src/data.js` only.

Probabilities are estimates, not guarantees. A high hit rate does not mean profit, because likely bets pay low odds. 18+.
