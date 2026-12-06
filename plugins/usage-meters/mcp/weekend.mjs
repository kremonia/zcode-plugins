#!/usr/bin/env node
// Weekend-build agent switcher for ZCode.
// The ZCODE WEEKEND BUILD pool serves GLM-5.4 only; while it is active, subagents
// declared as account:zai-individual-coding-plan/GLM-5.4 should run on
// account:zai-start-plan/GLM-5.4, and be reverted when the pool expires.
// ZCode files only: plan JWT from ~/.zcode/v2/config.json, agents from ~/.zcode/agents.
//
// Usage: node weekend.mjs [--auto|--on|--off|--status] [--dry-run] [--json] [--hook]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SP_URL = 'https://zcode.z.ai/api/v1/zcode-plan/billing/current';
const CODING = 'account:zai-individual-coding-plan';
const START = 'account:zai-start-plan';
const MODEL = 'GLM-5.4';
const AGENTS_DIR = path.join(os.homedir(), '.zcode', 'agents');
const STATE_DIR = path.join(os.homedir(), '.zcode', 'usage-meters');
const STATE_FILE = path.join(STATE_DIR, 'weekend-agents.json');

function readJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function planKey() {
  const cfg = readJson(path.join(os.homedir(), '.zcode', 'v2', 'config.json'));
  for (const id of ['builtin:zai-start-plan', 'builtin:bigmodel-start-plan']) {
    const key = cfg?.provider?.[id]?.options?.apiKey;
    if (typeof key === 'string' && key.trim()) return key.trim();
  }
  return null;
}

