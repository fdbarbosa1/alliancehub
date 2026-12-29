// Regras do PKA (confirmadas no jogo):
// - NÃO existe 4×: teto 2×; fraqueza simples em tipo duplo = 1,5×.
// - A dupla elementagem importa no multiplicador líquido.
// - Exceção: passiva das Fadas (Fairy Aura) bate sempre 2× em qualquer Dragão.
// - Comprar runa GASTA os pontos de Pokélog (saldo, não total acumulado).
// - Dano do dummy já é final com held e sem runa (runa só ao acertar o mob).

export const TYPES = ["Normal","Fogo","Água","Elétrico","Planta","Gelo","Lutador","Veneno","Terra","Voador","Psíquico","Inseto","Pedra","Fantasma","Dragão","Sombrio","Aço","Fada"];

// Fraquezas (defensor -> atacantes que batem forte) e resistências, escala PKA.
const WEAK = {
  Normal:["Lutador"], Fogo:["Água","Terra","Pedra"], Água:["Elétrico","Planta"],
  Elétrico:["Terra"], Planta:["Fogo","Gelo","Veneno","Voador","Inseto"],
  Gelo:["Fogo","Lutador","Pedra","Aço"], Lutador:["Voador","Psíquico","Fada"],
  Veneno:["Terra","Psíquico"], Terra:["Água","Planta","Gelo"],
  Voador:["Elétrico","Gelo","Pedra"], Psíquico:["Inseto","Fantasma","Sombrio"],
  Inseto:["Fogo","Voador","Pedra"], Pedra:["Água","Planta","Lutador","Terra","Aço"],
  Fantasma:["Fantasma","Sombrio"], Dragão:["Gelo","Dragão","Fada"],
  Sombrio:["Lutador","Inseto","Fada"], Aço:["Fogo","Lutador","Terra"],
  Fada:["Veneno","Aço"],
};
const RESIST = {
  Normal:[], Fogo:["Fogo","Planta","Gelo","Inseto","Aço","Fada"],
  Água:["Fogo","Água","Gelo","Aço"], Elétrico:["Elétrico","Voador","Aço"],
  Planta:["Água","Elétrico","Planta","Terra"], Gelo:["Gelo"],
  Lutador:["Inseto","Pedra","Sombrio"], Veneno:["Planta","Lutador","Veneno","Inseto","Fada"],
  Terra:["Veneno","Pedra"], Voador:["Planta","Lutador","Inseto"],
  Psíquico:["Lutador","Psíquico"], Inseto:["Planta","Lutador","Terra"],
  Pedra:["Normal","Fogo","Veneno","Voador"], Fantasma:["Veneno","Inseto"],
  Dragão:["Fogo","Água","Elétrico","Planta"], Sombrio:["Fantasma","Sombrio"],
  Aço:["Normal","Planta","Gelo","Voador","Psíquico","Inseto","Pedra","Dragão","Aço","Fada"],
  Fada:["Lutador","Inseto","Sombrio"],
};
const IMMUNE = { Normal:["Fantasma"], Elétrico:["Terra"], Terra:["Elétrico"], Voador:["Terra"], Fantasma:["Normal","Lutador"], Sombrio:["Psíquico"], Aço:["Veneno"], Fada:["Dragão"] };

/** Multiplicador líquido PKA de `atk` contra defensor com `defTypes`. */
export function multiplier(atk, defTypes, { fairyAura = false } = {}) {
  if (!atk || !defTypes?.length) return 1;
  // Passiva das Fadas: sempre 2× em qualquer Dragão, sem exceção pelo 2º tipo.
  if ((atk === "Fada" || fairyAura) && defTypes.includes("Dragão")) return 2;
  let weak = 0, resist = 0;
  for (const t of defTypes) {
    if ((IMMUNE[t] || []).includes(atk)) return 0;
    if ((WEAK[t] || []).includes(atk)) weak++;
    else if ((RESIST[t] || []).includes(atk)) resist++;
  }
  if (defTypes.length === 1) return weak ? 2 : resist ? 0.5 : 1;
  if (weak === 2) return 2;            // teto 2×, nunca 4×
  if (weak === 1 && resist === 0) return 1.5;
  if (weak === 1 && resist === 1) return 1;
  if (resist === 2) return 0.5;
  if (resist === 1) return 0.75;
  return 1;
}

