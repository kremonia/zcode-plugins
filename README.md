<div align="center">

# Usage Meters for ZCode

**Every quota in one panel. Never waste a subscription again.**

OpenCode Go · OpenRouter · Z.ai Coding Plan · ZCODE WEEKEND BUILD

[![License: MIT](https://img.shields.io/badge/license-MIT-2f9e44)](LICENSE)
[![ZCode plugin](https://img.shields.io/badge/ZCode-plugin-1a1c1f)](https://github.com/kremonia/zcode-plugins)

![Usage Meters panel](docs/panel.png)

</div>

## Why

Paid quotas fail in two directions: you burn the month in a week and sit blocked — or you
baby the limit and lose whatever is left at renewal. Usage Meters puts every provider in one
place and tells you whether your **current pace** will use the quota exactly by renewal.

- **All limits, one glance** — OpenCode Go (5-hour / weekly / monthly), OpenRouter balance
  and key limit, every Z.ai Coding Plan quota, and the weekend pool with **live remaining
  tokens**.
- **Pace that means something** — the marker shows where your remaining bar should be at an
  even monthly budget; the `×ratio` chip shows your rate against it. OpenCode Go's nested
  windows are modelled correctly: 5 hours = 20% of the month, week = 50%.
- **Burn-out forecast** — “runs out <date>” before you hit a wall, including the weekly 50%
  cap that silently burns the rest of the month if you save quota for the last week.
- **Weekend build on autopilot** — GLM-5.4 subagents switch to the free weekend pool when it
  activates and move back when it expires.
- **Localized** — English, Russian and Chinese, following the ZCode UI language.
- **Zero config, zero keys** — it reads ZCode's own provider configs and logs. Nothing leaves
  your machine except calls to the providers' own quota APIs.

## Three weeks, three stories

Demo data — the same panel in three common usage patterns. Click to zoom.

![Three usage scenarios](docs/scenarios.png)

- **On pace** — the month lands exactly at renewal; weekly and monthly chips sit at `×1.0`.
- **Burning the week** — the weekly 50% cap cuts in first; both windows forecast a run-out
  date before the month ends.
- **Saved for the last week** — 62% left, but the final week can only spend 50%, so about 12%
  will burn at renewal. The marker sits far to the right of the bar: you are under budget.

## Weekend build, automatically

When ZCODE WEEKEND BUILD activates, GLM-5.4 subagents move to the free pool; when it expires,
they move back. The `SessionStart` hook rewrites only the `model:` line in
`~/.zcode/agents/*.md`, is idempotent, and never touches agents on other models.

![Weekend switching](docs/weekend-switch.png)

Need it right now? Call the `weekend_agents` tool with `action: auto|on|off|status`, or run
`node mcp/weekend.mjs --auto` from the plugin folder.

## Install

1. ZCode → **Plugin Marketplace** → **Add → Add Plugin Marketplace**.
2. Paste `https://github.com/kremonia/zcode-plugins`.
3. **Personal → zcode-plugins → Usage Meters → Install**.
4. Open the **Usage meters** tab, or ask in a new task: *“show my limits”*.

That's it. No API keys, no setup screen. ZCode refreshes the marketplace catalog on start, so
a new version shows up as an **Update** button automatically.

## Tools

| Tool | What it returns |
| --- | --- |
| `go_usage` | OpenCode Go 5-hour / weekly / monthly limits, pace and burn-out forecast |
| `openrouter_credits` | Account balance and per-key limit |
| `zai_usage` | Every Z.ai quota the API returns |
| `start_plan_status` | Weekend pool status, model, expiry and remaining tokens |
| `weekend_agents` | Switch GLM-5.4 subagents onto / off the weekend pool |

Commands: `/usage`, `/go-usage`. The panel is a session surface with 60-second auto-refresh.

## Requirements

ZCode Desktop and at least one of: Z.ai Coding Plan, OpenCode Go, OpenRouter.
The weekend card and switcher appear when a ZCODE WEEKEND BUILD plan exists.

## Privacy

The plugin reads only ZCode's own files — `~/.zcode/v2/config.json`,
`~/.zcode/v2/provider_config.json`, `~/.zcode/v2/logs/*.log` (the weekend balance ZCode logs
itself) and `~/.zcode/agents/*.md` (for the model switcher). It never prints or stores keys.

## License

MIT — see [LICENSE](LICENSE).