async function fetchPlan() {
  const key = planKey();
  if (!key) return { ok: false, error: 'Start Plan не настроен в ZCode' };
  let r;
  try {
    r = await fetch(SP_URL, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json', 'User-Agent': 'ZCode-weekend-agents/1.0' },
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    return { ok: false, error: `сеть: ${e?.message ?? e}` };
  }
  if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
  let d;
  try {
    d = await r.json();
  } catch (e) {
    return { ok: false, error: `ответ не JSON: ${e?.message ?? e}` };
  }
  const plans = Array.isArray(d?.data?.plans) ? d.data.plans : [];
  const plan = plans.find((p) => String(p?.status ?? '').toLowerCase() === 'active') ?? plans[0] ?? null;
  if (!plan) return { ok: true, status: 'none', endsAt: null, planId: null, name: null };
  const endsMs = Number(plan.ends_at) * 1000;
  const expired = Number.isFinite(endsMs) && endsMs < Date.now();
  const raw = String(plan.status ?? 'unknown').toLowerCase();
  return {
    ok: true,
    status: expired ? 'expired' : raw,
    endsAt: Number.isFinite(endsMs) ? new Date(endsMs).toISOString() : null,
    startsAt: Number.isFinite(Number(plan.starts_at)) ? new Date(Number(plan.starts_at) * 1000).toISOString() : null,
    planId: plan.plan_id ?? null,
    name: plan.name ?? null,
  };
}

function listAgents() {
  let files = [];
  try {
    files = fs.readdirSync(AGENTS_DIR).filter((f) => f.endsWith('.md'));
  } catch {
    return [];
  }
  return files.map((f) => path.join(AGENTS_DIR, f));
}

// Replace the model line inside the YAML frontmatter only, preserving quote style.
function rewriteAgent(file, target) {
  const text = fs.readFileSync(file, 'utf8');
  const fmEnd = text.indexOf('\n---', 4);
  if (!text.startsWith('---') || fmEnd < 0) return null;
  const head = text.slice(0, fmEnd);
  const body = text.slice(fmEnd);
  const re = /^(\s*model:\s*)(["']?)(account:zai-(?:individual-coding-plan|start-plan)\/GLM-5\.4)(["']?)\s*$/m;
  const m = head.match(re);
  if (!m) return null;
  const current = m[3];
  if (current === target) return { file, from: current, to: target, changed: false };
  const quote = m[2] || m[4] ? '"' : '';
  const nextHead = head.replace(re, `$1${quote}${target}${quote}`);
  return { file, from: current, to: target, changed: true, text: nextHead + body };
}

function targetFor(mode) {
  if (mode === 'start-plan') return `${START}/${MODEL}`;
  if (mode === 'coding-plan') return `${CODING}/${MODEL}`;
  return null;
}

function inspectAgents() {
  const rows = [];
  for (const file of listAgents()) {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const fmEnd = text.indexOf('\n---', 4);
    if (!text.startsWith('---') || fmEnd < 0) continue;
    const m = text
      .slice(0, fmEnd)
      .match(/^\s*model:\s*["']?(account:zai-(?:individual-coding-plan|start-plan)\/GLM-5\.4)["']?\s*$/m);
    if (!m) continue;
    rows.push({ file: path.basename(file), from: m[1], to: m[1], changed: false });
  }
  return rows;
}

function modeFromPlan(plan) {
  return plan?.ok && plan.status === 'active' ? 'start-plan' : 'coding-plan';
}

function applyMode(mode, { dryRun = false } = {}) {
  const target = targetFor(mode);
  const rows = [];
  for (const file of listAgents()) {
    const res = rewriteAgent(file, target);
    if (!res) continue;
    if (res.changed && !dryRun) fs.writeFileSync(file, res.text);
    rows.push({ file: path.basename(file), from: res.from, to: res.to, changed: res.changed });
  }
  return rows;
}

export async function weekendSwitch({ action = 'auto', dryRun = false } = {}) {
  const plan = await fetchPlan();
  const planMode = plan.ok ? modeFromPlan(plan) : null;
  let mode;
  if (action === 'on') mode = 'start-plan';
  else if (action === 'off') mode = 'coding-plan';
  else if (action === 'auto') {
    mode = planMode;
    // API unavailable: if the last known window has already ended, revert anyway.
    if (!plan.ok) {
      const st = readJson(STATE_FILE);
      if (st?.mode === 'start-plan' && st.endsAt && Date.parse(st.endsAt) < Date.now()) mode = 'coding-plan';
    }
  } else mode = null;

  const rows = action === 'status' || !mode ? inspectAgents() : applyMode(mode, { dryRun });
  const changed = rows.filter((r) => r.changed).length;
  const desired = action === 'status' ? planMode : mode;
  const onTarget = desired ? rows.filter((r) => (r.to ?? r.from) === targetFor(desired)).length : 0;

  if (action !== 'status' && mode && !dryRun) {
    try {
      fs.mkdirSync(STATE_DIR, { recursive: true });
      fs.writeFileSync(
        STATE_FILE,
        JSON.stringify(
          { mode, planId: plan.planId ?? null, status: plan.status ?? null, endsAt: plan.endsAt ?? null, appliedAt: new Date().toISOString(), changed },
          null,
          2,
        ) + '\n',
      );
    } catch {}
  }

  return { ok: plan.ok || Boolean(mode), action, plan, mode, desired, rows, changed, onTarget, dryRun };
}

function agentList(rows) {
  return rows.map((r) => r.file.replace(/\.md$/, '')).join(', ');
}

function describe(res) {
  if (res.action === 'status' && res.desired) {
    const t = targetFor(res.desired);
    return `weekend-agents: ${res.rows.length} агент(ов) GLM-5.4 · на ${t}: ${res.onTarget}/${res.rows.length}`;
  }
  if (!res.plan.ok && !res.mode) return `weekend-agents: статус Start Plan недоступен (${res.plan.error}); агенты не тронуты`;
  if (!res.mode) return 'weekend-agents: режим не изменён';
  const target = targetFor(res.mode);
  const end = res.plan.endsAt ? new Date(res.plan.endsAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null;
  if (res.changed === 0) {
    return res.rows.length
      ? `weekend-agents: ${res.rows.length} агент(ов) GLM-5.4 уже на ${target}${res.mode === 'start-plan' && end ? ` (халява до ${end})` : ''}`
      : 'weekend-agents: агентов с GLM-5.4 не найдено';
  }
  const names = agentList(res.rows.filter((r) => r.changed));
  if (res.mode === 'start-plan') return `Халява активна: ${res.changed} субагент(ов) GLM-5.4 → ${target} (${names})${end ? `, до ${end}` : ''}`;
  return `Халява закончилась: ${res.changed} субагент(ов) GLM-5.4 → ${target} (${names})`;
}

async function main() {
  const argv = process.argv.slice(2);
  const has = (f) => argv.includes(f);
  const action = has('--on') ? 'on' : has('--off') ? 'off' : has('--status') ? 'status' : 'auto';
  const res = await weekendSwitch({ action, dryRun: has('--dry-run') });

  if (has('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else if (has('--hook')) {
    // One line of context for SessionStart; silence when nothing to say.
    if (!res.plan.ok || res.changed > 0) console.log(describe(res));
  } else {
    console.log(describe(res));
    const plan = res.plan;
    if (plan.ok) {
      console.log(`  plan: ${plan.status}${plan.endsAt ? ` · до ${new Date(plan.endsAt).toLocaleString('ru-RU')}` : ''}${plan.planId ? ` · ${plan.planId}` : ''}`);
    }
    for (const r of res.rows) console.log(`  ${r.changed ? '→' : '='} ${r.file.padEnd(22)} ${r.from} → ${r.to}`);
    if (res.dryRun) console.log('  (dry-run: файлы не изменены)');
  }
  process.exitCode = res.plan.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  await main();
}