export const RUNE_COSTS = [0, 100, 175, 275, 425, 625]; // custo da runa de Attack por nível

export function runeStatus(balance, runeLevel) {
  const next = Math.min(runeLevel + 1, 5);
  const cost = runeLevel >= 5 ? 0 : RUNE_COSTS[next];
  return { next, cost, missing: Math.max(0, cost - balance), canBuy: runeLevel < 5 && balance >= cost };
}

/** Plano de shards: primeiro o log sem shard (Paras +12), depois shards. */
export function shardPlan(missing, { freePoints = 12, pointsPerShard = 24, stock = 0 } = {}) {
  const afterFree = Math.max(0, missing - freePoints);
  const shards = afterFree === 0 ? 0 : Math.ceil(afterFree / pointsPerShard);
  return {
    afterFree, shards,
    estimatedPoints: shards * pointsPerShard,
    toBuy: Math.max(0, shards - Math.max(0, stock)),
  };
}

/** Hazard bruto: sempre 6 danos; 3x3 = 3+3, 2x2x2 = 2+2+2; o lure mais fraco manda. */
export function hazard(damages, format, requiredPerLure) {
  const d = [...damages].map((n) => Math.max(0, Number(n) || 0)).slice(0, 6);
  while (d.length < 6) d.push(0);
  const groups = format === "2x2x2" ? [[0,1],[2,3],[4,5]] : [[0,1,2],[3,4,5]];
  const lures = groups.map((g) => g.reduce((s, i) => s + d[i], 0));
  const weakest = Math.min(...lures);
  const req = Math.max(0, Number(requiredPerLure) || 0);
  return {
    lures, weakest,
    missing: req ? Math.max(0, req - weakest) : null,
    closes: req ? weakest >= req : null,
    perLureMissing: lures.map((l) => (req ? Math.max(0, req - l) : null)),
  };
}

export function clamp(n, min, max, fallback = min) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

export function stats(values) {
  const v = values.map(Number).filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  return {
    n: v.length,
    mean: v.reduce((s, n) => s + n, 0) / v.length,
    median: q(0.5), p80: q(0.8), p95: q(0.95), min: v[0], max: v[v.length - 1],
  };
}

export const fmt = (n) => new Intl.NumberFormat("pt-BR").format(Math.round(Number(n) || 0));
export const fmtK = (n) => {
  n = Number(n) || 0;
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2).replace(".", ",") + "kk";
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1).replace(".", ",") + "k";
  return fmt(n);
};

// ---------- Ferramentas (renovação 29/12/2026) ----------

/** Etapas de Pokélog: normal +1/+3/+6=10, shiny +2/+6/+12=20; rota = normal + 1ª shiny. */
export const STAGES = [
  { id: "n1", label: "Normal 1ª", points: 1 }, { id: "n2", label: "Normal 2ª", points: 3 },
  { id: "n3", label: "Normal 3ª", points: 6 }, { id: "s1", label: "Shiny 1ª", points: 2 },
];
export function stageRemaining(done = {}) {
  return STAGES.filter((s) => !done[s.id]).reduce((sum, s) => sum + s.points, 0);
}
export const stageComplete = (done = {}) => STAGES.every((s) => done[s.id]);

/** Held é sequencial, sem revenda e sem pular tier: T4→T6 = preço T5 + T6.
 *  prices = {1:kk,2:kk,...}; preço faltando = null (sem dados, não inventa). */
