import { App } from "@modelcontextprotocol/ext-apps";

type Pace = {
  elapsedPct: number;
  usedPct?: number;
  budgetUsedPct?: number | null;
  markerRemainingPct?: number | null;
  ratio: number | null;
  forecastPct: number | null;
  exhaustsAt: string | null;
  willRunOut: boolean;
  hide?: boolean;
  status: "early" | "under" | "on" | "over" | "short";
};
type Meter = { status: string; used?: number; remaining?: number; percent?: number; resetsAt: string; pace?: Pace | null; monthlyShare?: number };
type GoStruct = {
  kind: "go";
  meters?: { rolling?: Meter; weekly?: Meter; monthly?: Meter };
  source?: string;
  error?: string;
};
type OrStruct = {
  kind: "openrouter";
  balance?: number;
  total?: number;
  used?: number;
  keyLimit?: number | null;
  keyRemaining?: number | null;
  freeTier?: boolean;
  source?: string;
  error?: string;
};
type ZaiMeter = {
  id: string;
  label: string;
  type: string;
  used: number;
  total?: number;
  remaining: number;
  resetsAt: string | null;
  pace?: Pace | null;
};
type ZaiStruct = {
  kind: "zai";
  level?: string | null;
  meters?: ZaiMeter[];
  source?: string;
  error?: string;
};
type StartPlanStruct = {
  kind: "startplan";
  name?: string;
  status?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  model?: string;
  grantUnits?: number;
  totalUnits?: number;
  usedUnits?: number | null;
  remainingUnits?: number | null;
  pctLeft?: number | null;
  observedAt?: string | null;
  source?: string;
  error?: string;
};
type AnyStruct = GoStruct | OrStruct | ZaiStruct | StartPlanStruct;
type Lang = "en" | "ru" | "zh";

const I18N: Record<Lang, Record<string, string>> = {
  en: {
    title: "Usage meters",
    refresh: "Refresh",
    refreshing: "Refreshing…",
    updated: "updated",
    auto: "auto 60 s",
    reset: "resets",
    noData: "no data",
    balance: "Balance",
    usedOf: "used {used} of {total}",
    key: "Key",
    keyLimit: "key limit {limit}",
    noKeyLimit: "no key limit",
    low: "⚠ low balance",
    freeTier: "⚠ free tier",
    spActive: "active",
    spExpired: "expired",
    spPending: "pending",
    spUnknown: "unknown",
    spNone: "no plan",
    spTokens: "tokens",
    spUntil: "until",
    spNote: "remaining is shown only in ZCode's native card",
    spLeft: "left {pct}% of {total}",
    spData: "ZCode data",
    hours5: "5 hours",
    weekly: "Weekly",
    monthly: "Monthly",
    toolCalls: "Tool calls",
    runsOut: "runs out {time}",
    exhausted: "limit reached",
    paceTip: "used {used}% with {elapsed}% of the window elapsed · forecast {forecast}% by reset",
    budgetTip: "used {used}% at a monthly budget of {budget}% · forecast {forecast}% by reset",
    capTip: "used {used}% — the cap is hit before the reset",
    weeklyHalf: "weekly limit = ½ of monthly · {used}% of the monthly pool spent",
    capNote: "forecast limited by the weekly cap (≤50% of the month per 7 days)",
    weeklyCap: "weekly cap",
  },
  ru: {
    title: "Лимиты",
    refresh: "Обновить",
    refreshing: "Обновление…",
    updated: "обновлено",
    auto: "авто 60 с",
    reset: "сброс",
    noData: "нет данных",
    balance: "Баланс",
    usedOf: "использовано {used} из {total}",
    key: "Ключ",
    keyLimit: "лимит ключа {limit}",
    noKeyLimit: "без лимита на ключ",
    low: "⚠ низкий остаток",
    freeTier: "⚠ free tier",
    spActive: "активен",
    spExpired: "истёк",
    spPending: "ожидает",
    spUnknown: "неизвестно",
    spNone: "нет плана",
    spTokens: "токенов",
    spUntil: "до",
    spNote: "остаток — только в нативной карточке ZCode",
    spLeft: "осталось {pct}% из {total}",
    spData: "данные ZCode",
    hours5: "5 часов",
    weekly: "Неделя",
    monthly: "Месяц",
    toolCalls: "Вызовы",
    runsOut: "кончится {time}",
    exhausted: "лимит исчерпан",
    paceTip: "израсходовано {used}% при {elapsed}% окна · прогноз {forecast}% к сбросу",
    budgetTip: "израсходовано {used}% при месячном бюджете {budget}% · прогноз {forecast}% к сбросу",
    capTip: "израсходовано {used}% — потолок будет достигнут до сброса",
    weeklyHalf: "недельный лимит = ½ месячного · израсходовано {used}% месячного пула",
    capNote: "прогноз ограничен недельным лимитом (≤50% месяца за 7 дней)",
    weeklyCap: "недельный лимит",
  },
  zh: {
    title: "额度",
    refresh: "刷新",
    refreshing: "刷新中…",
    updated: "更新于",
    auto: "每 60 秒自动刷新",
    reset: "重置",
    noData: "无数据",
    balance: "余额",
    usedOf: "已用 {used}，共 {total}",
    key: "密钥",
    keyLimit: "密钥上限 {limit}",
    noKeyLimit: "密钥无上限",
    low: "⚠ 余额偏低",
    freeTier: "⚠ 免费额度",
    spActive: "生效中",
    spExpired: "已过期",
    spPending: "待生效",
    spUnknown: "未知",
    spNone: "无计划",
    spTokens: "个 token",
    spUntil: "截止",
    spNote: "剩余额度仅在 ZCode 原生卡片中显示",
    spLeft: "剩余 {pct}%，共 {total}",
    spData: "ZCode 数据",
    hours5: "5 小时",
    weekly: "每周",
    monthly: "每月",
    toolCalls: "工具调用",
    runsOut: "将在 {time} 耗尽",
    exhausted: "额度已用尽",
    paceTip: "窗口已过 {elapsed}%，已用 {used}% · 预计到重置用 {forecast}%",
    budgetTip: "月预算 {budget}%，已用 {used}% · 预计到重置用 {forecast}%",
    capTip: "已用 {used}% — 将在重置前触顶",
    weeklyHalf: "每周额度 = 月额度的一半 · 已用月额度 {used}%",
    capNote: "预测受每周上限限制（每 7 天最多用 50% 月额度）",
    weeklyCap: "周上限",
  },
};

