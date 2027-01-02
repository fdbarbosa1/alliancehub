// Regras do PKA (confirmadas no jogo):
// - NÃO existe 4×: teto 2×; fraqueza simples em tipo duplo = 1,5×.
// - A dupla elementagem importa no multiplicador líquido.
// - Exceções: passiva das Fadas (Fairy Aura) e passiva de Dragão batem
//   sempre 2× em qualquer Dragão (Dragão confirmado pelo Flávio, 30/12/2026).
// - Comprar runa GASTA os pontos de Pokélog (saldo, não total acumulado).
// - Dano do dummy já é final com held e sem runa (runa só ao acertar o mob).

export const TYPES = ["Normal","Fogo","Água","Elétrico","Planta","Gelo","Lutador","Veneno","Terra","Voador","Psíquico","Inseto","Pedra","Fantasma","Dragão","Sombrio","Aço","Fada"];

// Filtro por elemento da Tier List: pelo(s) TIPO(s) do Pokémon, simples
// (pedido do Flávio, 29/12/2026 — ex.: Mimikyu aparece em Fantasma e em
// Fada; ★Delcatty em Normal). O elemento que BATE (fighting, moveset)
// continua valendo no resto do site: Meu time, rotações, hunts e trocas.
export function matchesElement(entry, element) {
  if (!element) return true;
  return Array.isArray(entry?.types) && entry.types.includes(element);
}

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
const IMMUNE = { Normal:["Fantasma"], Terra:["Elétrico"], Voador:["Terra"], Fantasma:["Normal","Lutador"], Sombrio:["Psíquico"], Aço:["Veneno"], Fada:["Dragão"] };

/** Multiplicador líquido PKA de `atk` contra defensor com `defTypes`. */
export function multiplier(atk, defTypes, { fairyAura = false } = {}) {
  if (!atk || !defTypes?.length) return 1;
  // Passivas de Fada (Fairy Aura) e de Dragão: sempre 2× em qualquer
  // Dragão, sem exceção pelo 2º tipo (nem Aço/Fada seguram). Só essas duas
  // têm evidência — nenhuma outra passiva assim é presumida.
  if ((atk === "Fada" || atk === "Dragão" || fairyAura) && defTypes.includes("Dragão")) return 2;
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

/** Composição dos lures por formato (índices dos 6 slots/danos). */
export const lureGroups = (format) =>
  format === "2x2x2" ? [[0,1],[2,3],[4,5]] : [[0,1,2],[3,4,5]];

/** Hazard bruto: sempre 6 danos; 3x3 = 3+3, 2x2x2 = 2+2+2; o lure mais fraco manda. */
export function hazard(damages, format, requiredPerLure) {
  const d = [...damages].map((n) => Math.max(0, Number(n) || 0)).slice(0, 6);
  while (d.length < 6) d.push(0);
  const groups = lureGroups(format);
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

/** Dano exigido por lure por nível de Hazard (H0–H17) × runa de Attack
 *  (R0–R5), em k — tabela enviada pelo Flávio em 29/12/2026 (print da
 *  tabela da comunidade). Precisão: 0 até H4, +5/nível a partir do H5.
 *  Dano do dummy já é final com held e sem runa; a runa só baixa o
 *  exigido na tabela. O lure mais fraco manda (3x3 = 3+3, 2x2x2 = 2+2+2). */
export const HAZARD_TABLE = [
  { requiredK: [560, 548, 537, 526, 515, 505], precision: 0 },
  { requiredK: [578, 566, 555, 545, 535, 522], precision: 0 },
  { requiredK: [596, 584, 573, 562, 552, 539], precision: 0 },
  { requiredK: [614, 600, 590, 579, 568, 556], precision: 0 },
  { requiredK: [632, 619, 608, 596, 585, 573], precision: 0 },
  { requiredK: [650, 636, 623, 610, 598, 586], precision: 5 },
  { requiredK: [663, 649, 638, 625, 614, 603], precision: 10 },
  { requiredK: [676, 662, 650, 638, 624, 615], precision: 15 },
  { requiredK: [689, 675, 662, 650, 636, 625], precision: 20 },
  { requiredK: [702, 688, 675, 662, 650, 638], precision: 25 },
  { requiredK: [715, 700, 685, 671, 663, 645], precision: 30 },
  { requiredK: [730, 716, 702, 689, 676, 664], precision: 35 },
  { requiredK: [740, 725, 712, 699, 685, 673], precision: 40 },
  { requiredK: [755, 740, 726, 712, 699, 686], precision: 45 },
  { requiredK: [765, 750, 738, 722, 708, 695], precision: 50 },
  { requiredK: [780, 765, 750, 736, 722, 704], precision: 55 },
  { requiredK: [815, 795, 779, 763, 748, 733], precision: 60 },
  { requiredK: [845, 825, 807, 791, 775, 760], precision: 65 },
];

/** Exigido (número cheio) de um nível de Hazard na runa dada. */
export function hazardRequired(level, rune) {
  const row = HAZARD_TABLE[clamp(level, 0, 17)];
  return row.requiredK[clamp(rune, 0, 5)] * 1000;
}

/** Qual Hazard o lure mais fraco fecha na runa dada — e quanto falta pro
 *  próximo. level = -1 quando não fecha nem o H0 (ex.: 2x2x2 com lure
 *  fraco de 423k: H0/R2 pede 537k — é a realidade do formato, lure de 2
 *  soma menos que lure de 3). */
export function hazardLevelFor(weakest, rune) {
  const r = clamp(rune, 0, 5);
  const weak = Math.max(0, Number(weakest) || 0);
  let level = -1;
  for (let h = 0; h < HAZARD_TABLE.length; h++)
    if (weak >= hazardRequired(h, r)) level = h;
  const nextLevel = level + 1;
  return {
    rune: r, weakest: weak, level,
    required: level >= 0 ? hazardRequired(level, r) : null,
    precision: level >= 0 ? HAZARD_TABLE[level].precision : null,
    next: nextLevel <= 17 ? {
      level: nextLevel,
      required: hazardRequired(nextLevel, r),
      missing: hazardRequired(nextLevel, r) - weak,
      precision: HAZARD_TABLE[nextLevel].precision,
    } : null,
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
  if (Math.abs(n) >= 1e6)
    return (n / 1e6).toFixed(2).replace(/\.?0+$/, "").replace(".", ",") + "kk";
  if (Math.abs(n) >= 1e3)
    return (n / 1e3).toFixed(1).replace(/\.0$/, "").replace(".", ",") + "k";
  return fmt(n);
};

/**
 * Unidades do site inteiro (pedido do Flávio, 29/12/2026):
 * 1k = 1.000 · 1kk = 1.000.000 — nos danos E nos valores dos itens.
 *
 * Dano digitado do jeito que o jogador escreve: "213" (base k!), "213k",
 * "213000", "213.000" (milhar pt-BR), "214,3k", "1,28kk" — tudo vira
 * número cheio. Número puro abaixo de 10.000 é lido em k (213 = 213k):
 * dano de dummy real de time que caça SR+ é de dezenas/centenas de k, e
 * foi assim que o estado salvo misturou 213 com 213000 (print 29/12/2026:
 * Lure 1 = 442,2k, Lure 2 = 643 "mais fraco"). Quem quiser dano cheio
 * pequeno digita com separador ("5.000" = 5000) ou o número completo.
 */
export function parseDamage(v) {
  if (typeof v === "number") return migrateDamage(v);
  let s = String(v ?? "").trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return 0;
  let mult = 1, suffixed = false;
  if (s.endsWith("kk")) { mult = 1e6; suffixed = true; s = s.slice(0, -2); }
  else if (s.endsWith("k")) { mult = 1e3; suffixed = true; s = s.slice(0, -1); }
  const thousands = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s);
  if (thousands) s = s.replace(/\./g, ""); // milhar pt-BR = número cheio
  s = s.replace(",", ".");
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (!suffixed && !thousands && n < 10000) mult = 1e3; // base k: 213 = 213k
  return Math.round(n * mult);
}

/**
 * Migração do dano JÁ SALVO (estado antigo misturava milhares com número
 * cheio): 0 < dano < 10.000 foi digitado em k (213 → 213.000; 214,3 do
 * bug do "214.300" → 214.300). Número cheio (>= 10.000) fica como está.
 * Vale pra slot do time, dano exigido e cenários do Hazard bruto.
 */
export function migrateDamage(v) {
  if (typeof v === "string") return parseDamage(v);
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n < 10000 ? n * 1e3 : n);
}

/**
 * Preço/valor de item: a unidade interna continua kk (30 = 30kk, como
 * sempre foi salvo — nada muda no estado), mas a ENTRADA aceita tudo sem
 * ambiguidade: "30" / "30kk" = 30kk · "30000k" = 30kk · "30.000.000" /
 * "30000000" (número cheio, >= 100.000) = 30kk · "0,47" / "470k" = 0,47kk.
 * Vazio/inválido = null (campo vazio continua vazio, ex.: preço de
 * referência da calculadora de boost).
 */
export function parseKk(v) {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  let s = String(v ?? "").trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return null;
  let div = 1, suffixed = false;
  if (s.endsWith("kk")) { suffixed = true; s = s.slice(0, -2); }
  else if (s.endsWith("k")) { div = 1e3; suffixed = true; s = s.slice(0, -1); }
  const thousands = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s);
  if (thousands) s = s.replace(/\./g, "");
  s = s.replace(",", ".");
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (!suffixed && (thousands || n >= 100000)) return n / 1e6; // número cheio
  return n / div;
}