export function heldCost(fromTier, toTier, prices = {}) {
  const from = clamp(fromTier, 0, 10), to = clamp(toTier, 0, 10);
  if (to <= from) return { cost: 0, missingPrices: [] };
  let cost = 0; const missingPrices = [];
  for (let t = from + 1; t <= to; t++) {
    const p = Number(prices[t]);
    if (Number.isFinite(p) && p > 0) cost += p; else missingPrices.push(t);
  }
  return { cost: missingPrices.length ? null : cost, partial: cost, missingPrices };
}
export const heldTierOf = (label) => {
  const m = String(label || "").match(/T\s*([0-9]+)/i);
  return m ? clamp(+m[1], 0, 10) : 0;
};

/** Estrelar custa Diamonds MAIS kk (os dois). Valores por estrela são do
 *  usuário (estimativa); sem valor = null. */
export function starCost(fromStar, toStar, { diamondsPerStar, kkPerStar } = {}) {
  const n = Math.max(0, clamp(toStar, 0, 10) - clamp(fromStar, 0, 10));
  if (!n) return { stars: 0, diamonds: 0, kk: 0 };
  const d = Number(diamondsPerStar), k = Number(kkPerStar);
  return { stars: n,
    diamonds: Number.isFinite(d) && d > 0 ? n * d : null,
    kk: Number.isFinite(k) && k > 0 ? n * k : null };
}

/** Boost: custo por ponto é do usuário (estimativa). Acima de +70 o método
 *  muda e NÃO temos dados — o cálculo para em +70 e sinaliza. */
export function boostCost(fromBoost, toBoost, kkPerPoint) {
  const from = clamp(fromBoost, 0, 200), to = clamp(toBoost, 0, 200);
  const cappedTo = Math.min(to, 70);
  const points = Math.max(0, cappedTo - Math.min(from, 70));
  const p = Number(kkPerPoint);
  return { points, over70: to > 70 || from > 70,
    kk: points === 0 ? 0 : (Number.isFinite(p) && p > 0 ? points * p : null) };
}

/** Balls: referência da comunidade é max broke por tier (estimativa).
 *  Sem distribuição publicada aqui = não inventamos mediana/p80 da comunidade. */
export function ballPlan(refMax, carry, ballPriceKk) {
  const ref = Math.max(0, Number(refMax) || 0), c = Math.max(0, Number(carry) || 0);
  const price = Number(ballPriceKk);
  return { ref, carry: c,
    pctOfMax: ref && c ? Math.min(999, c / ref * 100) : null,
    costKk: c && Number.isFinite(price) && price > 0 ? c * price : null };
}

/** Sessões: agrupa por hunt (média de balance/h e XP/h). */
export function sessionGroups(sessions = []) {
  const by = new Map();
  for (const s of sessions) {
    const minutes = Number(s.minutes) || 0;
    if (!s.hunt || minutes <= 0) continue;
    const g = by.get(s.hunt) || { hunt: s.hunt, n: 0, minutes: 0, balance: 0, xp: 0 };
    g.n++; g.minutes += minutes; g.balance += Number(s.balance) || 0; g.xp += Number(s.xp) || 0;
    by.set(s.hunt, g);
  }
  return [...by.values()].map((g) => ({ ...g,
    perH: g.balance / (g.minutes / 60), xpH: g.xp / (g.minutes / 60) }))
    .sort((a, b) => b.perH - a.perH);
}

/** Backup: export/import com validação e teto — round-trip testável. */
export function exportBackup(state) {
  return JSON.stringify({ app: "alliancehub", version: 1, state }, null, 2);
}
export function parseBackup(text) {
  if (typeof text !== "string" || text.length > 1_000_000) throw new Error("tamanho");
  const j = JSON.parse(text);
  if (j.app !== "alliancehub" || typeof j.state !== "object" || !j.state || Array.isArray(j.state))
    throw new Error("formato");
  return j.state;
}