const app = new App({ name: "usage-meters-panel", version: "0.8.3" }, {});
let go: GoStruct | null = null;
let or: OrStruct | null = null;
let zai: ZaiStruct | null = null;
let startPlan: StartPlanStruct | null = null;
let lastUpdated: Date | null = null;
let busy = false;
let lang: Lang = "en";
let localeTag = "en-US";
const prevRemaining: Record<string, number> = {};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function t(key: string, vars?: Record<string, string>): string {
  let s = I18N[lang][key] ?? I18N.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}

function normalizeLang(raw: string | undefined | null): Lang {
  const v = String(raw ?? "").toLowerCase();
  if (v.startsWith("ru")) return "ru";
  if (v.startsWith("zh")) return "zh";
  return "en";
}

function applyHost() {
  const ctx = app.getHostContext();
  document.documentElement.dataset.theme = ctx?.theme ?? "light";
  lang = normalizeLang(ctx?.locale ?? navigator.language);
  localeTag = lang === "ru" ? "ru-RU" : lang === "zh" ? "zh-CN" : "en-US";
  document.documentElement.lang = localeTag;
}

function setBusy(v: boolean) {
  busy = v;
  const b = $<HTMLButtonElement>("refresh");
  b.disabled = v;
  b.textContent = v ? t("refreshing") : t("refresh");
}

function usd(n: number | null | undefined) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  return "$" + Number(n).toFixed(2);
}

function fmtClock(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(localeTag, { hour: "2-digit", minute: "2-digit" }).format(d);
}

function fmtLocal(iso: string, opts: { year?: boolean; weekday?: boolean } = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const parts: string[] = [];
  if (opts.weekday) parts.push(new Intl.DateTimeFormat(localeTag, { weekday: "short" }).format(d));
  parts.push(
    new Intl.DateTimeFormat(localeTag, {
      day: "2-digit",
      month: "2-digit",
      ...(opts.year ? { year: "numeric" } : {}),
    }).format(d),
  );
  parts.push(new Intl.DateTimeFormat(localeTag, { hour: "2-digit", minute: "2-digit" }).format(d));
  return parts.join(" ");
}

function fmtReset(iso: string | null, kind?: "rolling" | "weekly" | "tool") {
  if (!iso) return "—";
  if (kind === "rolling") return fmtClock(iso);
  const year = new Date(iso).getFullYear() !== new Date().getFullYear();
  return fmtLocal(iso, { year, weekday: kind === "weekly" });
}

function fmtUntil(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  if (d.toDateString() === new Date().toDateString()) return fmtClock(iso);
  return fmtLocal(iso, { year: d.getFullYear() !== new Date().getFullYear() });
}