/** Valor em kk exibido sempre em k/kk: 30 → "30kk", 0,47 → "470k",
 *  0,01 → "10k", 184,5 → "184,5kk". Nunca número puro misturado. */
export function fmtKk(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return "sem dados";
  const n = Number(v);
  const trim = (x, dec) => x.toFixed(dec).replace(/\.?0+$/, "").replace(".", ",");
  if (Math.abs(n) >= 1) return trim(n, 2) + "kk";
  if (n === 0) return "0kk";
  return trim(n * 1e3, 1) + "k";
}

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
export function starCost(fromStar, toStar, { diamondsPerStar, kkPerStar, diamondPriceKk } = {}) {
  const n = Math.max(0, clamp(toStar, 0, 10) - clamp(fromStar, 0, 10));
  if (!n) return { stars: 0, diamonds: 0, kk: 0, kkTotal: 0 };
  const d = Number(diamondsPerStar), k = Number(kkPerStar), dp = Number(diamondPriceKk);
  const diamonds = Number.isFinite(d) && d > 0 ? n * d : null;
  const kk = Number.isFinite(k) && k > 0 ? n * k : null;
  // Total em kk só quando os dois lados têm preço (Diamonds convertidos
  // pelo preço do Diamond do servidor — estimativa, como o resto).
  const kkTotal = kk !== null && diamonds !== null && Number.isFinite(dp) && dp > 0
    ? kk + diamonds * dp : null;
  return { stars: n, diamonds, kk, kkTotal };
}

/** Calculadora de estrelas (base Star Lab do PKA Tools, conferido
 *  29/12/2026; números da wiki citada lá — estimativa da comunidade).
 *  Só T3/T2/T1/SR/UR/Legendary; teto 5. Cada ascensão k→k+1 consome 1
 *  Pokémon idêntico (mesma espécie/tier/estrela), sucesso 100%, e custa
 *  (k+1)× a base do tier em Diamonds MAIS kk (os dois). Pagando em Gold:
 *  metade dos Diamonds e o dobro de kk. Pirâmide: subir de `from` a `to`
 *  pede 2^(to-from)-1 cópias/ascensões (sacrifícios no nível inicial). */
