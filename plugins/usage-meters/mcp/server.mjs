#!/usr/bin/env node
// Usage meters for ZCode — OpenCode Go (5h/weekly/monthly), OpenRouter balance,
// Z.ai coding plan quotas (5h tokens, weekly tokens, tool calls), and the
// ZCode weekend build (start plan) status.
// MCP stdio server (Node stdlib only).
// Tools: go_usage, openrouter_credits, zai_usage, start_plan_status.
// Serves the MCP App panel at ui://usage-meters/panel.html.
// CLI: node server.mjs --cli [go|openrouter|zai|start]
// Docs: https://opencode.ai/v2/docs/console/go/ — GET /inference/go/v1/usage
//        https://openrouter.ai/docs — GET /api/v1/credits, /api/v1/key
//        Z.ai: GET https://api.z.ai/api/monitor/usage/quota/limit
//        ZCode plan: GET https://zcode.z.ai/api/v1/zcode-plan/billing/current
// OpenCode/Z.ai: percentages are USED; remaining = 100 - used. Times shown in local TZ.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { weekendSwitch } from './weekend.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ZCode-usage-meters/0.8.3';
const VERSION = '0.8.3';
const GO_URL = 'https://opencode.ai/inference/go/v1/usage';
const OR_CREDITS_URL = 'https://openrouter.ai/api/v1/credits';
const OR_KEY_URL = 'https://openrouter.ai/api/v1/key';
const ZAI_URL = 'https://api.z.ai/api/monitor/usage/quota/limit';
const SP_URL = 'https://zcode.z.ai/api/v1/zcode-plan/billing/current';
const RESOURCE_URI = 'ui://usage-meters/panel.html';
const PANEL_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'ui', 'panel.html');

function readJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function providerRules() {
  const cfg = readJson(path.join(os.homedir(), '.zcode', 'v2', 'provider_config.json'));
  const rules = cfg?.config?.providerConfigRules?.providerRules;
  return Array.isArray(rules) ? rules : [];
}

// OpenCode Go key: env → ZCode provider config (opencode-go-chat). ZCode files only.
function resolveGoKey() {
  const env = process.env.OPENCODE_API_KEY;
  if (env && env.trim()) return { key: env.trim(), source: 'env OPENCODE_API_KEY' };

  for (const rule of providerRules()) {
    const id = String(rule?.providerId ?? rule?.templateId ?? '');
    const name = String(rule?.providerName ?? '');
    const key = rule?.config?.access?.apiKey;
    if (/opencode/i.test(id + ' ' + name) && typeof key === 'string' && key.trim()) {
      return { key: key.trim(), source: `ZCode provider ${name || id}` };
    }
  }
  return null;
}

// OpenRouter key: env → ZCode provider config (by name / baseUrl). ZCode files only.
function resolveOpenRouterKey() {
  const env = process.env.OPENROUTER_API_KEY;
  if (env && env.trim()) return { key: env.trim(), source: 'env OPENROUTER_API_KEY' };

  for (const rule of providerRules()) {
    const name = String(rule?.providerName ?? '');
    const baseUrl = String(rule?.config?.api?.baseUrl ?? '');
    const key = rule?.config?.access?.apiKey;
    if ((/openrouter/i.test(name) || /openrouter\.ai/i.test(baseUrl)) && typeof key === 'string' && key.trim()) {
      return { key: key.trim(), source: `ZCode provider ${name || 'OpenRouter'}` };
    }
  }
  return null;
}

// Z.ai coding plan key: env → ZCode's own provider (plaintext in v2/config.json).
// No dependency on OpenCode or any other app.
function zcodeProviderKey(id) {
  const cfg = readJson(path.join(os.homedir(), '.zcode', 'v2', 'config.json'));
  const key = cfg?.provider?.[id]?.options?.apiKey;
  return typeof key === 'string' && key.trim() ? key.trim() : null;
}

function resolveZaiKey() {
  const env = process.env.ZAI_API_KEY;
  if (env && env.trim()) return { key: env.trim(), source: 'env ZAI_API_KEY' };

  for (const id of ['builtin:zai-coding-plan', 'builtin:zai']) {
    const key = zcodeProviderKey(id);
    if (key) return { key, source: `ZCode provider ${id}` };
  }
  return null;
}

// ZCode weekend build ("start plan"): the desktop app stores a plain plan JWT
// in config.json; it authorizes GET /api/v1/zcode-plan/billing/current.
function resolveStartPlanKey() {
  const cfg = readJson(path.join(os.homedir(), '.zcode', 'v2', 'config.json'));
  for (const id of ['builtin:zai-start-plan', 'builtin:bigmodel-start-plan']) {
    const provider = cfg?.provider?.[id];
    const key = provider?.options?.apiKey;
    if (typeof key === 'string' && key.trim()) return { key: key.trim(), source: `ZCode provider ${id}` };
  }
  return null;
}