// Marker = the remaining level you should be at if the monthly quota were spent evenly.
function applyPace(el: HTMLElement, pace: Pace | null | undefined, resetText: string, note?: string) {
  const chip = el.querySelector(".pace") as HTMLElement | null;
  const marker = el.querySelector(".marker") as HTMLElement | null;
  const active = !!pace && !pace.hide && pace.status !== "early" && typeof pace.ratio === "number";
  if (chip) {
    chip.hidden = !active;
    if (active) {
      const r = Number(pace!.ratio);
      chip.textContent = "×" + (r === 0 ? "0" : r < 0.1 ? r.toFixed(2) : r.toFixed(1));
      chip.dataset.level =
        pace!.status === "short" ? "low" : pace!.status === "over" ? "warn" : pace!.status === "on" ? "ok" : "";
    }
  }
  if (marker) {
    marker.hidden = !active;
    if (active) {
      const ideal = Number.isFinite(Number(pace!.markerRemainingPct))
        ? Number(pace!.markerRemainingPct)
        : 100 - Number(pace!.elapsedPct);
      marker.style.left = Math.max(0, Math.min(100, ideal)) + "%";
    }
  }
  if (active) {
    const rawBudget = pace!.budgetUsedPct;
    const hasBudget = rawBudget !== null && rawBudget !== undefined && Number.isFinite(Number(rawBudget));
    const tip = pace!.willRunOut
      ? t("capTip", { used: String(pace!.usedPct ?? "?") })
      : hasBudget
        ? t("budgetTip", {
            used: String(pace!.usedPct ?? "?"),
            budget: String(Number(rawBudget)),
            forecast: String(pace!.forecastPct ?? "?"),
          })
        : t("paceTip", {
            used: String(pace!.usedPct ?? "?"),
            elapsed: String(pace!.elapsedPct),
            forecast: String(pace!.forecastPct ?? "?"),
          });
    el.title = `${t("reset")} ${resetText}${note ? ` · ${note}` : ""} · ${tip}`;
  } else {
    el.removeAttribute("title");
  }
}

function resetLine(resetText: string, pace: Pace | null | undefined, remaining: number): { text: string; level: string } {
  // Already at zero: the useful information is when the bucket refills, not a past ETA.
  if (remaining <= 0) return { text: `${t("exhausted")} · ${t("reset")} ${resetText}`, level: "low" };
  if (pace?.willRunOut && pace.exhaustsAt) {
    const cap = pace.weeklyCapped ? ` · ${t("weeklyCap")}` : "";
    return { text: `⚠ ${t("runsOut", { time: fmtUntil(pace.exhaustsAt) })}${cap}`, level: "low" };
  }
  return { text: `${t("reset")} ${resetText}`, level: "" };
}

function level(remaining: number) {
  if (remaining >= 50) return "ok";
  if (remaining >= 20) return "warn";
  return "low";
}

function meterLabel(label: string): string {
  if (label === "5 hours") return t("hours5");
  if (label === "Weekly") return t("weekly");
  if (label === "Monthly") return t("monthly");
  if (label === "Tool calls") return t("toolCalls");
  return label;
}

function renderMeter(root: HTMLElement, meter: Meter | undefined, resetText: string) {
  const fill = root.querySelector(".fill") as HTMLElement;
  const val = root.querySelector(".val") as HTMLElement;
  const sub = root.querySelector(".sub") as HTMLElement;
  if (!meter) {
    val.textContent = "—";
    sub.textContent = t("noData");
    fill.style.width = "0%";
    applyPace(root, null, resetText);
    return;
  }
  const used = Number(meter.used ?? meter.percent ?? 0);
  const remaining = Number.isFinite(Number(meter.remaining))
    ? Math.max(0, Number(meter.remaining))
    : Math.max(0, 100 - used);
  const bad = String(meter.status ?? "ok") !== "ok";
  const line = resetLine(resetText, meter.pace, remaining);
  const note =
    typeof meter.monthlyShare === "number"
      ? t("weeklyHalf", { used: String(meter.monthlyShare) })
      : meter.pace?.weeklyCapped
        ? t("capNote")
        : undefined;
  val.textContent = `${remaining}%`;
  const warn = bad ? `⚠ ${meter.status} · ` : remaining <= 0 ? "⚠ " : "";
  sub.textContent = warn + line.text;
  sub.dataset.level = line.level;
  fill.style.width = remaining + "%";
  fill.dataset.level = bad ? "low" : level(remaining);
  applyPace(root, meter.pace, resetText, note);
}