export const STAR_TIERS = {
  "T3": { diamonds: 4, kk: 1, dmgPct: 2 },
  "T2": { diamonds: 6, kk: 1.5, dmgPct: 4 },
  "T1": { diamonds: 12, kk: 3, dmgPct: 6 },
  "Super Rare": { diamonds: 16, kk: 4, dmgPct: 8 },
  "Ultra Rare": { diamonds: 24, kk: 6, dmgPct: 10 },
  "Legendary": { diamonds: 48, kk: 12, dmgPct: 15 },
};
export function starPlan(tier, fromStar, toStar, { pay = "diamond", diamondPriceKk, copyKk } = {}) {
  const base = STAR_TIERS[tier];
  const from = clamp(fromStar, 0, 5), to = clamp(toStar, 0, 5);
  if (!base) return { supported: false, tier, from, to, steps: [], diamonds: null,
    kk: null, copies: null, ascensions: null, dmgPct: null, kkTotal: null };
  const gold = pay === "gold";
  const steps = [];
  for (let k = from; k < to; k++) {
    const ascensions = 2 ** (to - 1 - k);
    steps.push({ from: k, to: k + 1, ascensions,
      diamonds: ascensions * (k + 1) * base.diamonds * (gold ? 0.5 : 1),
      kk: ascensions * (k + 1) * base.kk * (gold ? 2 : 1),
      dmgPct: base.dmgPct });
  }
  const sum = (f) => steps.reduce((a, x) => a + f(x), 0);
  const diamonds = sum((x) => x.diamonds), kk = sum((x) => x.kk);
  const copies = sum((x) => x.ascensions);
  const dp = Number(diamondPriceKk), cp = Number(copyKk);
  const copiesKk = copies && Number.isFinite(cp) && cp > 0 ? copies * cp : null;
  const kkTotal = to <= from ? 0
    : Number.isFinite(dp) && dp > 0 ? kk + diamonds * dp + (copiesKk || 0) : null;
  return { supported: true, tier, from, to, pay: gold ? "gold" : "diamond", steps,
    diamonds, kk, copies, ascensions: copies, copiesKk,
    dmgPct: Math.max(0, to - from) * base.dmgPct, dmgPerStar: base.dmgPct, kkTotal };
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

/** Sessões: agrupa por hunt (média de balance/h e XP/h + totais).
 *  Dano antigo pode não existir: soma só o conhecido e conta quantas
 *  sessões trouxeram o dado, pra tela não fingir total completo. */
export function sessionGroups(sessions = []) {
  const by = new Map();
  for (const s of sessions) {
    const minutes = Number(s.minutes) || 0;
    if (!s.hunt || minutes <= 0) continue;
    const g = by.get(s.hunt) || { hunt: s.hunt, n: 0, minutes: 0, balance: 0,
      xp: 0, kills: 0, damage: 0, damageSessions: 0 };
    g.n++; g.minutes += minutes; g.balance += Number(s.balance) || 0;
    g.xp += Number(s.xp) || 0; g.kills += Number(s.kills) || 0;
    if (s.damage != null && Number.isFinite(Number(s.damage))) {
      g.damage += Number(s.damage); g.damageSessions++;
    }
    by.set(s.hunt, g);
  }
  return [...by.values()].map((g) => ({ ...g,
    perH: g.balance / (g.minutes / 60), xpH: g.xp / (g.minutes / 60) }))
    .sort((a, b) => b.perH - a.perH);
}

/**
 * Hunt Analyzer: lê o JSON exportado do jogo e preenche TUDO sozinho —
 * o jogador cola e só confere/salva, nunca redigita o que já veio
 * (reclamação do Flávio, 30/12/2026). Formatos aceitos: o aninhado
 * real (meta/summary/rates/loot/damage.creatures[]), chaves com
 * espaço/maiúscula ("Session length", "Balance", "XP Gain",
 * "Killed Monsters") e valores em texto ("01:30h", "1,234,567").
 * A leitura normaliza chave (sem acento/espaço/caixa), varre objetos
 * aninhados e aceita número, texto com milhar, k/kk e sinal.
 * Balance ausente = loot − gastos; nome da hunt ausente = monstro
 * mais morto. Campo que o JSON não traz volta null (manual opcional).
 */
const normKey = (k) => String(k).normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/[^a-z0-9]/g, "");

export function parseAnalyzerNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v ?? "").trim().toLowerCase()
    .replace(/[$€]|gp|gold|coins?/g, "").replace(/\s+/g, "");
  if (!s) return null;
  let mult = 1;
  if (s.endsWith("kk")) { mult = 1e6; s = s.slice(0, -2); }
  else if (s.endsWith("k")) { mult = 1e3; s = s.slice(0, -1); }
  if (/^[+-]?\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, ""); // milhar
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n * mult : null;
}

/** Balance/XP digitado ou vindo do JSON já formatado: aceita sinal
 *  (balance pode ser negativo), k/kk, milhar; puro pequeno = base k,
 *  igual ao resto do site ("2" = 2k, placeholder mostra "2kk"). */
export function parseSessionValue(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const s = String(v ?? "").trim();
  const n = parseAnalyzerNumber(s);
  if (n === null) return 0;
  if (!/[k.,]/i.test(s) && Math.abs(n) > 0 && Math.abs(n) < 10000) return n * 1e3;
  return n;
}

function parseAnalyzerMinutes(v, key) {
  if (typeof v === "number" && Number.isFinite(v) && v > 0)
    return /sec|seg/.test(key) || v > 10080 ? v / 60 : v;
  const s = String(v ?? "").trim().toLowerCase();
  let m = s.match(/(\d+)\s*h(?:\s*(\d+)\s*m?)?/);           // 1h30m, 01:30h abaixo
  if (m && s.includes("h") && !s.includes(":")) return +m[1] * 60 + (+(m[2] || 0));
  m = s.match(/(\d+):(\d{2})(?::(\d{2}))?\s*h?/);            // 01:30h, 01:30:00
  if (m) return +m[1] * 60 + +m[2] + (+(m[3] || 0)) / 60;
  m = s.match(/(\d+(?:[.,]\d+)?)\s*(?:min|m\b)/);            // 90 min
  if (m) return parseFloat(m[1].replace(",", "."));
  const n = parseAnalyzerNumber(s);
  return n && n > 0 ? (/sec|seg/.test(key) || n > 10080 ? n / 60 : n) : null;
}