async function getJson(url, key) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${key}`, 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  const raw = await res.text();
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {}
  return { ok: res.ok, status: res.status, data, raw };
}

async function orError(r) {
  let msg = r.data?.error?.message ?? r.raw;
  if (r.status === 401) msg += '\n\nКлюч OpenRouter отклонён. Проверьте OPENROUTER_API_KEY или провайдера OpenRouter в ZCode.';
  return msg;
}

// ---- local time helpers (all user-facing times are local) ----
const timeF = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const dateF = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit' });
const dateYearF = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
const weekdayF = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });

function fmtClock(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso ?? '?') : timeF.format(d);
}
function fmtLocal(iso, { year = false, weekday = false } = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso ?? '?');
  const date = year ? dateYearF.format(d) : dateF.format(d);
  const wd = weekday ? weekdayF.format(d) + ' ' : '';
  return `${wd}${date} ${timeF.format(d)}`;
}

// ---- pace: are we spending at the rate that exactly exhausts the limit by reset? ----
const HOUR_MS = 3.6e6;
const DAY_MS = 8.64e7;

function minusMonths(ms, n = 1) {
  const d = new Date(ms);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.getTime();
}

// Window length implied by the quota itself: 5h rolling, weekly, or a calendar month.
function windowMsFor(kind, resetIso) {
  const end = Date.parse(resetIso ?? '');
  if (!Number.isFinite(end)) return null;
  if (kind === 'rolling') return 5 * HOUR_MS;
  if (kind === 'weekly') return 7 * DAY_MS;
  return end - minusMonths(end, 1);
}

// status: early (too little of the window passed) | under | on | over | short (runs out before reset)
// budget = { share, monthStartMs, monthMs }: the window's own quota is `share` of the
// monthly quota (5h = 0.2, week = 0.5, month = 1), so the fair pace is the share of the
// monthly budget consumed by the elapsed part of this window: elapsed/monthMs/share.
function computePace(usedPct, resetIso, windowMs, budget = null) {
  const end = Date.parse(resetIso ?? '');
  if (!Number.isFinite(end) || !(windowMs > 0)) return null;
  const now = Date.now();
  const start = end - windowMs;
  const elapsedMs = Math.max(0, Math.min(windowMs, now - start));
  const elapsedPct = Math.round((elapsedMs / windowMs) * 1000) / 10;
  const used = Math.max(0, Math.min(100, Number(usedPct) || 0));
  let budgetUsedPct = null;
  if (budget && budget.share > 0 && budget.monthMs > 0) {
    // Only the part of the window that lies inside the current monthly period counts.
    const from = Math.max(start, Number(budget.monthStartMs) || 0);
    const inMonthMs = Math.max(0, Math.min(windowMs, now - from));
    budgetUsedPct = Math.round((inMonthMs / budget.monthMs) * (100 / budget.share) * 10) / 10;
  }
  const markerRemainingPct =
    Math.round(Math.max(0, Math.min(100, budgetUsedPct === null ? 100 - elapsedPct : 100 - budgetUsedPct)) * 10) / 10;
  const base = {
    elapsedPct,
    usedPct: Math.round(used * 10) / 10,
    budgetUsedPct,
    markerRemainingPct,
  };
  if (elapsedPct < 5 || (budgetUsedPct !== null && budgetUsedPct < 0.5)) {
    return { ...base, ratio: null, forecastPct: null, exhaustsAt: null, willRunOut: false, weeklyCapped: false, status: 'early' };
  }
  const ratio = budgetUsedPct !== null ? used / budgetUsedPct : used / elapsedPct;
  const forecastPct = Math.round((used / elapsedMs) * windowMs);
  const willRunOut = used > 0 && forecastPct > 100;
  // Time to the cap at the current rate: the remaining share over the rate observed
  // so far (used/elapsed), i.e. start + elapsed * 100/used — NOT the full window.
  const exhaustsAt = willRunOut ? new Date(start + (elapsedMs * 100) / used).toISOString() : null;
  const status = willRunOut ? 'short' : ratio > 1.25 ? 'over' : ratio < 0.75 ? 'under' : 'on';
  return {
    ...base,
    ratio: Math.round(ratio * 100) / 100,
    forecastPct,
    exhaustsAt,
    willRunOut,
    weeklyCapped: false,
    status,
  };
}

// OpenCode Go: the weekly allowance is half of the monthly one, so at most 50% of the
// monthly quota can be spent in any 7-day window. Re-project the monthly exhaustion
// under that throttle: current weekly capacity now, then 50% per week after each reset.
function simulateMonthly(usedPct, windowMs, resetIso, weeklyUsedPct, weeklyResetIso) {
  const end = Date.parse(resetIso ?? '');
  if (!Number.isFinite(end) || !(windowMs > 0) || !(usedPct > 0)) return null;
  const now = Date.now();
  const elapsedDays = Math.max(0, now - (end - windowMs)) / DAY_MS;
  const left0 = 100 - usedPct;
  if (elapsedDays < 0.25 || left0 <= 0.05) return null;
  const rate = usedPct / elapsedDays; // % of the monthly quota per day
  const resetIn = (end - now) / DAY_MS;
  const naiveDays = left0 / rate;
  if (!Number.isFinite(naiveDays) || naiveDays >= resetIn) {
    return { exhaustAtMs: null, forecastPct: Math.round(usedPct + rate * resetIn), capped: false };
  }
  const naiveAt = now + naiveDays * DAY_MS;
  const wReset = Date.parse(weeklyResetIso ?? '');
  if (!Number.isFinite(wReset) || !Number.isFinite(Number(weeklyUsedPct))) {
    return { exhaustAtMs: naiveAt, forecastPct: 100, capped: false };
  }
  let left = left0;
  let t = 0;
  let cap = Math.max(0, (100 - Number(weeklyUsedPct)) / 2);
  let next = Math.max(0, (wReset - now) / DAY_MS);
  for (let i = 0; i < 400 && left > 1e-6 && t < resetIn; i++) {
    const burn = Math.min(cap, left, rate * (next - t));
    left -= burn;
    t += burn / rate;
    if (left <= 1e-6 || t >= resetIn) break;
    t = next; // idle until the weekly bucket refills
    cap = 50;
    next = t + 7;
  }
  const capped = t > naiveDays + 0.05;
  if (left <= 1e-6 && t < resetIn) return { exhaustAtMs: now + t * DAY_MS, forecastPct: 100, capped };
  return { exhaustAtMs: null, forecastPct: Math.min(100, Math.round(usedPct + (left0 - left))), capped: true };
}

function paceLine(label, p, monthShare = 1) {
  if (!p || p.status === 'early' || p.hide || p.usedPct >= 100) return null;
  const ratio = p.ratio === 0 ? '×0' : `×${p.ratio < 0.1 ? p.ratio.toFixed(2) : p.ratio.toFixed(1)}`;
  const asMonth = monthShare !== 1 && Number.isFinite(p.forecastPct) ? ` = ${Math.round(p.forecastPct * monthShare)}% месяца` : '';
  if (p.willRunOut) return `  ${label.padEnd(10)} ${ratio} · ⚠ кончится ${fmtLocal(p.exhaustsAt)} (раньше сброса)`;
  return `  ${label.padEnd(10)} ${ratio} · хватит до сброса (к сбросу ~${p.forecastPct}%${asMonth})`;
}

function goBlock(usage) {
  const rows = [
    ['5 hours', usage?.rolling, 'rolling'],
    ['Weekly', usage?.weekly, 'weekly'],
    ['Monthly', usage?.monthly, 'monthly'],
  ];
  const lines = [];
  const details = [];
  const paceLines = [];
  const struct = {};
  let weekly = null;

  // OpenCode Go quota shares: the 5-hour bucket is 20% of the monthly quota, the
  // weekly one 50%, the monthly one 100%. Pace is measured against the monthly
  // budget, not against each bucket's own reset.
  const monthEnd = Date.parse(usage?.monthly?.resetsAt ?? '');
  const monthMs = windowMsFor('monthly', usage?.monthly?.resetsAt);
  const monthStartMs = Number.isFinite(monthEnd) && monthMs ? monthEnd - monthMs : null;
  const shares = { rolling: 0.2, weekly: 0.5, monthly: 1 };

  for (const [label, m, key] of rows) {
    if (!m) {
      lines.push(`  ${label.padEnd(8)} —нет данных`);
      continue;
    }
    const used = Number(m.percent ?? 0);
    const left = Math.max(0, 100 - used);
    const reset =
      key === 'rolling' ? fmtClock(m.resetsAt) : fmtLocal(m.resetsAt, { year: key === 'monthly', weekday: key === 'weekly' });
    const warn = String(m.status ?? 'ok') === 'ok' ? '' : ` ⚠ ${m.status}`;
    const budget = monthMs && monthStartMs !== null ? { share: shares[key], monthStartMs, monthMs } : null;
    const pace = computePace(used, m.resetsAt, windowMsFor(key, m.resetsAt), budget);
    // The 5-hour bucket is a burst cap (20% of the month in 5h), not a budget to spend:
    // its monthly-budget ratio would be amber during any real session, so it only warns
    // when the cap itself is at risk. Weekly/monthly show the budget pace.
    if (pace) pace.hide = key === 'rolling';
    lines.push(`  ${label.padEnd(8)} ${String(left).padStart(3)}% · сброс ${reset}${warn}`);
    details.push(`- ${label}: использовано ${used}%, осталось ${left}%, статус ${m.status ?? 'ok'}, сброс ${reset}`);
    // A weekly allowance is exactly half of the monthly one: its percent is in weekly
    // units, so 25% used = 12.5% of the monthly quota.
    const monthlyShare = key === 'weekly' ? Math.round((used / 2) * 10) / 10 : undefined;
    const pl = paceLine(label, pace, key === 'weekly' ? 0.5 : 1);
    if (pl) paceLines.push(pl);
    if (pace && pace.status !== 'early') {
      const budgetTxt = Number.isFinite(pace.budgetUsedPct) ? `, бюджет ${pace.budgetUsedPct}%` : '';
      const tail = pace.usedPct >= 100 ? 'лимит исчерпан' : pace.willRunOut ? 'упрётся в потолок до сброса' : `прогноз к сбросу ${pace.forecastPct}%`;
      details.push(`  · темп ${pace.ratio}×${budgetTxt} · ${tail}`);
    }
    if (key === 'weekly') {
      weekly = { used, resetsAt: m.resetsAt };
      if (pace && pace.status !== 'early') {
        details.push(`  · недельный лимит = половина месячного; израсходовано ${monthlyShare}% месячного пула`);
      }
    }
    struct[key] = { status: m.status ?? 'ok', used, remaining: left, resetsAt: m.resetsAt, pace, ...(key === 'weekly' ? { monthlyShare } : {}) };
  }

  // The monthly projection must respect the weekly cap: no more than 50% of the
  // monthly quota per 7-day window. Re-project exhaustion when the naive rate exceeds it.
  const monthly = struct.monthly;
  if (weekly && monthly?.pace?.willRunOut) {
    const sim = simulateMonthly(monthly.used, windowMsFor('monthly', monthly.resetsAt), monthly.resetsAt, weekly.used, weekly.resetsAt);
    if (sim) {
      const resetAt = Date.parse(monthly.resetsAt ?? '');
      const exhausts = sim.exhaustAtMs && sim.exhaustAtMs < resetAt ? new Date(sim.exhaustAtMs).toISOString() : null;
      monthly.pace = {
        ...monthly.pace,
        exhaustsAt: exhausts,
        willRunOut: Boolean(exhausts),
        forecastPct: sim.forecastPct,
        weeklyCapped: sim.capped,
        status: exhausts ? 'short' : monthly.pace.ratio > 1.25 ? 'over' : monthly.pace.ratio < 0.75 ? 'under' : 'on',
      };
      if (sim.capped) {
        const ml = details.findIndex((d) => d.startsWith('- Monthly:'));
        if (ml >= 0) details.splice(ml + 1, 0, '  · месячный прогноз ограничен недельным лимитом (≤50% месяца за 7 дней)');
        const pi = paceLines.findIndex((l) => l.trimStart().startsWith('Monthly'));
        if (pi >= 0) paceLines[pi] = paceLine('Monthly', monthly.pace);
      }
    }
  }
  return { lines, details, paceLines, meters: struct };
}

function usd(n) {
  return '$' + Number(n ?? 0).toFixed(2);
}

async function fetchGoUsage() {
  const resolved = resolveGoKey();
  if (!resolved) {
    return {
      ok: false,
      struct: { kind: 'go', error: 'Не найден API-ключ OpenCode Go.' },
      text:
        'Не найден API-ключ OpenCode Go. Задайте OPENCODE_API_KEY или добавьте провайдер opencode-go-chat в ZCode (Settings → Models).',
    };
  }
  let r;
  try {
    r = await getJson(GO_URL, resolved.key);
  } catch (e) {
    return { ok: false, struct: { kind: 'go', error: String(e?.message ?? e) }, text: `Сеть недоступна: ${GO_URL}: ${e?.message ?? e}` };
  }
  if (!r.ok) {
    let msg = r.data?.error?.message ?? r.raw;
    if (r.data?.error?.code === 'api_key_expired') {
      msg +=
        '\n\nСоздайте новый ключ в OpenCode Console → Account → API Keys и замените его в провайдере opencode-go-chat (ZCode) или в auth.json. Источник ключа: ' + resolved.source + '.';
    }
    return { ok: false, struct: { kind: 'go', error: msg }, text: `OpenCode API ${r.status}: ${msg}` };
  }
  const { lines, details, paceLines, meters } = goBlock(r.data?.usage ?? {});
  return {
    ok: true,
    data: r.data,
    struct: { kind: 'go', meters, source: resolved.source },
    text: [
      'Usage remaining (OpenCode Go)',
      ...lines,
      ...(paceLines.length ? ['', 'Темп (от месячного бюджета)', ...paceLines] : []),
      '',
      `Ключ: ${resolved.source}`,
      'Детали:',
      ...details,
      '',
      'RAW: ' + JSON.stringify(r.data),
    ].join('\n'),
  };
}

async function fetchOpenRouter() {
  const resolved = resolveOpenRouterKey();
  if (!resolved) {
    return {
      ok: false,
      struct: { kind: 'openrouter', error: 'Не найден ключ OpenRouter.' },
      text:
        'Не найден ключ OpenRouter. Задайте OPENROUTER_API_KEY или добавьте провайдера OpenRouter в ZCode (Settings → Models).',
    };
  }
  let credits, keyInfo;
  try {
    [credits, keyInfo] = await Promise.all([getJson(OR_CREDITS_URL, resolved.key), getJson(OR_KEY_URL, resolved.key)]);
  } catch (e) {
    return {
      ok: false,
      struct: { kind: 'openrouter', error: String(e?.message ?? e) },
      text: `Сеть недоступна: ${OR_CREDITS_URL}: ${e?.message ?? e}`,
    };
  }
  if (!credits.ok) {
    const msg = await orError(credits);
    return { ok: false, struct: { kind: 'openrouter', error: msg }, text: `OpenRouter API ${credits.status}: ${msg}` };
  }

  const total = Number(credits.data?.data?.total_credits ?? 0);
  const used = Number(credits.data?.data?.total_usage ?? 0);
  const left = Math.max(0, total - used);
  const lines = [
    'Balance (OpenRouter)',
    `  Баланс:     ${usd(left)}`,
    `  Использовано: ${usd(used)} из ${usd(total)}`,
  ];
  const kd = keyInfo?.ok ? keyInfo.data?.data : null;
  let keyLimit = null;
  let keyRemaining = null;
  if (kd) {
    keyLimit = kd.limit === null || kd.limit === undefined ? null : Number(kd.limit);
    keyRemaining = keyLimit === null ? null : Math.max(0, Number(kd.limit_remaining ?? keyLimit - Number(kd.usage ?? 0)));
    if (keyLimit === null) {
      lines.push('  Ключ:       без лимита');
    } else {
      lines.push(`  Ключ:       ${usd(keyRemaining)} из ${usd(keyLimit)} (лимит на ключ)`);
    }
    if (kd.is_free_tier) lines.push('  ⚠ free tier');
  }
  const details = [];
  const low = left < 2 || (keyRemaining !== null && keyRemaining < 1);
  if (low) lines.push('  ⚠ низкий остаток');
  const text = [
    ...lines,
    '',
    `Ключ: ${resolved.source}`,
    ...(details.length ? ['Детали:', ...details] : []),
    '',
    'RAW: ' + JSON.stringify({ credits: credits.data, key: keyInfo?.data }),
  ].join('\n');
  return {
    ok: true,
    data: { credits: credits.data, key: keyInfo?.data },
    struct: {
      kind: 'openrouter',
      balance: left,
      total,
      used,
      keyLimit,
      keyRemaining,
      freeTier: Boolean(kd?.is_free_tier),
      source: resolved.source,
    },
    text,
  };
}

// ---- Z.ai coding plan ----
function bucketLabel(resetMs) {
  const hours = (resetMs - Date.now()) / 3.6e6;
  if (!Number.isFinite(hours)) return null;
  if (hours <= 6) return '5 hours';
  if (hours <= 8 * 24) return 'Weekly';
  return 'Monthly';
}

// Window length from unit/number when the API omits nextResetTime
// (a fresh 5-hour window has no reset until its first use): unit 3 = hours, unit 6 = weeks.
function unitLabel(lim) {
  const unit = Number(lim.unit);
  const number = Number(lim.number);
  if (!Number.isFinite(unit) || !Number.isFinite(number) || number <= 0) return null;
  if (unit === 3) return number === 5 ? '5 hours' : `${number} hour${number === 1 ? '' : 's'}`;
  if (unit === 6) return number === 1 ? 'Weekly' : `${number} weeks`;
  return null;
}

function quotaLabel(lim, resetMs) {
  if (lim.type === 'TIME_LIMIT') return 'Tool calls';
  return bucketLabel(resetMs) ?? unitLabel(lim) ?? 'Limit';
}

// Window length from the quota itself: unit 3 = hours, 5 = months, 6 = weeks.
function zaiWindowMs(lim) {
  const unit = Number(lim.unit);
  const n = Number(lim.number) > 0 ? Number(lim.number) : 1;
  if (unit === 3) return n * HOUR_MS;
  if (unit === 6) return n * 7 * DAY_MS;
  if (unit === 5) {
    const end = Number(lim.nextResetTime);
    return Number.isFinite(end) ? end - minusMonths(end, n) : null;
  }
  return null;
}

async function fetchZaiUsage() {
  const resolved = resolveZaiKey();
  if (!resolved) {
    return {
      ok: false,
      struct: { kind: 'zai', error: 'Не найден API-ключ Z.ai.' },
      text:
        'Не найден API-ключ Z.ai. Задайте ZAI_API_KEY или подключите Z.ai Coding Plan в ZCode (Settings → Models): ключ берётся из ~/.zcode/v2/config.json (builtin:zai-coding-plan).',
    };
  }
  let r;
  try {
    r = await getJson(ZAI_URL, resolved.key);
  } catch (e) {
    return { ok: false, struct: { kind: 'zai', error: String(e?.message ?? e) }, text: `Сеть недоступна: ${ZAI_URL}: ${e?.message ?? e}` };
  }
  if (!r.ok) {
    const msg = r.data?.msg ?? r.data?.error?.message ?? r.raw;
    return { ok: false, struct: { kind: 'zai', error: msg }, text: `Z.ai API ${r.status}: ${msg}` };
  }
  const data = r.data?.data ?? {};
  const limits = Array.isArray(data.limits) ? data.limits : [];
  if (!limits.length) {
    return { ok: false, struct: { kind: 'zai', error: 'Z.ai не вернул ни одного лимита.' }, text: 'Z.ai не вернул ни одного лимита.' };
  }

  const lines = [`Usage remaining (Z.ai · ${data.level ?? 'plan'})`];
  const details = [];
  const paceLines = [];
  const meters = [];
  const seen = new Set();
  const sortKey = (l) =>
    l.type === 'TIME_LIMIT'
      ? Number.MAX_SAFE_INTEGER
      : Number.isFinite(Number(l.nextResetTime))
        ? Number(l.nextResetTime)
        : -1; // a token window without a reset just rolled over — show it first
  limits
    .slice()
    .sort((a, b) => sortKey(a) - sortKey(b))
    .forEach((lim, i) => {
    const isTime = lim.type === 'TIME_LIMIT';
    const resetMs = Number(lim.nextResetTime);
    const resetsAt = Number.isFinite(resetMs) ? new Date(resetMs).toISOString() : null;
    let label = quotaLabel(lim, resetMs);
    if (seen.has(label)) label = `${label} · ${lim.type === 'TIME_LIMIT' ? 'tools' : 'tokens'}`;
    seen.add(label);

    let used;
    let total;
    let remaining;
    let pct;
    if (isTime) {
      used = Number(lim.currentValue ?? 0);
      total = Number(lim.usage ?? 0);
      remaining = Number.isFinite(Number(lim.remaining)) ? Number(lim.remaining) : Math.max(0, total - used);
      pct = Number(lim.percentage ?? (total > 0 ? (used / total) * 100 : 0));
    } else {
      used = Number(lim.percentage ?? 0);
      remaining = Math.max(0, 100 - used);
      pct = used;
    }
    const reset = resetsAt
      ? label === '5 hours'
        ? fmtClock(resetsAt)
        : fmtLocal(resetsAt, {
            year: new Date(resetsAt).getFullYear() !== new Date().getFullYear(),
            weekday: label === 'Weekly',
          })
      : '—';
    const suffix = isTime ? ` (${used} из ${total})` : '';
    lines.push(`  ${label.padEnd(10)} ${String(Math.round(remaining)).padStart(3)}% · сброс ${reset}${suffix}`);
    details.push(`- ${label}: использовано ${Math.round(pct)}%${isTime ? ` (${used} из ${total})` : ''}, осталось ${Math.round(remaining)}%, сброс ${reset}`);
    if (isTime && Array.isArray(lim.usageDetails) && lim.usageDetails.length) {
      details.push(`  · ${lim.usageDetails.map((d) => `${d.modelCode}: ${d.usage}`).join(', ')}`);
    }
    const pace = computePace(pct, resetsAt, zaiWindowMs(lim));
    const pl = paceLine(label, pace);
    if (pl) paceLines.push(pl);
    if (pace && pace.status !== 'early') {
      const tail = pace.usedPct >= 100 ? 'лимит исчерпан' : pace.willRunOut ? 'упрётся в потолок до сброса' : `прогноз к сбросу ${pace.forecastPct}%`;
      details.push(`  · темп ${pace.ratio}× · ${tail}`);
    }
    meters.push({ id: `${lim.type}-${i}`, label, type: lim.type, used, total, remaining, resetsAt, pace });
  });

  const text = [
    ...lines,
    ...(paceLines.length ? ['', 'Темп (прогноз при текущем расходе)', ...paceLines] : []),
    '',
    `Ключ: ${resolved.source}`,
    'Детали:',
    ...details,
    '',
    'RAW: ' + JSON.stringify(r.data),
  ].join('\n');
  return {
    ok: true,
    data: r.data,
    struct: { kind: 'zai', level: data.level ?? null, meters, source: resolved.source },
    text,
  };
}

// ---- ZCode weekend build ----
// ZCode itself calls /billing/balance with its internal OAuth JWT and logs the response.
// Reading that line from ZCode's own log is the only plugin-visible source of used/remaining.
function extractJson(line, start) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < line.length; i++) {
    const ch = line[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(line.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function readPlanBalance(planId, entitlementId) {
  const dir = path.join(os.homedir(), '.zcode', 'v2', 'logs');
  const days = [0, 1, 2].map((d) => {
    const dt = new Date(Date.now() - d * DAY_MS);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  });
  for (const day of days) {
    let text;
    try {
      text = fs.readFileSync(path.join(dir, `${day}.log`), 'utf8');
    } catch {
      continue;
    }
    const lines = text.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (!line.includes('billing/balance') || !line.includes('remaining_units')) continue;
      const start = line.indexOf('{', line.indexOf('billing/balance'));
      if (start < 0) continue;
      const payload = extractJson(line, start);
      const balances = Array.isArray(payload?.balances) ? payload.balances : [];
      if (!balances.length) continue;
      const b =
        (entitlementId && balances.find((x) => x.entitlement_id === entitlementId)) ??
        (planId && balances.find((x) => x.plan_id === planId)) ??
        balances[0];
      const ts = line.match(/\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/);
      const observedAt = ts ? new Date(ts[1].replace(' ', 'T')).toISOString() : null;
      return { ...b, observedAt };
    }
  }
  return null;
}

async function fetchStartPlan() {
  const resolved = resolveStartPlanKey();
  if (!resolved) {
    return {
      ok: false,
      struct: { kind: 'startplan', error: 'Start Plan не настроен в ZCode.' },
      text: 'Провайдер Start Plan не найден в ~/.zcode/v2/config.json (builtin:zai-start-plan без apiKey).',
    };
  }
  let r;
  try {
    r = await getJson(SP_URL, resolved.key);
  } catch (e) {
    return { ok: false, struct: { kind: 'startplan', error: String(e?.message ?? e) }, text: `Сеть недоступна: ${SP_URL}: ${e?.message ?? e}` };
  }
  if (!r.ok) {
    const msg = r.data?.msg ?? r.data?.error?.message ?? r.raw;
    return { ok: false, struct: { kind: 'startplan', error: msg }, text: `ZCode plan API ${r.status}: ${msg}` };
  }
  const plans = Array.isArray(r.data?.data?.plans) ? r.data.data.plans : [];
  const plan = plans.find((p) => String(p?.status ?? '').toLowerCase() === 'active') ?? plans[0] ?? null;
  if (!plan) {
    return {
      ok: true,
      struct: {
        kind: 'startplan',
        name: 'ZCODE WEEKEND BUILD',
        status: 'none',
        startsAt: null,
        endsAt: null,
        model: '—',
        grantUnits: 0,
        totalUnits: 0,
        usedUnits: null,
        remainingUnits: null,
        pctLeft: null,
        observedAt: null,
        source: resolved.source,
      },
      text: 'Weekend build (ZCODE WEEKEND BUILD)\n  Статус: плана нет (не активен)',
    };
  }
  const ent = Array.isArray(plan.entitlements) && plan.entitlements.length ? plan.entitlements[0] : {};
  const endsMs = Number(plan.ends_at) * 1000;
  const startsMs = Number(ent.effective_at ?? plan.starts_at) * 1000;
  const endsAt = Number.isFinite(endsMs) ? new Date(endsMs).toISOString() : null;
  const startsAt = Number.isFinite(startsMs) ? new Date(startsMs).toISOString() : null;
  const expired = Number.isFinite(endsMs) && endsMs < Date.now();
  const status = String(plan.status ?? '').toLowerCase() === 'active' && !expired ? 'active' : expired ? 'expired' : String(plan.status ?? 'unknown');
  const grant = Number(ent.grant_units ?? 0);
  const capModel = (Array.isArray(ent.capabilities) ? ent.capabilities : [])
    .map((c) => String(c))
    .find((c) => c.toLowerCase().startsWith('model:'))?.slice(6);
  const model = ent.show_name ?? capModel ?? '—';
  const name = plan.name ?? 'ZCODE WEEKEND BUILD';

  const bal = readPlanBalance(plan.plan_id, ent.entitlement_id);
  const totalUnits = Number(bal?.total_units ?? grant) || grant;
  const usedUnits = Number.isFinite(Number(bal?.used_units)) ? Number(bal.used_units) : null;
  const remainingUnits = Number.isFinite(Number(bal?.remaining_units))
    ? Number(bal.remaining_units)
    : Number.isFinite(Number(bal?.available_units))
      ? Number(bal.available_units)
      : null;
  const observedAt = bal?.observedAt ?? null;
  const pctLeft = remainingUnits !== null && totalUnits > 0 ? Math.round((remainingUnits / totalUnits) * 1000) / 10 : null;
  const fmtNum = (n) => Number(n).toLocaleString('ru-RU');
  const balanceLine =
    remainingUnits === null
      ? '  Остаток: нет свежих данных в логах ZCode (откройте Usage/лимиты в ZCode)'
      : `  Остаток: ${fmtNum(remainingUnits)} из ${fmtNum(totalUnits)} (${pctLeft}%)${observedAt ? ` · данные ZCode ${fmtClock(observedAt)}` : ''}`;
  const text = [
    `Weekend build (${name})`,
    `  Статус: ${status}`,
    `  Модель: ${model} · пул ${grant.toLocaleString('ru-RU')} токенов`,
    `  Период: ${startsAt ? fmtLocal(startsAt, { year: true }) : '—'} — ${endsAt ? fmtLocal(endsAt, { year: true }) : '—'}`,
    balanceLine,
    '',
    `Ключ: ${resolved.source}`,
    '',
    'RAW: ' + JSON.stringify(r.data),
  ].join('\n');
  return {
    ok: true,
    data: r.data,
    struct: {
      kind: 'startplan',
      name,
      status,
      startsAt,
      endsAt,
      model,
      grantUnits: grant,
      totalUnits,
      usedUnits,
      remainingUnits,
      pctLeft,
      observedAt,
      source: resolved.source,
    },
    text,
  };
}

// ---- weekend agent switching ----
async function weekendTool(args) {
  const action = ['auto', 'on', 'off', 'status'].includes(String(args?.action)) ? String(args.action) : 'auto';
  const dryRun = Boolean(args?.dryRun);
  const res = await weekendSwitch({ action, dryRun });
  const plan = res.plan;
  const lines = ['Weekend agents'];
  if (plan.ok) lines.push(`  План: ${plan.status}${plan.endsAt ? ` · до ${fmtLocal(plan.endsAt, { year: true })}` : ''}`);
  else lines.push(`  План: недоступен (${plan.error})`);
  lines.push(`  Действие: ${action}${dryRun ? ' (dry-run)' : ''}`);
  const short = (id) => String(id).replace('account:zai-', '');
  if (res.mode) lines.push(`  Режим: ${res.mode} → ${res.mode === 'start-plan' ? 'account:zai-start-plan' : 'account:zai-individual-coding-plan'}/GLM-5.4`);
  lines.push(`  Переключено: ${res.changed}${dryRun ? ' (было бы)' : ''} · уже на цели: ${res.onTarget}`);
  for (const r of res.rows) lines.push(`  ${r.changed ? '→' : '='} ${r.file}: ${short(r.from)} → ${short(r.to)}`);
  return {
    ok: plan.ok || action === 'on' || action === 'off',
    struct: {
      kind: 'weekend',
      action,
      mode: res.mode,
      plan,
      changed: res.changed,
      onTarget: res.onTarget,
      agents: res.rows.map(({ file, from, to, changed }) => ({ file, from, to, changed })),
      dryRun,
    },
    text: lines.join('\n'),
  };
}

// ---- MCP ----
const UI_META = { ui: { resourceUri: RESOURCE_URI, surface: 'usage', visibility: ['model', 'app'] } };
const TOOLS = [
  {
    name: 'go_usage',
    description:
      'Остаток лимитов подписки OpenCode Go: 5-часовое окно (rolling), неделя (сброс в понедельник 00:00 UTC), месяц. Проценты остатка и время сброса в локальном времени; percent в API = использовано. Квоты: 5 ч = 20% месяца, неделя = 50%. Темп считается от месячного бюджета (×1 = месяц израсходуется ровно к продлению; неделя ×1 ≈ 45% недельной шкалы), плюс прогноз к сбросу окна и дата упора в потолок.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: UI_META,
  },
  {
    name: 'openrouter_credits',
    description:
      'Баланс OpenRouter: сколько денег осталось на аккаунте (total_credits − total_usage) и остаток по лимиту ключа (/api/v1/key).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: UI_META,
  },
  {
    name: 'zai_usage',
    description:
      'Остаток лимитов Z.ai Coding Plan: 5-часовые токены, недельные токены и tool calls (месячное окно). Проценты остатка и время сброса в локальном времени; каждый лимит из ответа API выводится отдельной строкой, поэтому акции и новые квоты появляются автоматически. Плюс темп расхода и прогноз до сброса.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: UI_META,
  },
  {
    name: 'start_plan_status',
    description:
      'Статус ZCODE WEEKEND BUILD (ZCode Start Plan): активен/истёк, модель, размер пула, срок и остаток токенов. Остаток берётся из собственного лога ZCode (billing/balance), с временем наблюдения.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: UI_META,
  },
  {
    name: 'weekend_agents',
    description:
      'Переключить субагентов GLM-5.4 между Z.ai Coding Plan и ZCODE WEEKEND BUILD: action=auto (active → халява, иначе → coding plan), on, off, status. Правит только строки model: в ~/.zcode/agents/*.md идемпотентно, сохраняя кавычки; Flash, DeepSeek, Kimi, Opus не трогает.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['auto', 'on', 'off', 'status'] },
        dryRun: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}
function reply(id, result) {
  send({ jsonrpc: '2.0', id, result });
}
function replyError(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

async function handle(msg) {
  const { id, method, params } = msg;
  if (method === undefined || id === undefined) return;
  switch (method) {
    case 'initialize':
      return reply(id, {
        protocolVersion: params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: 'usage-meters', version: VERSION },
      });
    case 'ping':
      return reply(id, {});
    case 'tools/list':
      return reply(id, { tools: TOOLS });
    case 'tools/call': {
      const name = params?.name;
      let out;
      if (name === 'go_usage') out = await fetchGoUsage();
      else if (name === 'openrouter_credits') out = await fetchOpenRouter();
      else if (name === 'zai_usage') out = await fetchZaiUsage();
      else if (name === 'start_plan_status') out = await fetchStartPlan();
      else if (name === 'weekend_agents') out = await weekendTool(params?.arguments ?? {});
      else return replyError(id, -32602, `Unknown tool: ${name}`);
      return reply(id, { content: [{ type: 'text', text: out.text }], structuredContent: out.struct, ...(out.ok ? {} : { isError: true }) });
    }
    case 'resources/list':
      return reply(id, {
        resources: [
          {
            uri: RESOURCE_URI,
            name: 'Usage meters panel',
            description: 'OpenCode Go limits, OpenRouter balance and Z.ai coding plan quotas, live',
            mimeType: 'text/html',
          },
        ],
      });
    case 'resources/read': {
      if (params?.uri !== RESOURCE_URI) return replyError(id, -32602, `Unknown resource: ${params?.uri}`);
      try {
        const html = fs.readFileSync(PANEL_PATH, 'utf8');
        return reply(id, { contents: [{ uri: RESOURCE_URI, mimeType: 'text/html', text: html }] });
      } catch (e) {
        return replyError(id, -32603, `Panel not built: ${PANEL_PATH} (${e?.message ?? e}). Run the plugin build.`);
      }
    }
    default:
      return replyError(id, -32601, `Method not found: ${method}`);
  }
}

async function main() {
  if (process.argv.includes('--cli')) {
    const which = process.argv.find((a) => a === 'go' || a === 'openrouter' || a === 'zai' || a === 'start');
    const outs = [];
    if (!which || which === 'go') outs.push(await fetchGoUsage());
    if (!which || which === 'openrouter') outs.push(await fetchOpenRouter());
    if (!which || which === 'zai') outs.push(await fetchZaiUsage());
    if (!which || which === 'start') outs.push(await fetchStartPlan());
    console.log(outs.map((o) => o.text).join('\n\n'));
    process.exitCode = outs.every((o) => o.ok) ? 0 : 1;
    return;
  }
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      continue;
    }
    try {
      await handle(msg);
    } catch (e) {
      if (msg.id !== undefined) replyError(msg.id, -32603, e?.message ?? String(e));
    }
  }
}

main();