function renderGo() {
  const status = $("go-status");
  $("lbl-rolling").textContent = t("hours5");
  $("lbl-weekly").textContent = t("weekly");
  $("lbl-monthly").textContent = t("monthly");
  if (!go) {
    status.textContent = t("noData");
    return;
  }
  if (go.error) {
    status.textContent = go.error;
    status.dataset.level = "low";
    return;
  }
  const meters = go.meters ?? {};
  renderMeter($("m-rolling"), meters.rolling, fmtReset(meters.rolling?.resetsAt ?? null, "rolling"));
  renderMeter($("m-weekly"), meters.weekly, fmtReset(meters.weekly?.resetsAt ?? null, "weekly"));
  renderMeter($("m-monthly"), meters.monthly, fmtReset(meters.monthly?.resetsAt ?? null, "tool"));
  status.textContent = go.source ?? "";
  status.dataset.level = "";
}

function renderOpenRouter() {
  const status = $("or-status");
  if (!or) {
    status.textContent = t("noData");
    return;
  }
  if (or.error) {
    status.textContent = or.error;
    status.dataset.level = "low";
    return;
  }
  $("or-balance-label").textContent = t("balance");
  $("or-balance").textContent = usd(or.balance);
  $("or-used").textContent = t("usedOf", { used: usd(or.used), total: usd(or.total) });
  const keyMeter = $("m-key");
  const fill = keyMeter.querySelector(".fill") as HTMLElement;
  const val = keyMeter.querySelector(".val") as HTMLElement;
  const sub = keyMeter.querySelector(".sub") as HTMLElement;
  (keyMeter.querySelector(".label") as HTMLElement).textContent = t("key");
  if (typeof or.keyLimit === "number") {
    const left = Math.max(0, Number(or.keyRemaining ?? or.keyLimit));
    const pct = or.keyLimit > 0 ? Math.max(0, Math.min(100, (left / or.keyLimit) * 100)) : 0;
    val.textContent = usd(left);
    sub.textContent = t("keyLimit", { limit: usd(or.keyLimit) });
    fill.style.width = pct + "%";
    fill.dataset.level = pct >= 50 ? "ok" : pct >= 20 ? "warn" : "low";
  } else {
    val.textContent = "—";
    sub.textContent = t("noKeyLimit");
    fill.style.width = "0%";
  }
  status.textContent = or.source ?? "";
  status.dataset.level = "";
}

function zaiRow(m: ZaiMeter): HTMLElement {
  const row = document.createElement("div");
  row.className = "meter";
  const head = document.createElement("div");
  head.className = "meter-head";
  const label = document.createElement("span");
  label.className = "label";
  label.textContent = meterLabel(m.label);
  const nums = document.createElement("span");
  nums.className = "nums";
  const val = document.createElement("span");
  val.className = "val";
  val.textContent = `${Math.max(0, Math.round(m.remaining))}%`;
  const paceEl = document.createElement("span");
  paceEl.className = "pace";
  paceEl.hidden = true;
  nums.append(val, paceEl);
  head.append(label, nums);
  const track = document.createElement("div");
  track.className = "track";
  const fill = document.createElement("div");
  fill.className = "fill";
  fill.style.width = Math.max(0, Math.min(100, m.remaining)) + "%";
  fill.dataset.level = level(m.remaining);
  const marker = document.createElement("div");
  marker.className = "marker";
  marker.hidden = true;
  track.append(fill, marker);
  const sub = document.createElement("div");
  sub.className = "sub";
  const kind = m.label === "5 hours" ? "rolling" : m.label === "Weekly" ? "weekly" : "tool";
  const resetText = fmtReset(m.resetsAt, kind);
  const line = resetLine(resetText, m.pace, m.remaining);
  const warn = m.remaining <= 0 ? "⚠ " : "";
  sub.textContent =
    warn +
    (m.type === "TIME_LIMIT" && typeof m.total === "number" ? `${m.used} / ${m.total} · ` : "") +
    line.text;
  sub.dataset.level = line.level;
  row.append(head, track, sub);
  applyPace(row, m.pace, resetText);
  if (prevRemaining[m.id] !== undefined && prevRemaining[m.id] !== Math.round(m.remaining)) {
    row.classList.add("changed");
  }
  prevRemaining[m.id] = Math.round(m.remaining);
  return row;
}

function renderZai() {
  const status = $("zai-status");
  const levelEl = $("zai-level");
  const box = $("zai-meters");
  if (!zai) {
    status.textContent = t("noData");
    return;
  }
  if (zai.error) {
    status.textContent = zai.error;
    status.dataset.level = "low";
    return;
  }
  levelEl.textContent = zai.level ?? "";
  box.replaceChildren(...(zai.meters ?? []).map(zaiRow));
  status.textContent = zai.source ?? "";
  status.dataset.level = "";
}