export function parseHuntAnalyzer(input) {
  let j = input;
  if (typeof input === "string") {
    const t = input.trim().replace(/^```(?:json)?|```$/g, "").trim();
    if (!t) return null;
    try { j = JSON.parse(t); }
    catch {
      const a = t.indexOf("{"), b = t.lastIndexOf("}");
      if (a < 0 || b <= a) return null;
      try { j = JSON.parse(t.slice(a, b + 1)); } catch { return null; }
    }
  }
  if (!j || typeof j !== "object") return null;
  // Achata objetos aninhados; primeira ocorrência da chave manda.
  const flat = new Map();
  const walk = (o, depth) => {
    if (!o || typeof o !== "object" || depth > 4) return;
    for (const [k, v] of Object.entries(o)) {
      const nk = normKey(k);
      if (!flat.has(nk)) flat.set(nk, v);
      if (v && typeof v === "object" && !Array.isArray(v)) walk(v, depth + 1);
    }
  };
  walk(j, 0);
  const pick = (...keys) => {
    for (const k of keys) if (flat.has(k)) return [k, flat.get(k)];
    return [null, undefined];
  };
  const num = (...keys) => {
    const [, v] = pick(...keys);
    return v === undefined ? null : parseAnalyzerNumber(v);
  };
  // Kills: total explícito (damage.totalCreaturesKilled) manda; a
  // lista [{creatureName,kills}] / [{Count,Name}] ou mapa nome→qtd
  // dá a soma e o monstro mais morto (nome da hunt).
  let kills = num("totalcreatureskilled", "totalkills", "killedcount",
    "totalmonsterskilled");
  let topKill = "";
  const [, killRaw] = pick("killedmonsters", "monsterskilled",
    "creatureskilled", "monstrosmortos", "abates", "creatures", "monsters",
    "kills");
  const killEntries = Array.isArray(killRaw) ? killRaw.map((e) => {
    if (!e || typeof e !== "object") return null;
    const m = new Map(Object.entries(e).map(([k, v]) => [normKey(k), v]));
    const name = m.get("creaturename") ?? m.get("name") ?? m.get("creature") ??
      m.get("monstername") ?? m.get("monster") ?? m.get("nome");
    const count = parseAnalyzerNumber(m.get("kills") ?? m.get("count") ??
      m.get("qty") ?? m.get("quantidade") ?? m.get("amount"));
    return name && count ? [String(name), count] : null;
  }).filter(Boolean)
    : killRaw && typeof killRaw === "object"
      ? Object.entries(killRaw).map(([n, c]) => [n, parseAnalyzerNumber(c)])
          .filter(([, c]) => c)
      : [];
  if (killEntries.length) {
    if (kills === null) kills = killEntries.reduce((a, [, c]) => a + c, 0);
    topKill = killEntries.sort((a, b) => b[1] - a[1])[0][0];
  } else if (kills === null && typeof killRaw === "number") {
    kills = parseAnalyzerNumber(killRaw);
  }
  const [minKey, minRaw] = pick("sessionlength", "durationseconds",
    "durationsec", "durationmin", "durationminutes",
    "minutes", "minutos", "duration", "duracao", "sessiontime", "elapsed",
    "tempo", "time", "seconds", "segundos");
  const minutes = minRaw === undefined ? null : parseAnalyzerMinutes(minRaw, minKey);
  const loot = num("totallootgp", "totalloot", "lootvalue", "lootgp", "loot");
  const supplies = num("totalsupplies", "supplies", "supply", "totalspent",
    "spent", "gastos", "expenses", "custo", "suppliescost");
  let balance = num("balance", "saldo", "netprofit", "profit", "lucro", "balancegp");
  if (balance === null && loot !== null) balance = loot - (supplies || 0);
  // XP total (summary.totalExperience), nunca XP/h (rates.xpPerHour
  // fica fora dos apelidos de propósito).
  const xp = num("totalexperience", "xpgain", "totalxp", "xptotal",
    "experiencegain", "expgain", "totalexp", "xp", "experience",
    "experiencia", "exp", "rawxpgain", "rawxp");
  // Dano total da sessão (summary.totalDamage). Nunca dano/h, dano
  // recebido ou dano por kill — são chaves diferentes de propósito.
  let damage = num("totaldamage", "totaldamagedealt", "damagedealt",
    "damageinflicted", "danototal", "damage", "dano");
  if (damage === null && Array.isArray(killRaw)) {
    const parts = killRaw.map((e) => {
      if (!e || typeof e !== "object") return null;
      const m = new Map(Object.entries(e).map(([k, v]) => [normKey(k), v]));
      return parseAnalyzerNumber(m.get("totaldamage") ?? m.get("damagedealt") ??
        m.get("damage"));
    }).filter((v) => v !== null);
    if (parts.length) damage = parts.reduce((a, v) => a + v, 0);
  }
  const [, huntRaw] = pick("huntname", "hunt", "spotname", "spot", "local",
    "pokemon", "creature", "nomehunt");
  const hunt = String(huntRaw || topKill || "").trim().slice(0, 60);
  const [, dateRaw] = pick("sessiondata", "sessionstart", "date", "data",
    "start", "inicio", "startedat", "exportedat");
  const dateMatch = String(dateRaw ?? "").match(/(\d{4})-(\d{2})-(\d{2})/) ||
    String(dateRaw ?? "").match(/(\d{2})\/(\d{2})\/(\d{4})/);
  // meta.sessionStart vem em epoch (segundos; aceita ms também).
  const epoch = typeof dateRaw === "number" && dateRaw > 1e9
    ? new Date(dateRaw > 1e12 ? dateRaw : dateRaw * 1000) : null;
  const date = epoch && !Number.isNaN(epoch.getTime())
    ? `${epoch.getFullYear()}-${String(epoch.getMonth() + 1).padStart(2, "0")}-${String(epoch.getDate()).padStart(2, "0")}`
    : !dateMatch ? ""
    : dateMatch[1].length === 4 ? `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`
    : `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
  const out = { hunt, minutes: minutes ? Math.round(minutes * 10) / 10 : null,
    balance, xp, kills, loot, supplies, damage, date };
  const found = Object.entries(out).filter(([, v]) => v !== null && v !== "")
    .map(([k]) => k);
  return found.length ? { ...out, found } : null;
}

/** Meu time: resumo dos danos (dummy já é final com held, sem runa —
 *  held nunca soma de novo). Slot vazio/sem dano conta 0 e é sinalizado. */
export function teamDamageSummary(damages = []) {
  const d = Array.from({ length: 6 }, (_, i) => Math.max(0, Number(damages[i]) || 0));
  const filled = d.filter((v) => v > 0);
  return {
    damages: d,
    total: d.reduce((a, b) => a + b, 0),
    filledCount: filled.length,
    missingDamage: d.map((v, i) => (v > 0 ? -1 : i)).filter((i) => i >= 0),
    weakestIndex: filled.length ? d.indexOf(Math.min(...filled)) : -1,
    strongestIndex: filled.length ? d.indexOf(Math.max(...filled)) : -1,
  };
}

/** Melhorias futuras: opções com custo em kk entram no ranking (menor
 *  primeiro, melhor em destaque); sem preço = "sem dados", fora do veredito
 *  (nunca inventamos custo). */
export function rankOptions(options = []) {
  const priced = options.filter((o) => o && Number.isFinite(o.kk)).sort((a, b) => a.kk - b.kk);
  const unpriced = options.filter((o) => !o || !Number.isFinite(o.kk));
  return { ranked: priced, best: priced[0] || null, unpriced };
}

/** Troca: balls de referência × preço da ball (estimativa); sem preço = null. */
export function swapCostKk(ballsRef, ballPriceKk) {
  const balls = Number(ballsRef), price = Number(ballPriceKk);
  return balls > 0 && Number.isFinite(price) && price > 0 ? balls * price : null;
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

// ---------- Rotações por elemento + melhorias ligadas à rotação ----------

/** Tipos que o elemento bate 2× (tipo simples). Fada: Lutador, Dragão,
 *  Sombrio; Dragão: Dragão. Pelas passivas, Fada e Dragão batem 2× em
 *  todo Dragão mesmo com 2º tipo. */
export function typesHitBy(element) {
  return TYPES.filter((t) => multiplier(element, [t]) === 2);
}

const entryLabel = (e) => e.label || (e.variant === "shiny" ? "★" + e.name : e.name);
const tierRank = (e, tierOrder) => {
  if (e.tier) return tierOrder.indexOf(e.tier);
  // Mega sem tier confirmado entra logo depois do T1, marcado sem dados —
  // nunca inventamos tier pra ela.
  if (e.variant === "mega") return tierOrder.indexOf("T1") + 0.5;
  return 99;
};

/** Hunts SR+ pela MÉDIA do time inteiro (pedido do Flávio, 30/12/2026):
 *  em vez de olhar cada elemento separado, cada alvo recebe o multiplicador
 *  de cada membro (elemento que bate + passivas) e a média simples dos que
 *  estão no time. Assim um time misto Fada/Gelo/Dragão aparece caçando
 *  Dragão como um todo. O dano do dummy entra como detalhe ponderado
 *  (média ponderada e dano efetivo), sem mudar o critério principal. */
export function teamHuntAverages(catalog, members = [],
  { srPlus = [], tierOrder = [], limit = 8, minAverage = 1 } = {}) {
  const team = (members || []).map((m) => {
    const entry = m?.entry || m;
    return { entry, element: entry?.fighting || null,
      fairyAura: !!entry?.fairyAura,
      damage: Math.max(0, Number(m?.damage ?? m?.slot?.damage) || 0) };
  }).filter((m) => m.entry && m.element);
  if (!team.length) return [];
  return (catalog || [])
    .filter((e) => e.variant === "shiny" && srPlus.includes(e.tier) && e.types?.length)
    .map((e) => {
      const memberMults = team.map((m) => {
        const mult = multiplier(m.element, e.types, { fairyAura: m.fairyAura });
        return { entry: m.entry, element: m.element, mult, damage: m.damage,
          effectiveDamage: m.damage ? m.damage * mult : null };
      });
      const average = memberMults.reduce((s, m) => s + m.mult, 0) / memberMults.length;
      const known = memberMults.filter((m) => m.damage > 0);
      const damageTotal = known.reduce((s, m) => s + m.damage, 0);
      const effectiveDamage = known.reduce((s, m) => s + m.effectiveDamage, 0);
      return { e, mult: average, average, memberMults,
        weightedAverage: damageTotal ? effectiveDamage / damageTotal : null,
        effectiveDamage: known.length ? effectiveDamage : null,
        knownDamageCount: known.length,
        weakestMult: Math.min(...memberMults.map((m) => m.mult)),
        pullDown: memberMults.filter((m) => m.mult < average - 1e-9) };
    })
    .filter((h) => h.average > minAverage)
    .sort((a, b) => b.average - a.average
      || (b.weightedAverage || 0) - (a.weightedAverage || 0)
      || tierRank(a.e, tierOrder) - tierRank(b.e, tierOrder)
      || entryLabel(a.e).localeCompare(entryLabel(b.e)))
    .slice(0, limit);
}

/** Time ideal da rotação do elemento, montado da tier list atual (926):
 *  melhores shiny/Mega que BATEM o elemento (fighting, ex.: ★Delcatty =
 *  Fada; ★Smeargle elemental = T1), 1 por espécie, máx. 6. Ultimate fora
 *  (indisponível). É referência derivada dos dados, não lista inventada. */
export function rotationTeam(catalog, element, tierOrder) {
  const pool = catalog
    .filter((e) => e.fighting === element && (e.variant === "shiny" || e.variant === "mega"))
    .sort((a, b) => tierRank(a, tierOrder) - tierRank(b, tierOrder)
      || Number(b.fairyAura || false) - Number(a.fairyAura || false)
      || entryLabel(a).localeCompare(entryLabel(b)));
  const seen = new Set(), team = [];
  for (const e of pool) {
    if (seen.has(e.dex)) continue;
    seen.add(e.dex); team.push(e);
    if (team.length === 6) break;
  }
  return team;
}

/** Candidatos a troca vindos da rotação do elemento: quem falta do time
 *  ideal, ★Smeargle elemental, Mega do elemento e shiny SR+ do elemento.
 *  Cada um com o motivo — a recomendação nasce da rotação, não solta. */
export function swapCandidates(catalog, element, teamLabels, tierOrder, srPlus) {
  const ideal = rotationTeam(catalog, element, tierOrder);
  const idealLabels = new Set(ideal.map(entryLabel));
  const byLabel = new Map();
  const add = (e, reason) => {
    const label = entryLabel(e);
    if (teamLabels.has(label)) return;
    const cur = byLabel.get(label) || { entry: e, reasons: [] };
    if (!cur.reasons.includes(reason)) cur.reasons.push(reason);
    byLabel.set(label, cur);
  };
  for (const e of ideal) add(e, "rotação ideal de " + element);
  for (const e of catalog) {
    if (e.fighting !== element) continue;
    if (e.label === "★Smeargle " + element) add(e, "Smeargle elemental T1");
    else if (e.variant === "mega") add(e, "Mega de " + element);
    else if (e.variant === "shiny" && srPlus.includes(e.tier)) add(e, "shiny " + e.tier);
  }
  return [...byLabel.values()]
    .sort((a, b) => Number(idealLabels.has(entryLabel(b.entry))) - Number(idealLabels.has(entryLabel(a.entry)))
      || tierRank(a.entry, tierOrder) - tierRank(b.entry, tierOrder)
      || entryLabel(a.entry).localeCompare(entryLabel(b.entry)));
}

/** Rotações em 3 camadas (inspirado no pkatools.com.br/rotacoes,
 *  conferido 02/01/2027; composição derivada da NOSSA base — elemento
 *  que bate pelo moveset e tier confirmado, sem inventar tier):
 *  - inicial: pool de núcleo maior que 6 (T1/T2, 1 por espécie, shiny
 *    antes do normal no mesmo tier; completa com T3 se o pool é curto);
 *  - opções: trocas do mesmo nível que sobraram (T1/T2/T3);
 *  - melhorias: shiny SR+ do elemento + ★Smeargle elemental + Megas do
 *    elemento (Mega sem tier confirmado vai marcada "sem dados").
 *  Ultimate fora (indisponível). O time ideal de 6 (rotationTeam) e o
 *  Meu time continuam com a mesma regra de sempre. */
export function rotationLayers(catalog, element, tierOrder, srPlus) {
  const byStrength = (a, b) => tierRank(a, tierOrder) - tierRank(b, tierOrder)
    || (a.variant === "shiny" ? 0 : 1) - (b.variant === "shiny" ? 0 : 1)
    || entryLabel(a).localeCompare(entryLabel(b));
  const isSmeargle = (e) => e.label === "★Smeargle " + element;
  const core = catalog
    .filter((e) => e.fighting === element && !isSmeargle(e)
      && ((["shiny", "normal"].includes(e.variant) && ["T1", "T2", "T3"].includes(e.tier))
        || (e.variant === "mega" && ["T1", "T2"].includes(e.tier))))
    .sort(byStrength);
  const seen = new Set(), unique = [];
  for (const e of core) {
    if (seen.has(e.dex)) continue;
    seen.add(e.dex); unique.push(e);
  }
  const strong = unique.filter((e) => e.tier !== "T3");
  const initial = strong.slice(0, 9);
  if (initial.length < 7)
    initial.push(...unique.filter((e) => e.tier === "T3").slice(0, 7 - initial.length));
  const initialLabels = new Set(initial.map(entryLabel));
  const options = unique.filter((e) => !initialLabels.has(entryLabel(e))).slice(0, 8);
  const improvements = catalog
    .filter((e) => e.fighting === element
      && ((e.variant === "shiny" && srPlus.includes(e.tier)) || isSmeargle(e)
        || (e.variant === "mega" && !["T1", "T2"].includes(e.tier))))
    .sort((a, b) => Number(isSmeargle(b)) - Number(isSmeargle(a)) || byStrength(a, b));
  return { initial, options, improvements, poolCount: unique.length };
}

/** Próximo upgrade da rotação: o ★Smeargle elemental primeiro (T1 com
 *  cooldown de SR, referência da comunidade), depois o SR+ mais barato
 *  de tier que a pessoa ainda não tem nem está no time. Mega sem tier
 *  confirmado não vira recomendação. Tudo marcado = null. */
export function nextUpgrade(layers, ownedLabels = new Set(), teamLabels = new Set()) {
  const has = (e) => ownedLabels.has(entryLabel(e)) || teamLabels.has(entryLabel(e));
  const smeargle = layers.improvements.find((e) => e.label?.startsWith("★Smeargle"));
  if (smeargle && !has(smeargle)) return smeargle;
  return [...layers.improvements].reverse()
    .find((e) => e.tier && !e.label?.startsWith("★Smeargle") && !has(e)) || null;
}

/** Progresso do pool inicial: "tenho esse" marcado OU já no time. */
export function rotationProgress(initial, ownedLabels = new Set(), teamLabels = new Set()) {
  const have = initial.filter((e) =>
    ownedLabels.has(entryLabel(e)) || teamLabels.has(entryLabel(e))).length;
  return { have, total: initial.length, missing: initial.length - have };
}

/** Onde usar: alvos shiny SR+ que apanham líquido 2× do elemento,
 *  ordenados por tier. Kill/h/região só onde há fonte (data.js:
 *  HUNT_REF); fora disso é "sem dados", nunca inventado. */
export function rotationHunts(catalog, element, srPlus, tierOrder, limit = 3) {
  return catalog
    .filter((e) => e.variant === "shiny" && srPlus.includes(e.tier) && e.types?.length
      && multiplier(element, e.types) === 2)
    .sort((a, b) => tierRank(a, tierOrder) - tierRank(b, tierOrder)
      || entryLabel(a).localeCompare(entryLabel(b)))
    .slice(0, limit)
    .map((e) => ({ e, mult: 2 }));
}

/** DPS alvo por papel × tier (lvl 150, sem bônus de ATK) — referência
 *  da comunidade (pkatools.com.br/rotacoes, conferido 02/01/2027;
 *  página atualizada em 29/10/2026). É orientação rotulada, não regra
 *  do jogo: papel sem fonte não ganha selo (data.js: ROLE_OF). */
export const DPS_TARGETS = {
  "Finalizador": { T3: 40, T2: 50 },
  "Hard CC": { T3: 35, T2: 45, T1: 54, "Super Rare": 60, "Ultra Rare": 70, Legendary: 80, Mythic: 90 },
  "Off Tanker": { T3: 30, T2: 40, T1: 50, "Super Rare": 55, "Ultra Rare": 65, Legendary: 75, Mythic: 80 },
  "Tanker": { T3: 30, T2: 30, T1: 32, "Super Rare": 32, "Ultra Rare": 34, Legendary: 35, Mythic: 35 },
};
export const dpsTarget = (role, tier) => DPS_TARGETS[role]?.[tier] ?? null;

/** Próximos passos automáticos de melhoria de um membro, comparáveis entre
 *  si: held +1 tier (sequencial), estrela +1 (Diamonds + kk), boost +10
 *  (para em +70). Custo sem preço = null (sem dados). Ganho de dano NÃO é
 *  inventado — quem confirma é o dummy depois. */
export function nextSteps(slot, prices = {}, tier = null) {
  const heldPrices = {}; for (let t = 1; t <= 6; t++) heldPrices[t] = prices["heldT" + t];
  const curHeld = heldTierOf(slot.held), curStar = clamp(slot.star, 0, 5), curBoost = clamp(slot.boost, 0, 200);
  const steps = [];
  if (curHeld < 6) {
    const h = heldCost(curHeld, curHeld + 1, heldPrices);
    steps.push({ kind: "held", label: `Held T${curHeld} → T${curHeld + 1}`, kk: h.cost,
      detail: h.missingPrices.length ? `falta preço T${h.missingPrices.join(", T")}` : "sequencial, sem revenda" });
  }
  if (curStar < 5) {
    const plan = starPlan(tier, curStar, curStar + 1, { diamondPriceKk: prices.diamond });
    if (plan.supported) {
      steps.push({ kind: "estrela", label: `Estrela ${curStar} → ${curStar + 1}`, kk: plan.kkTotal,
        detail: `${plan.diamonds} Diamonds + ${fmtKk(plan.kk)} · ${plan.copies} cópia(s) · +${plan.dmgPct}% dano (estimativa)` });
    } else {
      const s = starCost(curStar, curStar + 1, { diamondsPerStar: prices.starDiamonds,
        kkPerStar: prices.starKk, diamondPriceKk: prices.diamond });
      steps.push({ kind: "estrela", label: `Estrela ${curStar} → ${curStar + 1}`, kk: s.kkTotal,
        detail: s.diamonds === null ? "tier sem dados de estrela" : `${s.diamonds} Diamonds + ${fmtKk(s.kk)}` });
    }
  }
  if (curBoost < 70) {
    const to = Math.min(70, curBoost + 10);
    const b = boostCost(curBoost, to, prices.boostKk);
    steps.push({ kind: "boost", label: `Boost +${curBoost} → +${to}`, kk: b.kk,
      detail: b.kk === null ? "sem dados de custo por ponto" : `${b.points} pontos` });
  } else {
    steps.push({ kind: "boost", label: `Boost +${curBoost} (acima de +70)`, kk: null,
      detail: "método muda — custo/chance sem dados" });
  }
  return steps;
}

// ---------- Calculadora de boost (própria, 29/12/2026) ----------
// Faixas até +50: método da wiki oficial; chances médias/máximas de pedras
// fabricadas e preços de referência são da comunidade (PKA Tools,
// pkatools.com.br/boost/calculadora, conferido 29/12/2026) — estimativa,
// preços editáveis. +50→+70: modelo da comunidade, stone direta 1% sobe /
// 1% regride / 98% mantém, checkpoints +50/+60 (divergência exposta na
// tela). Acima de +70: sem dados (não importamos explicação não oficial).
export const BOOST_BANDS = [
  { from: 16, to: 20, stone: "Enhanced", chance: 20, meanStones: 11.8, maxStones: 36, defaultPrice: 0.55 },
  { from: 20, to: 25, stone: "Potent", chance: 18, meanStones: 15.4, maxStones: 50, defaultPrice: 0.72 },
  { from: 25, to: 30, stone: "Advanced", chance: 15, meanStones: 16.4, maxStones: 50, defaultPrice: 0.93 },
  { from: 30, to: 35, stone: "Fortified", chance: 12, meanStones: 17.5, maxStones: 50, defaultPrice: 1.17 },
  { from: 35, to: 40, stone: "Supreme", chance: 10, meanStones: 18.3, maxStones: 50, defaultPrice: 1.31 },
  { from: 40, to: 45, stone: "Celestial", chance: 8, meanStones: 19.2, maxStones: 55, defaultPrice: 1.53 },
  { from: 45, to: 50, stone: "Mystic", chance: 5, meanStones: 20.6, maxStones: 55, defaultPrice: 1.79 },
];
export const BOOST_EARLY = { to: 16, flatKk: 5 }; // +0→+16: estimativa inicial; qtd. de pedras desconhecida
export const BOOST_DIRECT_DEFAULT_PRICE = 0.01; // kk por stone direta (referência comunidade)

/** Stone direta +50→+70: distribuição exata do modelo 1%/1%/98% com
 *  checkpoints +50/+60 (cadeia de Markov). Média 50→60 ≈ 5.500 stones,
 *  batendo com a referência da comunidade. Memoizado por faixa/reserva. */
const _directMemo = new Map();
export function directBoostStats(fromBoost, toBoost, reserve = null) {
  const from = clamp(fromBoost, 50, 70), to = clamp(toBoost, 50, 70);
  if (to <= from) return null;
  const key = `${from}:${to}:${reserve ?? ""}`;
  if (_directMemo.has(key)) return _directMemo.get(key);
  const floor = from >= 60 ? 60 : 50, n = to - floor;
  let dist = new Float64Array(n); dist[from - floor] = 1;
  let cdf = 0, mean = 0, chance = null; const pct = {};
  for (let t = 1; t <= 600000; t++) {
    const nd = new Float64Array(n); let absorbed = 0;
    for (let i = 0; i < n; i++) {
      const p = dist[i]; if (!p) continue;
      const lvl = floor + i;
      nd[i] += p * 0.98;
      if (lvl + 1 === to) absorbed += p * 0.01; else nd[i + 1] += p * 0.01;
      nd[Math.max(lvl >= 60 ? 60 : 50, lvl - 1) - floor] += p * 0.01;
    }
    cdf += absorbed; mean += t * absorbed;
    for (const q of [0.1, 0.5, 0.9]) if (pct[q] === undefined && cdf >= q) pct[q] = t;
    if (reserve !== null && t === reserve) chance = cdf;
    dist = nd;
    if (cdf > 0.9995 && (reserve === null || t >= reserve)) break;
  }
  if (reserve !== null && chance === null) chance = reserve <= 0 ? 0 : cdf;
  const out = { mean, p10: pct[0.1], p50: pct[0.5], p90: pct[0.9], chance };
  _directMemo.set(key, out);
  return out;
}

/** Plano de boost atual → alvo. prices = { earlyKk, directKk,
 *  bandKk: {Enhanced: kk, ...} } — vazio usa a referência da comunidade.
 *  Faixa parcial escala proporcional (estimativa). Acima de +70 para e
 *  sinaliza over70 (custo/chance sem dados). */
export function boostPlan(fromBoost, toBoost, prices = {}) {
  const from = clamp(fromBoost, 0, 200), toRaw = clamp(toBoost, 0, 200);
  const to = Math.min(toRaw, 70), over70 = toRaw > 70 || from > 70;
  const price = (v, dflt) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : dflt; };
  const segments = [];
  if (to > from && from < BOOST_EARLY.to) {
    const segTo = Math.min(to, BOOST_EARLY.to), pts = segTo - from;
    const cost = price(prices.earlyKk, BOOST_EARLY.flatKk) * pts / BOOST_EARLY.to;
    segments.push({ from, to: segTo, label: "início", stone: null, source: "estimativa",
      chance: null, stonesMean: null, stonesMin: null, stonesMax: null,
      costMean: cost, costMin: cost, costMax: cost });
  }
  for (const b of BOOST_BANDS) {
    const segFrom = Math.max(from, b.from), segTo = Math.min(to, b.to);
    if (segTo <= segFrom) continue;
    const frac = (segTo - segFrom) / (b.to - b.from);
    const unit = price(prices.bandKk?.[b.stone], b.defaultPrice);
    const mean = b.meanStones * frac, max = Math.ceil(b.maxStones * frac), min = segTo - segFrom;
    segments.push({ from: segFrom, to: segTo, label: b.stone, stone: b.stone,
      source: "wiki + comunidade", chance: b.chance, unitKk: unit,
      stonesMean: mean, stonesMin: min, stonesMax: max,
      costMean: mean * unit, costMin: min * unit, costMax: max * unit });
  }
  let direct = null;
  if (to > 50 && to > from) {
    const segFrom = Math.max(from, 50);
    direct = directBoostStats(segFrom, to);
    const unit = price(prices.directKk, BOOST_DIRECT_DEFAULT_PRICE);
    segments.push({ from: segFrom, to, label: "Stone direta", stone: "direta",
      source: "modelo comunidade", chance: 1, unitKk: unit,
      stonesMean: direct.mean, stonesMin: direct.p10, stonesMax: null, // sem teto
      stonesP50: direct.p50, stonesP90: direct.p90,
      costMean: direct.mean * unit, costMin: direct.p10 * unit, costMax: null,
      costP90: direct.p90 * unit });
  }
  const sum = (k) => segments.reduce((s, x) => s + (x[k] || 0), 0);
  const crafted = segments.filter((s) => s.stone && s.stone !== "direta");
  return {
    from, to, toRaw, over70, segments, direct,
    stonesCraftedMean: crafted.reduce((s, x) => s + x.stonesMean, 0),
    stonesDirectMean: direct ? direct.mean : 0,
    stonesUnknown: segments.some((s) => s.stonesMean === null),
    stonesMean: sum("stonesMean"),
    stonesGood: sum("stonesMin"), // sorte boa: mínimo fabricado + p10 direto
    stonesBad: segments.reduce((s, x) => s + (x.stonesP90 ?? x.stonesMax ?? x.stonesMean ?? 0), 0),
    costMean: sum("costMean"), costGood: sum("costMin"),
    costBad: segments.reduce((s, x) => s + (x.costP90 ?? x.costMax ?? x.costMean), 0),
    costMax: direct ? null : sum("costMax"), // com stone direta não há teto
  };
}