function renderStartPlan() {
  const status = $("sp-status");
  const nameEl = $("sp-name");
  const poolEl = $("sp-pool");
  const modelEl = $("sp-model");
  const untilEl = $("sp-until");
  const noteEl = $("sp-note");
  if (!startPlan) {
    status.textContent = t("noData");
    return;
  }
  if (startPlan.error) {
    status.textContent = t("spUnknown");
    status.dataset.level = "low";
    noteEl.textContent = startPlan.error;
    return;
  }
  nameEl.textContent = startPlan.name ?? "ZCODE WEEKEND BUILD";
  const st = String(startPlan.status ?? "unknown");
  status.textContent =
    st === "active"
      ? t("spActive")
      : st === "expired"
        ? t("spExpired")
        : st === "pending"
          ? t("spPending")
          : st === "none"
            ? t("spNone")
            : t("spUnknown");
  status.dataset.level = st === "active" ? "ok" : st === "expired" ? "low" : st === "none" ? "" : "warn";
  if (st === "none") {
    poolEl.textContent = "—";
    modelEl.textContent = "";
    untilEl.textContent = "";
    noteEl.textContent = "";
    return;
  }
  const hasBalance = typeof startPlan.remainingUnits === "number";
  const total = Number(startPlan.totalUnits ?? startPlan.grantUnits ?? 0);
  const fmt = (n: number) => new Intl.NumberFormat(localeTag).format(n);
  poolEl.textContent = fmt(hasBalance ? Number(startPlan.remainingUnits) : total);
  modelEl.textContent = hasBalance
    ? `${startPlan.model ?? "—"} · ${t("spLeft", {
        pct: String(startPlan.pctLeft ?? Math.round((Number(startPlan.remainingUnits) / (total || 1)) * 100)),
        total: fmt(total),
      })}`
    : `${startPlan.model ?? "—"} · ${t("spTokens")}`;
  untilEl.textContent = startPlan.endsAt ? `${t("spUntil")} ${fmtLocal(startPlan.endsAt, { year: true })}` : "—";
  noteEl.textContent = hasBalance && startPlan.observedAt ? `${t("spData")} · ${fmtClock(startPlan.observedAt)}` : t("spNote");
  noteEl.dataset.level = "";
}

function render() {
  applyHost();
  $("title").textContent = t("title");
  const refreshBtn = $<HTMLButtonElement>("refresh");
  refreshBtn.textContent = busy ? t("refreshing") : t("refresh");
  renderGo();
  renderOpenRouter();
  renderZai();
  renderStartPlan();
  const stamp = $("stamp");
  stamp.textContent = lastUpdated
    ? `${t("updated")} ` +
      new Intl.DateTimeFormat(localeTag, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(lastUpdated) +
      ` · ${t("auto")}`
    : "";
}

async function call(name: string): Promise<void> {
  try {
    const res = await app.callServerTool({ name, arguments: {} });
    const sc = (res as { structuredContent?: AnyStruct }).structuredContent;
    if (sc?.kind === "go") go = sc;
    else if (sc?.kind === "openrouter") or = sc;
    else if (sc?.kind === "zai") zai = sc;
    else if (sc?.kind === "startplan") startPlan = sc;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (name === "go_usage") go = { kind: "go", error: msg };
    else if (name === "openrouter_credits") or = { kind: "openrouter", error: msg };
    else if (name === "zai_usage") zai = { kind: "zai", error: msg };
    else startPlan = { kind: "startplan", error: msg };
  }
}

async function refreshAll() {
  if (busy) return;
  setBusy(true);
  await Promise.all([call("go_usage"), call("openrouter_credits"), call("zai_usage"), call("start_plan_status")]);
  lastUpdated = new Date();
  setBusy(false);
  render();
}

app.ontoolresult = (params) => {
  const sc = (params as { structuredContent?: AnyStruct }).structuredContent;
  if (!sc) return;
  if (sc.kind === "go") go = sc;
  else if (sc.kind === "openrouter") or = sc;
  else if (sc.kind === "zai") zai = sc;
  else if (sc.kind === "startplan") startPlan = sc;
  render();
};
app.onhostcontextchanged = () => render();

async function main() {
  $("refresh").addEventListener("click", () => void refreshAll());
  render();
  await app.connect();
  render();
  await refreshAll();
  window.setInterval(() => {
    if (!document.hidden) void refreshAll();
  }, 60000);
}

void main();
