import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { multiplier, runeStatus, shardPlan, hazard } from "../public/assets/logic.js";
import { CATALOG, mergeCatalog, spriteUrls, POKELOG_ROUTE } from "../public/assets/data.js";

// Regras PKA
assert.equal(multiplier("Fada", ["Dragão", "Voador"]), 2, "Fairy Aura 2x em Dragão");
assert.equal(multiplier("Fada", ["Dragão", "Aço"]), 2, "Fairy Aura ignora o 2º tipo");
assert.equal(multiplier("Dragão", ["Dragão", "Voador"]), 2, "passiva de Dragão 2x em Dragão");
assert.equal(multiplier("Dragão", ["Dragão", "Aço"]), 2, "passiva de Dragão ignora resistência do Aço");
assert.equal(multiplier("Dragão", ["Dragão", "Fada"]), 2, "passiva de Dragão ignora imunidade da Fada");
assert.equal(multiplier("Gelo", ["Dragão", "Terra"]), 2, "teto 2x, nunca 4x");
assert.equal(multiplier("Fogo", ["Pedra", "Planta"]), 1, "líquido dual: fraqueza+resistência");
assert.equal(multiplier("Fada", ["Lutador", "Aço"]), 1, "fraqueza simples anulada por resistência");
assert.equal(multiplier("Água", ["Fogo"]), 2);
assert.equal(multiplier("Elétrico", ["Terra"]), 0);
// Runa gasta pontos
assert.deepEqual(runeStatus(6, 2), { next: 3, cost: 275, missing: 269, canBuy: false });
assert.equal(runeStatus(275, 2).canBuy, true);
// Plano: Paras sem shard primeiro
const plan = shardPlan(269, { stock: 0 });
assert.equal(plan.afterFree, 257);
assert.ok(plan.shards >= 10 && plan.shards <= 12, "≈11 shards");
// Hazard 6 danos, lure mais fraco manda
const hz = hazard([210000, 210000, 221000, 210000, 210000, 219000], "3x3", 652000);
assert.deepEqual(hz.lures, [641000, 639000]);
assert.equal(hz.missing, 13000);
assert.deepEqual(hazard([1,2,3,4,5,6], "2x2x2", 0).lures, [3, 7, 11]);
// Delcatty shiny conta como Fada; normal segue Normal/T3
const del = CATALOG.find((e) => e.name === "Delcatty" && e.variant === "shiny");
assert.equal(del.fighting, "Fada"); assert.equal(del.tier, "T1"); assert.equal(del.fairyAura, true);
assert.equal(CATALOG.find((e) => e.name === "Delcatty" && e.variant === "normal").tier, "T3");
assert.equal(CATALOG.filter((e) => e.name === "Smeargle" && e.variant === "shiny" && e.tier === "T1").length, 18);
// Arquivos e segurança
for (const f of ["public/index.html", "public/assets/app.js", "public/assets/styles.css",
  "public/assets/config.js", "public/data/catalog.json", "supabase/schema.sql",
  "public/_headers", ".env.example", "README.md", "wrangler.toml"])
  assert.ok(existsSync(new URL("../" + f, import.meta.url)), "falta " + f);
const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
assert.match(schema, /enable row level security/);
assert.match(schema, /auth\.uid\(\)/);
const all = ["public/index.html", "public/assets/app.js", "public/assets/config.js", "public/_headers"]
  .map((f) => readFileSync(new URL("../" + f, import.meta.url), "utf8")).join("\n");
assert.ok(!/service_role\s*[:=]\s*["'][A-Za-z0-9]/.test(all), "service_role vazou");
assert.ok(!all.includes("Khda"), "progresso do Flávio não pode ir pro público");
console.log("smoke OK — regras PKA, catálogo, RLS e arquivos conferidos");

// Base completa do site pessoal: 926, só officialTiers, sem dados pessoais
const catalogJson = JSON.parse(readFileSync(new URL("../public/data/catalog.json", import.meta.url), "utf8"));
assert.equal(catalogJson.entries.length, 926);
for (const e of catalogJson.entries)
  assert.deepEqual(Object.keys(e).sort(), ["dexId","hp","level","route","source","tier","variant"]);
assert.ok(!JSON.stringify(catalogJson).includes("Khda"));
const merged = mergeCatalog(catalogJson.entries);
assert.equal(merged.filter((e) => e.variant === "ultimate").length, 27);
assert.ok(merged.some((e) => e.variant === "mega"));
assert.equal(merged.filter((e) => e.label?.startsWith("★Smeargle")).length, 18);
const del2 = merged.find((e) => e.name === "Delcatty" && e.variant === "shiny");
assert.equal(del2.fighting, "Fada"); assert.equal(del2.tier, "T1"); assert.equal(del2.fairyAura, true);
assert.ok(merged.find((e) => e.dex === 392 && e.variant === "shiny").tier === "Super Rare");
console.log("catálogo 926 OK — Mega/Ultimate/Smeargles/Delcatty preservados");

// Sprites: todo mundo tem URL própria (shiny/mega) ou fallback da espécie
for (const e of merged) {
  const urls = spriteUrls(e);
  assert.ok(urls.length >= 2 && urls.every((u) => u.startsWith("https://")), "sprite " + e.name);
  if (e.variant === "shiny") assert.match(urls[0], /\/shiny\/\d+\.png$/, "shiny " + e.name);
  if (e.variant === "mega") assert.ok(e.spriteId > 10000, "mega sem spriteId: " + e.label);
}
assert.equal(merged.filter((e) => e.variant === "mega").length, 38);
assert.match(spriteUrls(merged.find((e) => e.label === "Mega Charizard X"))[0], /10034\.png$/);
assert.match(spriteUrls(del2)[0], /\/shiny\/301\.png$/);
for (const l of POKELOG_ROUTE) assert.ok(l.dexes?.length, "rota sem sprite: " + l.id);
console.log("sprites OK — 982 fichas com imagem/fallback, 38 Megas com forma própria");

// Git → Cloudflare Workers: config pública versionada, resto fora do site
const gitignore = readFileSync(new URL("../.gitignore", import.meta.url), "utf8");
assert.ok(!/config\.js$/m.test(gitignore), "config.js NÃO pode ser ignorado (login quebra)");
assert.match(gitignore, /^\.env$/m);
const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
assert.match(wrangler, /name = "alliancehub"/);
assert.match(wrangler, /\[assets\]/);
assert.match(wrangler, /directory = "\.\/public"/, "assets tem que apontar pra public/");
assert.ok(!existsSync(new URL("../.assetsignore", import.meta.url)), ".assetsignore não deve existir");
assert.ok(!existsSync(new URL("../index.html", import.meta.url)), "index velho na raiz quebra o deploy");
const headers = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
assert.match(headers, /img-src[^;]*cdn\.jsdelivr\.net/);
assert.match(headers, /img-src[^;]*raw\.githubusercontent\.com/);
console.log("git-ready OK — Workers static assets em public/ + CSP de imagens");

// Cache: assets versionados (?v=) — sem isso o navegador segura JS/CSS
// velho por 1h (max-age) e a versao nova nao aparece (bug das imagens).
{
  const idx = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  const data = readFileSync(new URL("../public/assets/data.js", import.meta.url), "utf8");
  const v = idx.match(/assets\/app\.js\?v=([\w-]+)/)?.[1];
  assert.ok(v, "app.js sem ?v= no index (cache velho volta)");
  for (const ref of [`assets/styles.css?v=${v}`, `assets/config.js?v=${v}`])
    assert.ok(idx.includes(ref), "index sem " + ref);
  for (const ref of [`./data.js?v=${v}`, `./logic.js?v=${v}`])
    assert.ok(app.includes(ref), "app.js sem import " + ref);
  assert.ok(data.includes(`data/catalog.json?v=${v}`), "catalogo sem ?v=");
  // Tier List separada por tier na ordem dos dados
  assert.match(app, /TIER_ORDER\.map\(\(t\) => \(\{ tier: t/);
  assert.match(app, /tier-head/);
  const shiny = merged.filter((e) => e.variant === "shiny" && e.tier);
  const counts = Object.fromEntries(["Mythic","Legendary","Ultra Rare","Super Rare","T1"]
    .map((t) => [t, shiny.filter((e) => e.tier === t).length]));
  assert.deepEqual(counts, { Mythic: 3, Legendary: 18, "Ultra Rare": 18, "Super Rare": 36, T1: 97 },
    "contadores shiny por tier mudaram: " + JSON.stringify(counts));
  console.log("cache versionado + tier list agrupada OK — shiny:", JSON.stringify(counts));
}

// ---------- Ferramentas renovadas (29/12/2026) ----------
{
  const { stageRemaining, stageComplete, heldCost, heldTierOf, starCost,
    boostCost, ballPlan, sessionGroups, exportBackup, parseBackup, multiplier: mult }
    = await import("../public/assets/logic.js");
  const { typesOf } = await import("../public/assets/data.js");
  // Tipos de todas as espécies: Hunts SR+ enxerga a base inteira
  assert.deepEqual(typesOf(149), ["Dragão", "Voador"]);
  assert.deepEqual(typesOf(301), ["Normal"]);
  const srPlus = merged.filter((e) => e.variant === "shiny" && ["Mythic","Legendary","Ultra Rare","Super Rare"].includes(e.tier));
  assert.equal(srPlus.length, 75);
  assert.ok(srPlus.every((e) => e.types.length), "SR+ sem tipo fica fora das hunts");
  const fairyHunts = srPlus.filter((e) => mult("Fada", e.types, { fairyAura: true }) >= 1.5);
  assert.ok(fairyHunts.length >= 10, "hunts de Fada SR+: " + fairyHunts.length);
  assert.ok(fairyHunts.some((e) => e.name === "Salamence" && mult("Fada", e.types, { fairyAura: true }) === 2));
  const dragonTargets = srPlus.filter((e) => e.types.includes("Dragão"));
  assert.equal(dragonTargets.length, 8, "alvos Dragão SR+ mudaram");
  assert.ok(dragonTargets.every((e) => mult("Dragão", e.types) === 2),
    "rotação Dragão tem que caçar todo Dragão SR+ a 2×");
  // Editor por etapa
  assert.equal(stageRemaining({}), 12);
  assert.equal(stageRemaining({ n1: true, s1: true }), 9);
  assert.equal(stageComplete({ n1: true, n2: true, n3: true, s1: true }), true);
  // Held sequencial sem pular tier; preço faltando = sem dados
  assert.equal(heldTierOf("Attack T4"), 4);
  assert.equal(heldCost(4, 6, { 5: 30, 6: 80 }).cost, 110);
  assert.equal(heldCost(4, 5, {}).cost, null);
  assert.deepEqual(heldCost(4, 6, { 5: 30 }).missingPrices, [6]);
  // Estrela = Diamonds + kk; boost para em +70 (acima = sem dados)
  assert.deepEqual(starCost(0, 2, { diamondsPerStar: 10, kkPerStar: 5 }),
    { stars: 2, diamonds: 20, kk: 10, kkTotal: null }); // sem preço do Diamond, total = sem dados
  assert.equal(starCost(0, 2, { diamondsPerStar: 10, kkPerStar: 5, diamondPriceKk: 0.5 }).kkTotal, 20);
  assert.equal(starCost(0, 1, {}).diamonds, null);
  const bc = boostCost(60, 85, 0.1);
  assert.equal(bc.points, 10); assert.equal(bc.over70, true);
  // Balls: % do max broke e custo
  assert.equal(ballPlan(3500, 1750, 0.01).pctOfMax, 50);
  assert.equal(ballPlan(3500, 0, 0).costKk, null);
  // Sessões agrupadas por hunt
  const g = sessionGroups([
    { hunt: "Salamence", minutes: 15, balance: 401000, xp: 1040000, kills: 141 },
    { hunt: "Mightyena", minutes: 60, balance: 120, xp: 60, damage: 900 },
    { hunt: "Mightyena", minutes: 30, balance: 90, xp: 30 },
    { hunt: "Absol", minutes: 60, balance: 100, xp: 10 }]);
  const mightyena = g.find((x) => x.hunt === "Mightyena");
  assert.equal(mightyena.n, 2);
  assert.equal(Math.round(mightyena.perH), 140);
  assert.equal(mightyena.damage, 900, "dano conhecido soma no grupo");
  assert.equal(mightyena.damageSessions, 1, "sessão antiga sem dano não finge total");
  const salamence = g.find((x) => x.hunt === "Salamence");
  assert.equal(salamence.balance, 401000); assert.equal(salamence.xp, 1040000);
  assert.equal(salamence.kills, 141); assert.equal(salamence.damageSessions, 0);
  // Backup round-trip + rejeita lixo (dano da sessão vai junto)
  const state = { profile: { char: "Teste" }, team: [{ name: "★Delcatty" }],
    sessions: [{ hunt: "Enraged Charizard", minutes: 95, balance: 0,
      xp: 6410140, kills: 5, damage: 113983, date: "2026-12-30" }] };
  assert.deepEqual(parseBackup(exportBackup(state)), state);
  assert.throws(() => parseBackup('{"app":"outro","state":{}}'));
  assert.throws(() => parseBackup("não é json"));
  // Ferramentas presentes no app (hub + modos do Hunt Finder + cenários)
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const s of ["Hunts por elemento", "Achar poke", "Pela rotação",
    "Ranking kill/h (mapeadas)", "Cenários salvos", "Quantas balls levar?",
    "Craft de boost", "Quests", "Preços do servidor", "Melhorias futuras",
    "editor por etapa", "normalizeState"])
    assert.ok(app.includes(s), "ferramenta faltando: " + s);
  assert.ok(!app.includes("Khda"), "progresso do Flávio não pode ir pro público");
  console.log("ferramentas OK — tipos SR+ 75/75, etapas, held/estrela/boost, balls, sessões, backup");
}

// Meu time igual ao site pessoal (29/12/2026): resumo, lures, ranking
{
  const { lureGroups, teamDamageSummary, rankOptions, swapCostKk, hazard: hz2 }
    = await import("../public/assets/logic.js");
  assert.deepEqual(lureGroups("3x3"), [[0,1,2],[3,4,5]]);
  assert.deepEqual(lureGroups("2x2x2"), [[0,1],[2,3],[4,5]]);
  // Time de Fada de exemplo: lures e falta por lure conferidos na mão
  const dmg = [221000, 210000, 215000, 205000, 200000, 195000];
  const s = teamDamageSummary(dmg);
  assert.equal(s.total, 1246000); assert.equal(s.weakestIndex, 5);
  assert.equal(s.filledCount, 6); assert.deepEqual(s.missingDamage, []);
  assert.deepEqual(teamDamageSummary([100, 0, "", null]).missingDamage, [1, 2, 3, 4, 5]);
  const r3 = hz2(dmg, "3x3", 652000);
  assert.deepEqual(r3.lures, [646000, 600000]);
  assert.deepEqual(r3.perLureMissing, [6000, 52000]);
  assert.equal(r3.closes, false);
  assert.deepEqual(hz2(dmg, "2x2x2", 652000).lures, [431000, 420000, 395000]);
  // Ranking melhorar × trocar: sem preço fica fora do veredito
  const { ranked, best, unpriced } = rankOptions([
    { label: "Melhorar A", kk: 36 }, { label: "Trocar B", kk: 12.8 },
    { label: "Melhorar C", kk: null }]);
  assert.equal(best.label, "Trocar B");
  assert.deepEqual(ranked.map((o) => o.kk), [12.8, 36]);
  assert.equal(unpriced.length, 1);
  assert.equal(rankOptions([]).best, null);
  assert.equal(swapCostKk(1280, 0.01), 12.8);
  assert.equal(swapCostKk(1280, ""), null, "sem preço da ball = sem dados");
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const str of ["O que o time caça", "Hazard com esse dano", "Próximo passo recomendado",
    "Ranking de opções", "Trocar por melhor", "data-picker", "data-slot-clear",
    "data-slot-move", "data-apply-swap", "teamHazard", "pickerMatches"])
    assert.ok(app.includes(str), "Meu time faltando: " + str);
  assert.ok(!app.includes("Khda"), "progresso do Flávio não pode ir pro público");
  console.log("meu time OK — slots/picker, hunts por elemento, lures, melhorar×trocar ranqueado");
}

// Regressão: damages.map(num) passa o índice como max e zera os danos
{
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  assert.ok(!app.includes(".map(num)"), "map(num) quebra Hazard (índice vira teto)");
  console.log("regressão map(num) OK");
}

// Regressão Hazard 29/12/2026: "214.300" digitado virava 214.3 e o lure
// somava 643 em vez de 643k; fraco parecia o maior número na tela.
{
  const { parseDamage, fmtK, hazard: hz3 } = await import("../public/assets/logic.js");
  assert.equal(parseDamage("214.300"), 214300);
  assert.equal(parseDamage("214,3k"), 214300);
  assert.equal(parseDamage("214k"), 214000);
  assert.equal(parseDamage("214300"), 214300);
  assert.equal(parseDamage("1,28kk"), 1280000);
  assert.equal(parseDamage("652.000"), 652000);
  assert.equal(parseDamage(""), 0);
  assert.equal(parseDamage("abc"), 0);
  assert.equal(fmtK(643000), "643k");
  assert.equal(fmtK(442200), "442,2k");
  assert.equal(fmtK(1286000), "1,29kk");
  // Time do print, digitado do jeito misto que o jogador escreve:
  const dmg = ["147.400", "147400", "147,4k", "214.300", "214300", "214,3k"].map(parseDamage);
  const r = hz3(dmg, "3x3", 652000);
  assert.deepEqual(r.lures, [442200, 642900]);
  assert.equal(r.weakest, 442200); // fraco = MENOR soma, mesma unidade
  assert.equal(r.missing, 652000 - 442200);
  assert.deepEqual(hz3(dmg, "2x2x2", 0).lures, [294800, 361700, 428600]);
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  assert.ok(app.includes("parseDamage(input.value)"), "dano tem que passar pelo parseDamage");
  assert.ok(!app.includes('data-field="damage" type="number"'), "input numérico volta o bug do 214.300");
  console.log("regressão Hazard OK — parseDamage pt-BR/k, fraco = menor lure, fmtK consistente");
}

// Revisão completa 29/12/2026: rota individual, Mega visível, selos
{
  const ids = POKELOG_ROUTE.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length, "ids da rota duplicados");
  assert.ok(POKELOG_ROUTE.every((l) => l.points === 12), "cada log da rota = 12 pts (normal + 1ª shiny)");
  assert.equal(POKELOG_ROUTE[0].id, "paras");
  assert.equal(POKELOG_ROUTE[0].shard, null, "Paras sem shard primeiro");
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  assert.ok(app.includes('variant === "mega"'), "aba Mega tem que mostrar todas as Megas");
  assert.ok(app.includes("Sem tier confirmado"), "Mega sem tier vai pra seção própria");
  assert.ok(app.includes("wiki ES"), "selo de fonte wiki-es preciso");
  assert.ok(app.includes("ROUTE_SPLIT"), "migração dos ids antigos da rota");
  console.log("revisão OK — rota individual 12/log, Mega 38 visíveis, selos precisos");
}

// Rotações por elemento + melhorias ligadas à rotação (pedido 29/12/2026)
{
  const { typesHitBy, teamHuntAverages, rotationTeam, swapCandidates, nextSteps } =
    await import("../public/assets/logic.js");
  const { TIER_ORDER, SR_PLUS, ROTATIONS } = await import("../public/assets/data.js");
  // Linha do que bate 2×, conferida na mão
  assert.deepEqual(typesHitBy("Fada"), ["Lutador", "Dragão", "Sombrio"]);
  assert.deepEqual(typesHitBy("Fogo"), ["Planta", "Gelo", "Inseto", "Aço"]);
  assert.deepEqual(typesHitBy("Terra"), ["Fogo", "Elétrico", "Veneno", "Pedra", "Aço"]);
  assert.deepEqual(typesHitBy("Dragão"), ["Dragão"], "linha da rotação Dragão inclui Dragão");
  // 17 rotações, ranking Terra #1, Gelo #2, Fada #8 (escala recalculada)
  assert.equal(ROTATIONS.length, 17);
  assert.equal(ROTATIONS.find((r) => r.element === "Terra").rank, 1);
  assert.equal(ROTATIONS.find((r) => r.element === "Gelo").rank, 2);
  assert.equal(ROTATIONS.find((r) => r.element === "Fada").rank, 8);
  // Time ideal de cada rotação: 6, 1 por espécie, todos batendo o elemento,
  // com ★Smeargle elemental dentro (T1) — inclusive Fada ("Chinese Mirror")
  const label = (e) => e.label || (e.variant === "shiny" ? "★" + e.name : e.name);
  for (const r of ROTATIONS) {
    const team = rotationTeam(CATALOG, r.element, TIER_ORDER);
    assert.ok(team.length >= 1 && team.length <= 6, `rotação ${r.element} vazia`);
    if (r.element !== "Voador") assert.equal(team.length, 6, `rotação ${r.element} sem 6`);
    assert.ok(team.every((e) => e.fighting === r.element), `rotação ${r.element} com elemento errado`);
    assert.equal(new Set(team.map((e) => e.dex)).size, team.length, `rotação ${r.element} com espécie repetida`);
    // Smeargle elemental sempre é candidato a troca, mesmo fora do ideal
    assert.ok(swapCandidates(CATALOG, r.element, new Set(), TIER_ORDER, SR_PLUS)
      .some((c) => c.entry.label === "★Smeargle " + r.element),
      `rotação ${r.element} sem Smeargle elemental nos candidatos`);
  }
  const fairy = rotationTeam(CATALOG, "Fada", TIER_ORDER).map(label);
  assert.ok(fairy.includes("★Delcatty") && fairy.includes("★Mimikyu") && fairy.includes("★Gardevoir")
    && fairy.includes("★Smeargle Fada"), "rotação Fada: " + fairy.join(", "));
  // Time de exemplo dele: faltam Delcatty, Gardevoir e Smeargle pra fechar
  const hisTeam = new Set(["Mega Clefable", "★Florges", "★Mimikyu", "★Granbull", "★Sylveon", "★Wigglytuff"]);
  const missing = fairy.filter((l) => !hisTeam.has(l));
  assert.deepEqual(missing.sort(), ["★Delcatty", "★Gardevoir", "★Smeargle Fada"]);
  // Hunts pela média do time inteiro (Flávio, 30/12/2026), não por elemento:
  // time de Fada caça Dragão a média 2×; time misto Fada/Gelo/Dragão também,
  // porque Dragão tem passiva 2× em Dragão.
  const byLabel = (l) => CATALOG.find((e) => label(e) === l);
  const member = (l, damage = 200000) => ({ entry: byLabel(l), slot: { damage } });
  const fairyTeam = ["Mega Clefable", "★Florges", "★Mimikyu", "★Granbull", "★Sylveon", "★Wigglytuff"]
    .map((l) => member(l));
  const fairyAvg = teamHuntAverages(CATALOG, fairyTeam,
    { srPlus: SR_PLUS, tierOrder: TIER_ORDER, limit: 60 });
  const fairySalamence = fairyAvg.find((h) => h.e.name === "Salamence");
  assert.equal(fairySalamence.average, 2, "time de Fada × Salamence: média 2×");
  assert.equal(fairySalamence.pullDown.length, 0, "ninguém puxa pra baixo no time de Fada");
  assert.equal(fairySalamence.weightedAverage, 2);
  assert.equal(fairySalamence.effectiveDamage, 2400000);
  const mixedTeam = ["★Florges", "★Mimikyu", "★Glaceon", "★Walrein", "★Salamence", "★Garchomp"]
    .map((l) => member(l));
  assert.deepEqual(mixedTeam.map((m) => m.entry.fighting),
    ["Fada", "Fada", "Gelo", "Gelo", "Dragão", "Dragão"], "time misto de exemplo");
  const mixedAvg = teamHuntAverages(CATALOG, mixedTeam,
    { srPlus: SR_PLUS, tierOrder: TIER_ORDER, limit: 60 });
  const mixedSalamence = mixedAvg.find((h) => h.e.name === "Salamence");
  assert.equal(mixedSalamence.average, 2, "Fada/Gelo/Dragão × Salamence: média 2×");
  assert.deepEqual(mixedSalamence.memberMults.map((m) => m.mult), [2, 2, 2, 2, 2, 2]);
  const mixedKingdra = mixedAvg.find((h) => h.e.name === "Kingdra");
  assert.ok(Math.abs(mixedKingdra.average - 10 / 6) < 1e-9,
    "Kingdra: Fada/Dragão 2×, Gelo 1× (Água segura) = média 1,67×");
  assert.deepEqual(mixedKingdra.pullDown.map((m) => label(m.entry)),
    ["★Glaceon", "★Walrein"], "quem puxa pra baixo no Kingdra é o Gelo");
  // Candidatos a troca nascem da rotação, com motivo, fora quem já está
  const cands = swapCandidates(CATALOG, "Fada", hisTeam, TIER_ORDER, SR_PLUS);
  const candLabels = cands.map((c) => label(c.entry));
  assert.ok(candLabels.includes("★Delcatty") && candLabels.includes("★Smeargle Fada"));
  assert.ok(!candLabels.some((l) => hisTeam.has(l)), "troca não pode ser quem já está no time");
  assert.ok(cands.every((c) => c.reasons.length), "troca sem motivo da rotação");
  assert.ok(cands.find((c) => label(c.entry) === "★Smeargle Fada")
    .reasons.some((r) => r.includes("Smeargle elemental")));
  const fireCands = swapCandidates(CATALOG, "Fogo", new Set(), TIER_ORDER, SR_PLUS);
  assert.ok(fireCands.some((c) => c.entry.variant === "mega"), "troca de Fogo sem Mega");
  assert.ok(fireCands.some((c) => label(c.entry) === "★Smeargle Fogo"));
  // Próximos passos automáticos, custos conferidos na mão:
  // held T4→T5 = 30kk; estrela 0→1 = 10 Diamonds×0,5 + 5kk = 10kk; boost +10×0,1 = 1kk
  const steps = nextSteps({ held: "Attack T4", star: 0, boost: 0 },
    { heldT5: 30, starDiamonds: 10, starKk: 5, diamond: 0.5, boostKk: 0.1 });
  assert.deepEqual(steps.map((s) => [s.kind, s.kk]),
    [["held", 30], ["estrela", 10], ["boost", 1]]);
  // Sem preço = sem dados (null), nunca inventado; boost >+70 sinalizado
  const semPreco = nextSteps({ held: "Attack T4", star: 0, boost: 65 }, {});
  assert.ok(semPreco.every((s) => s.kk === null));
  assert.equal(semPreco.find((s) => s.kind === "boost").label, "Boost +65 → +70");
  assert.equal(nextSteps({ held: "Attack T6", star: 5, boost: 80 }, {})
    .find((s) => s.kind === "boost").kk, null);
  // App liga melhoria à rotação (não solta)
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const needle of ["rotationTeam(CATALOG, dominant.element", "swapCandidates(CATALOG, g.element",
    "nextSteps(t.slot, state.prices, t.entry.tier)", "Time ideal da rotação", "Bate 2× em",
    "Falta pra fechar a rotação", "reasons.map", "teamHuntAverages(CATALOG, team",
    "média dos ${team.length} Pokémon", "Quem puxa pra baixo",
    "passiva de Dragão: 2× em todo Dragão", "caçando Dragão, servem Fada, Gelo e Dragão"])
    assert.ok(app.includes(needle), "app sem: " + needle);
  console.log("rotações OK — 17 times ideais, Fada/Dragão 2× em Dragão, hunts pela média do time, trocas da rotação, próximos passos held×estrela×boost");
}

// Calculadora de boost própria (29/12/2026): modelo por faixa, conferido na mão
{
  const { boostPlan, directBoostStats, BOOST_BANDS } =
    await import("../public/assets/logic.js");
  // Stone direta 1%/1%/98% checkpoints +50/+60: média 50→60 ≈ 5.500
  // (referência comunidade), 50→70 ≈ 11.000; chance com 11.000 ≈ 59,2%
  const d60 = directBoostStats(50, 60);
  assert.ok(Math.abs(d60.mean - 5500) < 30, "média 50→60: " + d60.mean);
  assert.ok(d60.p10 < d60.p50 && d60.p50 < d60.mean && d60.mean < d60.p90);
  const d70 = directBoostStats(50, 70, 11000);
  assert.ok(Math.abs(d70.mean - 11000) < 60, "média 50→70: " + d70.mean);
  assert.ok(Math.abs(d70.chance - 0.592) < 0.01, "chance 11k: " + d70.chance);
  assert.equal(directBoostStats(70, 70), null);
  // 0→50: fabricadas médias somam 119,2; custo = 5 + Σ média×preço ref.
  const p50 = boostPlan(0, 50);
  assert.ok(Math.abs(p50.stonesCraftedMean - 119.2) < 0.2);
  const handCraft = BOOST_BANDS.reduce((s, b) => s + b.meanStones * b.defaultPrice, 0);
  assert.ok(Math.abs(p50.costMean - (5 + handCraft)) < 0.01);
  assert.ok(p50.costMax > p50.costMean && p50.costGood < p50.costMean);
  assert.equal(p50.direct, null);
  // 0→70: direta entra, sem teto; sorte boa < média < sorte ruim
  const p70 = boostPlan(0, 70);
  assert.ok(Math.abs(p70.stonesDirectMean - 11000) < 60);
  assert.equal(p70.costMax, null, "stone direta não tem teto");
  assert.ok(p70.costGood < p70.costMean && p70.costMean < p70.costBad);
  // Faixa parcial escala: 18→20 = 2/4 da Enhanced (11,8×0,5=5,9 stones)
  const partial = boostPlan(18, 20);
  assert.equal(partial.segments.length, 1);
  assert.ok(Math.abs(partial.segments[0].stonesMean - 5.9) < 0.01);
  // Preço editável manda; vazio = referência
  assert.ok(Math.abs(boostPlan(50, 60, { directKk: 0.02 }).costMean
    - d60.mean * 0.02) < 0.01);
  // Acima de +70: para em +70 e sinaliza sem dados
  const over = boostPlan(65, 85);
  assert.equal(over.to, 70); assert.equal(over.over70, true);
  assert.equal(boostPlan(70, 70).segments.length, 0);
  // App tem a calculadora ligada ao time e ao craft
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const needle of ["Calculadora de boost", "boostPlan(num(bc.from)",
    "data-boost-slot", "boostApplyMeta", "boostUseCraft", "sem dados"])
    assert.ok(app.includes(needle), "app sem: " + needle);
  console.log("boost OK — direta 50→60 ≈5.500 stones, 0→70 sem teto, parcial e >+70 sem dados");
}

// Calculadora de estrelas (base Star Lab do PKA Tools, 29/12/2026)
{
  const { starPlan, STAR_TIERS, nextSteps } = await import("../public/assets/logic.js");
  assert.deepEqual(Object.keys(STAR_TIERS),
    ["T3", "T2", "T1", "Super Rare", "Ultra Rare", "Legendary"]);
  // T3 0→5 (exemplo Charizard do Star Lab): 228 Diamonds, 57kk, 31 cópias, +10%
  const t3 = starPlan("T3", 0, 5);
  assert.equal(t3.diamonds, 228); assert.equal(t3.kk, 57);
  assert.equal(t3.copies, 31); assert.equal(t3.ascensions, 31); assert.equal(t3.dmgPct, 10);
  assert.deepEqual(t3.steps.map((x) => x.ascensions), [16, 8, 4, 2, 1]);
  // T1 0→5 na mão: Diamonds 12×(16+16+12+8+5)=684; cash 3×57=171kk; +30%
  const t1 = starPlan("T1", 0, 5, { diamondPriceKk: 0.5 });
  assert.equal(t1.diamonds, 684); assert.equal(t1.kk, 171); assert.equal(t1.dmgPct, 30);
  assert.equal(t1.kkTotal, 171 + 684 * 0.5);
  // Parcial 2→5 T1: ascensões 4+2+1=7; Diamonds 12×(4×3+2×4+1×5)=300; cash 75kk
  const partial = starPlan("T1", 2, 5);
  assert.equal(partial.copies, 7); assert.equal(partial.diamonds, 300); assert.equal(partial.kk, 75);
  assert.equal(partial.kkTotal, null, "sem preço do Diamond = total sem dados");
  // Gold: metade dos Diamonds, dobro de kk, cópias iguais
  const gold = starPlan("Super Rare", 0, 1, { pay: "gold" });
  assert.equal(gold.diamonds, 8); assert.equal(gold.kk, 8); assert.equal(gold.copies, 1);
  assert.equal(gold.dmgPct, 8);
  // Cópia com preço entra no total; sem preço fica fora
  assert.equal(starPlan("T3", 4, 5, { diamondPriceKk: 1, copyKk: 10 }).kkTotal, 20 + 5 + 10);
  // Tier fora da base = sem dados, nunca inventado
  for (const tier of ["Mythic", "T4", "T7", null]) {
    const p = starPlan(tier, 0, 5);
    assert.equal(p.supported, false); assert.equal(p.diamonds, null); assert.equal(p.kkTotal, null);
  }
  // Alvo <= atual: zero, sem custo
  assert.equal(starPlan("T1", 3, 3).kkTotal, 0);
  // Próximo passo do Meu time usa o modelo do tier: T1 ★0→1 = 12 Diamonds + 3kk
  const step = nextSteps({ held: "Attack T4", star: 0, boost: 0 },
    { diamond: 0.5 }, "T1").find((x) => x.kind === "estrela");
  assert.equal(step.kk, 3 + 12 * 0.5);
  assert.ok(step.detail.includes("12 Diamonds"));
  // App tem a calculadora ligada ao time
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const needle of ["Calculadora de estrelas", "starPlan(sc.tier",
    "data-star-slot", "data-star-set", "starApplyMeta", "Star Lab"])
    assert.ok(app.includes(needle), "app sem: " + needle);
  console.log("estrelas OK — T3 0→5 228dd/57kk/31 cópias, T1 684dd/171kk, Gold e sem dados");
}

// Unidades k/kk (pedido 29/12/2026): 1k = 1.000, 1kk = 1.000.000 nos danos
// e nos valores. Print do Flávio: estado salvo misturava 213 (milhares)
// com 213000 (cheio) — Lure 1 = 442,2k, Lure 2 = 643 "mais fraco".
{
  const { parseDamage, migrateDamage, parseKk, fmtKk, fmtK, hazard: hz } =
    await import("../public/assets/logic.js");
  // Entrada de dano: tudo o mesmo dano
  for (const v of ["213", "213k", "213000", "213.000", "0,213kk", 213, 213000])
    assert.equal(parseDamage(v), 213000, "parseDamage " + v);
  assert.equal(parseDamage("5.000"), 5000); // cheio pequeno com separador
  assert.equal(parseDamage("652"), 652000);
  // Migração do salvo: < 10.000 era k; cheio fica; bug 214,3 -> 214300
  assert.equal(migrateDamage(213), 213000);
  assert.equal(migrateDamage(214.3), 214300);
  assert.equal(migrateDamage(213000), 213000);
  assert.equal(migrateDamage("217"), 217000);
  assert.equal(migrateDamage(""), 0);
  // Time do print já salvo misturado -> lures certos, fraco = menor
  const salvo = [213000, 210, 229000, 213, 213, 217].map(migrateDamage);
  assert.deepEqual(salvo, [213000, 210000, 229000, 213000, 213000, 217000]);
  assert.deepEqual(hz(salvo, "3x3", 0).lures, [652000, 643000]);
  assert.equal(hz(salvo, "3x3", 0).weakest, 643000);
  assert.deepEqual(hz(salvo, "2x2x2", 0).lures, [423000, 442000, 430000]);
  assert.equal(hz(salvo, "2x2x2", 0).weakest, 423000);
  assert.equal(fmtK(652000), "652k"); assert.equal(fmtK(643000), "643k");
  // Preço: unidade interna kk não muda (30 continua 30kk, nunca vira 30)
  for (const v of ["30", "30kk", "30000k", "30.000.000", "30000000"])
    assert.equal(parseKk(v), 30, "parseKk " + v);
  assert.equal(parseKk("0,47"), 0.47);
  assert.equal(parseKk("470k"), 0.47);
  assert.equal(parseKk("0,47kk"), 0.47);
  assert.equal(parseKk("10k"), 0.01);
  assert.equal(parseKk(""), null);
  assert.equal(parseKk("abc"), null);
  // Exibição de valor sempre em k/kk
  assert.equal(fmtKk(30), "30kk");
  assert.equal(fmtKk(0.47), "470k");
  assert.equal(fmtKk(0.01), "10k");
  assert.equal(fmtKk(184.5), "184,5kk");
  assert.equal(fmtKk(null), "sem dados");
  // App: migração no normalizeState e preço passando pelo parseKk
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  assert.ok(app.includes("migrateDamage(slot.damage)"), "slot sem migração de dano");
  assert.ok(app.includes("parseKk(input.value)"), "preço sem parseKk");
  assert.ok(app.includes("1k = 1.000, 1kk = 1.000.000"), "unidade não explicada na tela");
  assert.ok(!app.includes('data-bind="prices.heldT${t}" type="number"'),
    "campo de preço numérico volta a quebrar 30kk/470k");
  console.log("unidades k/kk OK — migração do print (652k/643k), preço 30 = 30kk = 30000k");
}

// Movesets auditados 29/12/2026: elemento que bate ≠ 1º tipo (PKA Tools/PKA Helper)
{
  const byDex = (dex, variant) => merged.find((e) => e.dex === dex && e.variant === variant);
  // Mimikyu bate Fada nas duas variantes (palavra do Flávio + fonte)
  assert.equal(byDex(778, "shiny").fighting, "Fada"); assert.equal(byDex(778, "shiny").fightingAssumed, false);
  assert.equal(byDex(778, "normal").fighting, "Fada");
  assert.equal(byDex(282, "shiny").fighting, "Fada"); // Gardevoir
  assert.equal(byDex(212, "shiny").fighting, "Aço"); // Scizor
  assert.equal(byDex(295, "shiny").fighting, "Gelo"); // Exploud (Normal)
  assert.equal(byDex(128, "shiny").fighting, "Sombrio"); // Tauros (Normal)
  assert.equal(byDex(217, "shiny").fighting, "Terra"); // Ursaring shiny
  assert.notEqual(byDex(217, "normal").fighting, "Terra"); // normal ≠ shiny, sem inventar
  assert.equal(byDex(301, "shiny").fighting, "Fada"); // ★Delcatty segue
  assert.equal(byDex(301, "normal").fighting, "Normal");
  assert.equal(byDex(122, "shiny").fightingAssumed, false); // confirmado, não chute
  console.log("movesets OK — Mimikyu/Gardevoir Fada, divergências auditadas aplicadas");
}

// Ataques por Pokémon (wiki oficial, 29/12/2026): cobertura e consistência
{
  const movesJson = JSON.parse(readFileSync(new URL("../public/data/moves.json", import.meta.url), "utf8"));
  assert.equal(movesJson.source, "wiki oficial");
  const withMoves = mergeCatalog(catalogJson.entries, movesJson.moves);
  const byDex = (dex, variant) => withMoves.find((e) => e.dex === dex && e.variant === variant);
  const base = withMoves.slice(0, 926);
  // Cobertura da base: 783/926 (normal 399/491, shiny 375/408,
  // ultimate 9/27); resto = sem dados
  assert.equal(base.filter((e) => e.moves?.length).length, 783);
  assert.equal(base.filter((e) => e.variant === "normal" && e.moves?.length).length, 399);
  assert.equal(base.filter((e) => e.variant === "shiny" && e.moves?.length).length, 375);
  assert.equal(base.filter((e) => e.variant === "ultimate" && e.moves?.length).length, 9);
  assert.equal(base.filter((e) => !e.moves).length, 143);
  // Extras: 18 Smeargles elementais com ataques, 38 Megas sem dados
  const smeargles = withMoves.filter((e) => e.label?.startsWith("★Smeargle"));
  assert.equal(smeargles.length, 18);
  assert.ok(smeargles.every((e) => e.moves?.length), "Smeargle elemental sem ataques");
  assert.ok(withMoves.filter((e) => e.variant === "mega").every((e) => !e.moves),
    "Mega com ataque inventado");
  // Mimikyu: ataques de Fada nas duas variantes, bate Fada
  for (const v of ["normal", "shiny"]) {
    const m = byDex(778, v);
    assert.equal(m.fighting, "Fada");
    assert.ok(m.moves.some(([, name]) => name === "Play Rough"), "Mimikyu " + v);
    assert.ok(m.moves.filter(([, , , el]) => el === "Fada").length >= 6, "Mimikyu " + v + " Fada");
  }
  // ★Delcatty: set do jogo manda sobre a wiki (nada de Swift/Normal)
  const del = byDex(301, "shiny");
  assert.ok(del.moves.some(([, name]) => name === "Heart Pound"));
  assert.ok(del.moves.some(([slot, name]) => slot === "PASSIVA" && name.includes("Fairy Aura")));
  assert.ok(!del.moves.some(([, name]) => name === "Swift"), "wiki não pode sobrescrever o jogo");
  assert.match(del.movesSource, /conferido no jogo/);
  // ★Cacturne: wiki só tem Inseto (zero Sombrio) -> bate Inseto, com aviso
  const cac = byDex(332, "shiny");
  assert.equal(cac.fighting, "Inseto");
  assert.ok(cac.moves.every(([, , , el]) => el !== "Sombrio"));
  assert.match(cac.note, /conferir no jogo/);
  // Correções "(pelo tipo)" pela wiki: normal ≠ shiny onde o set difere
  assert.equal(byDex(531, "normal").fighting, "Fada"); // Audino normal
  assert.equal(byDex(229, "normal").fighting, "Fogo"); // Houndoom normal
  assert.equal(byDex(229, "shiny").fighting, "Sombrio"); // shiny segue
  assert.equal(byDex(389, "normal").fighting, "Terra"); // Torterra normal
  assert.equal(byDex(448, "normal").fighting, "Aço"); // Lucario normal
  assert.equal(byDex(282, "shiny").fighting, "Fada"); // Gardevoir segue auditada
  // Sem fonte = sem dados (nunca inventar): ★Infernape e Mega Clefable
  assert.equal(byDex(392, "shiny").moves, null);
  assert.equal(withMoves.find((e) => e.label === "Mega Clefable").moves, null);
  // Lista mostra só a contagem; detalhe abre na janela do Pokémon
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  assert.ok(app.includes("movesetButton(e)"), "pokeCard sem botão de moveset");
  assert.ok(app.includes("pokeDialogHtml(e)"), "janela sem moveset");
  assert.ok(app.includes("'<span class=\"chip\">sem dados</span>'"), "sem selo sem dados");
  assert.ok(app.includes("ataques\""), "picker/rotação sem contagem de ataques");
  // Alcance Área/Alvo por golpe (PKA Smart, parcial) + efeito sem dados
  const meta = movesJson.meta || {};
  assert.equal(Object.keys(meta).length, 38);
  assert.equal(meta["Thunder Wave"].t, "Área"); // Lanturn
  assert.equal(meta["Toxic"].t, "Área"); // Shiny Qwilfish
  assert.equal(meta["Bite"].t, "Alvo");
  assert.equal(meta["Tackle"].t, "Alvo");
  assert.ok(Object.values(meta).every((m) => ["Área", "Alvo"].includes(m.t) && m.ev?.length),
    "meta sem evidência");
  // Efeito: nenhuma fonte do PKA publica golpe->efeito; nada inventado
  assert.ok(Object.values(meta).every((m) => !m.fx?.length), "efeito sem fonte no meta");
  assert.ok(!meta["Heart Pound"] && !meta["Metronome"],
    "★Delcatty é dado do jogo na ficha, não dicionário geral");
  const appSrc = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  assert.ok(appSrc.includes("MOVE_META[name]"), "janela sem selo de alcance");
  assert.ok(appSrc.includes("sem selo = alcance sem dados"), "janela sem legenda sem dados");
  console.log("ataques OK — 783/926 + 18 Smeargles, Mimikyu/Delcatty/Cacturne conferidos, alcance 38 golpes");
}

// Tabela de dano por Hazard (enviada pelo Flávio, 29/12/2026): H0–H17 × R0–R5
{
  const { HAZARD_TABLE, hazardRequired, hazardLevelFor, hazard: hz } =
    await import("../public/assets/logic.js");
  assert.equal(HAZARD_TABLE.length, 18);
  assert.ok(HAZARD_TABLE.every((row) => row.requiredK.length === 6));
  // Precisão: 0 até H4, +5/nível a partir do H5
  assert.deepEqual(HAZARD_TABLE.map((r) => r.precision),
    [0, 0, 0, 0, 0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65]);
  // Monotonicidade: nível maior pede mais; runa maior pede menos
  for (let h = 0; h < 18; h++) for (let r = 0; r < 6; r++) {
    if (h) assert.ok(hazardRequired(h, r) > hazardRequired(h - 1, r), `H${h}R${r}`);
    if (r) assert.ok(hazardRequired(h, r) < hazardRequired(h, r - 1), `H${h}R${r}`);
  }
  // Bordas conferidas no print
  assert.equal(hazardRequired(0, 0), 560000);
  assert.equal(hazardRequired(0, 2), 537000);
  assert.equal(hazardRequired(17, 0), 845000);
  assert.equal(hazardRequired(17, 5), 760000);
  assert.equal(hazardRequired(6, 2), 638000);
  assert.equal(hazardRequired(7, 2), 650000);
  // Time dele: lures 652k/643k (3x3), runa R2 -> fecha H6, faltam 7k pro H7
  const team = [213000, 210000, 229000, 213000, 213000, 217000];
  const weak3 = hz(team, "3x3", 0).weakest;
  assert.equal(weak3, 643000);
  const lvl3 = hazardLevelFor(weak3, 2);
  assert.equal(lvl3.level, 6); assert.equal(lvl3.required, 638000);
  assert.equal(lvl3.precision, 10);
  assert.deepEqual([lvl3.next.level, lvl3.next.required, lvl3.next.missing],
    [7, 650000, 7000]);
  // 2x2x2 fraco 423k: não fecha nem H0 em nenhuma runa (H0/R5 = 505k)
  const weak2 = hz(team, "2x2x2", 0).weakest;
  assert.equal(weak2, 423000);
  for (let r = 0; r <= 5; r++) assert.equal(hazardLevelFor(weak2, r).level, -1, "R" + r);
  assert.equal(hazardLevelFor(weak2, 2).next.missing, 537000 - 423000);
  // Exatamente no exigido fecha; 1 abaixo, não. Teto H17 sem próximo.
  assert.equal(hazardLevelFor(537000, 2).level, 0);
  assert.equal(hazardLevelFor(536999, 2).level, -1);
  const top = hazardLevelFor(845000, 0);
  assert.equal(top.level, 17); assert.equal(top.next, null); assert.equal(top.precision, 65);
  assert.equal(hazardLevelFor(0, 2).level, -1);
  // Runa fora da faixa é clampada, nunca quebra
  assert.equal(hazardLevelFor(643000, 99).rune, 5);
  assert.equal(hazardRequired(99, -1), 845000);
  // App usa a tabela nos três lugares + fonte + runa vazia assumida
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const needle of ["hazardLevelFor(hz3.weakest, pr.rune)", "hazardTableHtml(pr.rune",
    "hazardTableHtml(rune, lvl.level)", "Hazard alvo (tabela)",
    "tabela enviada pelo Flávio, 29/12/2026", "Runa não preenchida",
    'data-bind="hazard.target"', "scLvl.level"])
    assert.ok(app.includes(needle), "app sem: " + needle);
  assert.ok(!app.includes("Tabela oficial de dano por nível de Hazard: <strong>sem dados"),
    "texto antigo sem dados tem que sair");
  console.log("hazard tabela OK — 643k/R2 = H6 faltam 7k, 423k = nenhum, bordas H0/H17");
}

// Filtro por elemento da Tier List: pelo(s) TIPO(s) do Pokémon, simples
// (Flávio, 29/12/2026). O elemento que bate segue valendo fora da Tier List.
{
  const { matchesElement, TYPES: ALL_TYPES } = await import("../public/assets/logic.js");
  assert.equal(ALL_TYPES.length, 18);
  const shiny = merged.filter((e) => e.variant === "shiny" && e.tier);
  const names = (el) => shiny.filter((e) => matchesElement(e, el))
    .map((e) => "★" + e.name);
  const fantasma = names("Fantasma"), fada = names("Fada");
  assert.ok(fantasma.includes("★Mimikyu"), "Fantasma (tipo) tem que mostrar Mimikyu");
  assert.ok(fada.includes("★Mimikyu"), "Fada (tipo) também mostra Mimikyu — qualquer tipo conta");
  assert.ok(names("Normal").includes("★Delcatty"), "Normal (tipo) mostra ★Delcatty");
  assert.ok(!fada.includes("★Delcatty"), "Fada (tipo) não mostra ★Delcatty — bate Fada, mas é Normal");
  assert.equal(shiny.filter((e) => matchesElement(e, "")).length, shiny.length,
    "Todos = sem filtro");
  assert.equal(matchesElement(null, "Fada"), false);
  assert.equal(matchesElement({ types: [] }, "Fada"), false);
  // UI: chips dos 18 + Todos, rótulo simples, contador, estado efêmero,
  // sem toggle de critério nem texto do "que bate" no filtro
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const needle of ["data-tier-element", "tier-count", "matchesElement(e, element)",
    '<div class="tier-filter-head"><strong>Elemento</strong></div>'])
    assert.ok(app.includes(needle), "app sem: " + needle);
  for (const gone of ["data-tier-mode", "elementMode", "Que bate", "Bate ou tipo",
    "Filtrando pelo"])
    assert.ok(!app.includes(gone), "app ainda tem: " + gone);
  assert.ok(!app.includes("state.tierElement"), "filtro não persiste no estado");
  console.log(`tier filtro elemento OK — pelo tipo: Fantasma ${fantasma.length} shiny (Mimikyu), Fada ${fada.length} (Mimikyu, sem Delcatty), Normal com ★Delcatty`);
}

// Janela do Pokémon (29/12/2026): tocar no Pokémon abre a ficha com o
// moveset inteiro — o expandido inline cortava o nome no celular
// (Aqu…, Th…). Fecha no X, tocando fora ou Esc (dialog nativo).
{
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../public/assets/styles.css", import.meta.url), "utf8");
  // Janela no HTML, com X e corpo preenchido pelo app
  assert.ok(html.includes('<dialog id="pokeDialog" class="poke-dialog"'), "sem janela");
  assert.ok(html.includes("data-poke-close"), "janela sem X");
  assert.ok(html.includes('id="pokeDialogBody"'), "janela sem corpo");
  assert.ok(html.includes('aria-labelledby="pokeDialogName"'), "janela sem rótulo");
  // Abertura por toque em qualquer [data-poke] (delegação: ficha, chip,
  // hunt, picker, tier) + fechar tocando fora
  for (const needle of ['closest("[data-poke]")', 'closest("[data-poke-close]")',
    "ev.target === ev.currentTarget", "dlg.showModal()",
    "openPoke(findEntry(opener.dataset.poke))"])
    assert.ok(app.includes(needle), "app sem: " + needle);
  assert.ok((app.match(/data-poke=/g) || []).length >= 8,
    "poucos pontos de abertura da janela");
  // Expandido inline saiu; resumo curto (contagem) continua na lista
  assert.ok(!app.includes('<details class="moveset">'), "expandido inline ainda existe");
  assert.ok(app.includes('class="moveset-btn"'), "sem botão Moveset na lista");
  // Nome do ataque inteiro: sem reticências na linha de ataque
  assert.ok(css.includes(".move-title{white-space:normal"), "nome do ataque ainda corta");
  assert.ok(!/\.move-title\{[^}]*ellipsis/.test(css), "move-title com reticências");
  assert.ok(css.includes("dialog.poke-dialog"), "janela sem desenho");
  assert.ok(css.includes("margin:auto auto 0"), "janela sem folha de baixo no celular");
  // Conteúdo conferido nos dados: Dragonite shiny 10 ataques com nome
  // inteiro, ★Delcatty passiva + área, Mega Clefable sem dados
  const movesJson = JSON.parse(readFileSync(new URL("../public/data/moves.json", import.meta.url), "utf8"));
  const withMoves = mergeCatalog(catalogJson.entries, movesJson.moves);
  const drag = withMoves.find((e) => e.dex === 149 && e.variant === "shiny");
  const dragNames = drag.moves.filter(([s]) => !/^passiv/i.test(s)).map(([, n]) => n);
  assert.deepEqual(dragNames, ["Aqua Tail", "Thunder Wave", "Slam", "Dragon Claw",
    "Dragon Breath", "Twister", "Wing Attack", "Hyper Beam", "Draco Meteor",
    "Dragon Flight"]); // o set do print dele (shiny ≠ normal)
  const del = withMoves.find((e) => e.dex === 301 && e.variant === "shiny");
  assert.ok(del.moves.some(([s, n, cd]) => s === "PASSIVA" && n.includes("Fairy Aura")));
  assert.ok(del.moves.filter(([, , cd]) => cd.includes("ÁREA")).length === 4);
  assert.equal(withMoves.find((e) => e.label === "Mega Clefable").moves, null);
  // Meu time sem moveset (pedido do Flávio, 29/12/2026): slots, chips,
  // hunts, rotação ideal e trocas não abrem a janela; o picker mantém o
  // atalho porque ali ainda se está escolhendo um Pokémon novo.
  const teamView = app.slice(app.indexOf("function viewTime()"),
    app.indexOf("// ---------- Tier List ----------"));
  assert.ok(teamView.length > 1000, "viewTime não encontrada");
  assert.ok(!teamView.includes("data-poke"), "Meu time ainda abre a janela/moveset");
  assert.ok(!teamView.includes("movesetButton"), "Meu time ainda tem botão de moveset");
  assert.equal((teamView.match(/moveset: false/g) || []).length, 1,
    "troca do Meu time sem moveset (slot usa hero próprio, sem janela)");
  assert.ok(teamView.includes("teamHunts.map(teamHuntLine)"),
    "hunts do Meu time não são pela média do time");
  assert.ok(!teamView.includes("huntLine("),
    "hunts do Meu time voltaram a ser por elemento/janela");
  assert.ok(app.includes('class="picker-view" data-poke='),
    "picker perdeu o atalho de moveset");
  assert.ok(app.includes("${pokeCard(e)}"), "Tier List perdeu a ficha/moveset");
  console.log("janela OK — abre tocando no Pokémon, nome inteiro, X/fora/Esc fecham; Meu time sem moveset");
  // Card do slot redesenhado (print 29/12/2026): hero sprite/nome/tier,
  // dano principal + mini-stats, Trocar/Editar/Meta só quando acionados,
  // sem chip repetindo elemento nem expansível amarelo cru.
  for (const needle of ["slotHero(entry)", "slotStats(s, entry)", "data-slot-panel",
    'tool("trocar"', 'tool("editar"', 'tool("meta"', "slot-weak", "team-grid",
    "slotPanels[+b.dataset.pick] = \"\""])
    assert.ok(app.includes(needle), "slot redesenhado sem: " + needle);
  for (const gone of ["slotSummaryChips", "Editar dano, held, estrela e boost</summary>",
    "Meta de melhoria</summary>", ">remover</button>"])
    assert.ok(!app.includes(gone), "slot antigo ainda tem: " + gone);
  for (const needle of [".team-grid{grid-template-columns:repeat(auto-fill",
    ".slot-stat.main strong", ".slot-tool.active", ".slot-panel{", ".slot-weak{"])
    assert.ok(css.includes(needle), "slot sem desenho: " + needle);
  assert.ok(!css.includes(".summary-chips"), "chips soltos ainda no CSS");
  // Escrita sem quebrar no meio (print 29/12/2026): mini-stats 2×2,
  // valor/rótulo/selo/tag numa linha só, sem overflow-wrap:break-word.
  for (const needle of [".slot-stats{\n  display:grid;grid-template-columns:repeat(2,minmax(0,1fr))",
    ".slot-stat strong{\n  font-size:1.02rem", "white-space:nowrap;overflow:hidden;text-overflow:ellipsis",
    ".slot-top{display:flex;align-items:center;gap:6px;margin-bottom:13px;flex-wrap:nowrap}"])
    assert.ok(css.includes(needle), "slot quebrando escrita, sem: " + needle);
  assert.ok(!css.includes("1.3fr 1.2fr .82fr .82fr"), "mini-stats voltaram pra 4 colunas estreitas");
  assert.ok(!/\.slot-stat strong\{[^}]*break-word/.test(css), "valor do slot quebrando no meio");
  console.log("slot OK — hero, mini-stats 2×2 sem quebrar escrita, painéis acionados, menor dano elegante");
}

// Conta/login introdutório (29/12/2026): passos numerados na janela,
// benefício conta × visitante, sucesso reforçando confirmar no e-mail
// e erro "email not confirmed" traduzido/orientado em pt-BR.
{
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../public/assets/styles.css", import.meta.url), "utf8");
  for (const needle of ['class="auth-steps"', "Primeira vez? Criar conta é rapidinho:",
    "link de confirmação", "spam / lixo eletrônico",
    "fica só neste aparelho", "qualquer aparelho",
    "Já tem conta? É só preencher abaixo e tocar em <b>Entrar</b>."])
    assert.ok(html.includes(needle), "janela de conta sem: " + needle);
  assert.equal((html.match(/<li>Coloque seu|<li>Abra seu e-mail|<li>Volte aqui/g) || []).length, 3,
    "passos da conta não são 3");
  for (const needle of ["authErrorText", "email not confirmed",
    "Falta confirmar seu e-mail", "Conta criada ✓ Agora falta só confirmar",
    "invalid login credentials", "E-mail ou senha não conferem",
    'el.classList.toggle("success"'])
    assert.ok(app.includes(needle), "app sem: " + needle);
  assert.ok(!app.includes('"Não entrou: " + error.message'), "erro de login cru em inglês");
  assert.ok(!app.includes('"Não criou: " + error.message'), "erro de cadastro cru em inglês");
  assert.ok(css.includes(".auth-steps"), "passos sem desenho");
  assert.ok(css.includes("#authError.success"), "sucesso sem cor própria");
  // ?v= igual em todos os lugares
  for (const src of [html, app,
    readFileSync(new URL("../public/assets/data.js", import.meta.url), "utf8")]) {
    assert.ok(!src.includes("20261230e"), "?v= antigo sobrou");
    assert.ok(src.includes("20270102a"), "?v= novo faltando");
  }
  console.log("conta OK — passos numerados, confirmar no e-mail, erros traduzidos");
}

// Estouros de escrita em celular estreito (360px, auditoria 30/12/2026):
// 1) linha de hunt (★Dragonair · Legendary · 2×) vazava do card;
// 2) nome de membro do lure (★Wigglytuff) vazava da caixinha;
// 3) última estrela do stepper caía sozinha pra segunda linha.
// Correção: chip desce de linha, nome inteiro, stepper não quebra.
{
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../public/assets/styles.css", import.meta.url), "utf8");
  // 1) Hunt: linha quebra, nome tem caixa própria que encolhe, chip inteiro
  assert.ok(/\.hunt-line\{[^}]*flex-wrap:wrap/.test(css), "linha de hunt sem quebra");
  assert.ok(css.includes(".hunt-main{flex:1 1 150px;min-width:0"),
    "nome da hunt sem caixa que encolhe");
  assert.ok(css.includes(".hunt-line .chip{flex:none;white-space:nowrap"),
    "chip da hunt quebrando no meio");
  assert.equal((app.match(/class="hunt-main"/g) || []).length, 4,
    "huntLine, média do time, hunts mapeadas e onde usar sem hunt-main");
  // 2) Lure: um por linha no celular, dano embaixo do nome inteiro
  assert.ok(css.includes(".lure{flex:1 1 100%;min-width:0"),
    "lure ainda lado a lado no celular estreito");
  assert.ok(!css.includes(".lure{min-width:138px}"), "lure estreito antigo voltou");
  assert.ok(css.includes(".lure-member .muted{display:block;white-space:nowrap"),
    "dano do lure disputando linha com o nome");
  assert.ok(!/\.lure-member>span\{[^}]*break-word/.test(css),
    "nome do lure quebrando no meio");
  // 3) Stepper de estrelas: uma linha só, botão encolhe
  assert.ok(css.includes(".star-stepper{display:flex;gap:5px;flex-wrap:nowrap}"),
    "stepper de estrelas ainda quebra de linha");
  assert.ok(/\.star-btn\{flex:1 1 0;min-width:0/.test(css),
    "botão de estrela sem encolher");
  assert.ok(!css.includes(".star-btn{min-width:48px"), "estrela fixa de 48px voltou");
  assert.ok(css.includes("minmax(min(240px,100%),1fr)"),
    "grade de controles estoura em aparelho muito estreito");
  console.log("estouros OK — hunt quebra chip, lure um por linha, stepper numa linha");
}

// Hunt Analyzer: colar o JSON preenche tudo, nada é pedido de novo
// (Flávio, 30/12/2026). Export real: chaves com espaço/maiúscula,
// valores em texto, kills em lista, XP/h não pode virar XP total.
{
  const { parseHuntAnalyzer, parseSessionValue } =
    await import("../public/assets/logic.js");
  const real = JSON.stringify({
    "Session data": "From 2026-12-30, 10:00:00 to 2026-12-30, 11:30:00",
    "Session length": "01:30h", "Loot Type": "Market",
    "Loot": "2,900,000", "Supplies": "438,000", "Balance": "2,462,000",
    "Damage": "9,840,000", "Damage/h": "6,560,000",
    "XP Gain": "6,110,000", "XP/h": "4,073,333",
    "Killed Monsters": [{ Count: 412, Name: "Mightyena" }, { Count: 38, Name: "Poochyena" }],
    "Looted Items": [{ Count: 12, Name: "Dark Gem" }],
  });
  const s = parseHuntAnalyzer(real);
  assert.equal(s.hunt, "Mightyena", "hunt vem do monstro mais morto");
  // JSON REAL do Flávio (30/12/2026), formato aninhado do jogo:
  // meta/summary/rates/loot/damage.creatures[] — nada pode se perder.
  const doFlavio = parseHuntAnalyzer(JSON.stringify({
    meta: { character: "Khda", sessionStart: 1798657265,
      exportedAt: 1798662963, durationSeconds: 5698, duration: "01:34:58" },
    summary: { totalExperience: 6410140.0, loot: 0, spent: 0, balance: 0,
      totalDamage: 113983 },
    rates: { xpPerHour: 4049931, lootPerHour: 0, spentPerHour: 0,
      balancePerHour: 0, damagePerHour: 72015 },
    loot: { totalLootGp: 0, itemizedValueSum: 0, uniqueItemTypes: 0,
      totalItemsDropped: 0, items: [] },
    damage: { totalDamage: 113983, uniqueCreatureTypes: 1,
      totalCreaturesKilled: 5,
      creatures: [{ creatureName: "Enraged Charizard", kills: 5,
        totalDamage: 113983, damageTaken: 558840, damagePerKill: 22797,
        lookType: 3119 }] },
  }));
  assert.equal(doFlavio.hunt, "Enraged Charizard", "hunt = criatura mais morta");
  assert.equal(doFlavio.minutes, 95, "5698s = 95 min");
  assert.equal(doFlavio.xp, 6410140, "XP = summary.totalExperience, não xpPerHour");
  assert.equal(doFlavio.balance, 0);
  assert.equal(doFlavio.kills, 5, "kills = damage.totalCreaturesKilled");
  assert.equal(doFlavio.damage, 113983, "dano = summary.totalDamage, não damagePerHour/Taken");
  assert.equal(doFlavio.loot, 0);
  assert.equal(doFlavio.supplies, 0);
  assert.equal(doFlavio.date, "2026-12-30", "data de meta.sessionStart (epoch)");
  assert.equal(s.minutes, 90);
  assert.equal(s.balance, 2462000);
  assert.equal(s.xp, 6110000, "XP total, não XP/h");
  assert.equal(s.kills, 450);
  assert.equal(s.damage, 9840000, "Damage total, não Damage/h");
  assert.equal(s.loot, 2900000);
  assert.equal(s.supplies, 438000);
  assert.equal(s.date, "2026-12-30");
  // Sem Balance: loot − gastos. Sem nome: kills decidem. Negativo fica.
  const semBalance = parseHuntAnalyzer({ duration: "1h15m", loot: "796k",
    supplies: 900000, kills: { Paras: 300, Venonat: 20 }, xp: "1,2kk" });
  assert.equal(semBalance.minutes, 75);
  assert.equal(semBalance.balance, -104000);
  assert.equal(semBalance.hunt, "Paras");
  assert.equal(semBalance.xp, 1200000);
  // Formato simples antigo continua valendo; lixo não lê nada.
  assert.equal(parseHuntAnalyzer({ hunt: "Paras", minutes: 45, balance: -50000 }).balance, -50000);
  assert.equal(parseHuntAnalyzer("não é json {"), null);
  assert.equal(parseHuntAnalyzer(""), null);
  assert.equal(parseSessionValue("-50k"), -50000);
  assert.equal(parseSessionValue("2kk"), 2000000);
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  assert.ok(app.includes('$("#sessionJson")?.addEventListener("input", readJson)'),
    "colar o JSON não lê sozinho");
  assert.ok(app.includes("Lido do JSON ✓"), "sem prévia do que foi lido");
  assert.ok(!app.includes('id="parseJson"'), "botão Ler JSON voltou");
  // Resumo/histórico: XP feito, gold feito e dano no fim de cada
  // sessão + totais; sessão antiga sem dano = sem dados (Flávio).
  const css = readFileSync(new URL("../public/assets/styles.css", import.meta.url), "utf8");
  for (const needle of ['id="sDamage"', "XP feito", "Gold feito", '"Dano"',
    "session-totals", "session-entry", "damageSessions",
    "x.damage != null", "sem dados"])
    assert.ok(app.includes(needle), "sessões sem: " + needle);
  for (const needle of [".session-metrics{", "repeat(3,minmax(0,1fr))",
    ".session-entry{", ".session-metric strong{"])
    assert.ok(css.includes(needle), "desenho das sessões sem: " + needle);
  console.log("hunt analyzer OK — JSON preenche hunt/min/balance/XP/kills/dano, salvar em um toque");
}

// Rotação 1,5x1,5 na calculadora bruta (30/12/2026, time de Fogo do Caio):
// 4 combos inteiro + metade (≈50% do dummy), pareamento pelo combo fraco.
{
  const { rotation15, hazard: hz, hazardLevelFor } =
    await import("../public/assets/logic.js");
  const caio = [291000, 335000, 297000, 325000, 302000, 302000];
  const rot = rotation15(caio);
  assert.deepEqual(rot.splitters, [1, 3]); // ★Torkoal e ★Infernape dividem
  assert.deepEqual(rot.lures, [458500, 464500, 464500, 464500]);
  assert.equal(rot.weakest, 458500);
  const res = hz(caio, "1,5x1,5", 537000); // H0 em R2
  assert.equal(res.closes, false);
  assert.equal(res.missing, 78500);
  assert.equal(hazardLevelFor(res.weakest, 2).level, -1);
  // Soma dos 4 combos = dano total do time (metades se completam)
  assert.equal(rot.lures.reduce((s, v) => s + v, 0),
    caio.reduce((s, v) => s + v, 0));
  // Formatos antigos intactos; app oferece o 1,5 e mostra o pareamento
  assert.deepEqual(hz(caio, "2x2x2", 0).lures, [626000, 622000, 604000]);
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const needle of ['"1,5x1,5"', "Pareamento:", "metade ≈ 50% do dummy"])
    assert.ok(app.includes(needle), "app sem 1,5: " + needle);
  console.log("rotação 1,5 OK — Caio: fraco 458,5k, faltam 78,5k pro H0/R2");
}

// Rotações em 3 camadas + DPS alvo + "tenho esse" (02/01/2027,
// inspirado no pkatools/rotacoes; composição derivada da nossa base,
// sem custo em balls por Pokémon — pedido explícito do Flávio).
{
  const { rotationLayers, nextUpgrade, rotationProgress, rotationHunts,
    dpsTarget, rotationTeam, exportBackup: expB, parseBackup: parseB }
    = await import("../public/assets/logic.js");
  const { TIER_ORDER, SR_PLUS, ROTATIONS, ROLE_OF, HUNT_REF, ROTATION_NOTES }
    = await import("../public/assets/data.js");
  const label = (e) => e.label || (e.variant === "shiny" ? "★" + e.name : e.name);
  for (const r of ROTATIONS) {
    const l = rotationLayers(merged, r.element, TIER_ORDER, SR_PLUS);
    assert.ok(l.initial.length >= 6 && l.initial.length <= 9,
      r.element + " núcleo fora de 6–9: " + l.initial.length);
    const all = [...l.initial, ...l.options, ...l.improvements];
    assert.ok(all.every((e) => e.fighting === r.element && e.variant !== "ultimate"),
      r.element + " camada com elemento errado/ultimate");
    assert.ok(l.initial.every((e) => ["T1", "T2", "T3"].includes(e.tier)),
      r.element + " núcleo com tier fora de T1–T3");
    assert.equal(new Set(l.initial.map((e) => e.dex)).size, l.initial.length,
      r.element + " núcleo repete espécie");
    assert.ok(l.improvements.some((e) => e.label === "★Smeargle " + r.element),
      r.element + " melhorias sem ★Smeargle elemental");
    assert.ok(l.improvements.filter((e) => e.variant === "mega" && e.tier)
      .every((e) => ["T1", "T2"].includes(e.tier) === false),
      r.element + " Mega com tier no lugar errado");
    assert.equal(label(nextUpgrade(l, new Set(), new Set())), "★Smeargle " + r.element,
      r.element + " próximo upgrade inicial não é o Smeargle");
    assert.ok(ROTATION_NOTES[r.element]?.pros && ROTATION_NOTES[r.element]?.cons,
      r.element + " sem vantagem/desvantagem");
    const hunts = rotationHunts(merged, r.element, SR_PLUS, TIER_ORDER, 3);
    assert.ok(hunts.every((h) => h.mult === 2 && SR_PLUS.includes(h.e.tier)),
      r.element + " onde usar fora de 2× SR+");
  }
  // Fada/Fogo batem com a referência no essencial, derivados da base
  const fada = rotationLayers(merged, "Fada", TIER_ORDER, SR_PLUS);
  for (const n of ["Mega Clefable", "★Delcatty", "★Granbull", "★Wigglytuff", "Mimikyu", "Florges"])
    assert.ok(fada.initial.some((e) => label(e) === n), "Fada núcleo sem " + n);
  for (const n of ["★Sylveon", "★Gardevoir", "★Florges", "★Mimikyu", "★Smeargle Fada"])
    assert.ok(fada.improvements.some((e) => label(e) === n), "Fada melhorias sem " + n);
  const fogo = rotationLayers(merged, "Fogo", TIER_ORDER, SR_PLUS);
  for (const n of ["★Charizard", "★Flareon", "★Ninetales", "★Rapidash", "Infernape", "Arcanine"])
    assert.ok(fogo.initial.some((e) => label(e) === n), "Fogo núcleo sem " + n);
  for (const n of ["★Magmar", "★Torkoal", "★Arcanine", "★Infernape", "★Smeargle Fogo"])
    assert.ok(fogo.improvements.some((e) => label(e) === n), "Fogo melhorias sem " + n);
  // Ideal de 6 continua a mesma regra (Meu time não diverge)
  assert.deepEqual(rotationTeam(merged, "Fada", TIER_ORDER).map(label),
    ["★Sylveon", "★Gardevoir", "★Florges", "★Mimikyu", "★Delcatty", "★Smeargle Fada"]);
  // DPS alvo: tabela da referência, papel só onde publicado
  assert.equal(dpsTarget("Off Tanker", "T1"), 50);   // Mega Clefable
  assert.equal(dpsTarget("Hard CC", "T1"), 54);      // ★Delcatty / ★Smeargle
  assert.equal(dpsTarget("Finalizador", "T2"), 50);  // ★Wigglytuff
  assert.equal(dpsTarget("Hard CC", "Legendary"), 80);
  assert.equal(dpsTarget("Finalizador", "T1"), null); // fora da tabela = sem dados
  for (const [name, role] of Object.entries(ROLE_OF)) {
    const e = merged.find((x) => label(x) === name);
    assert.ok(e, "ROLE_OF sem ficha: " + name);
    assert.ok(dpsTarget(role, e.tier), "ROLE_OF sem alvo: " + name + " " + e.tier);
  }
  // Onde usar com fonte só em Fogo/Fada
  assert.deepEqual(Object.keys(HUNT_REF).sort(), ["Fada", "Fogo"]);
  assert.equal(HUNT_REF.Fogo[0].killsH, 3000);
  // Progresso e próximo upgrade reagem a "tenho esse"/time
  const owned = new Set(["★Delcatty", "Mega Clefable"]);
  assert.deepEqual(rotationProgress(fada.initial, owned, new Set(["Mimikyu"])),
    { have: 3, total: 9, missing: 6 });
  assert.equal(label(nextUpgrade(fada, new Set(["★Smeargle Fada"]), new Set())), "★Mimikyu");
  assert.equal(nextUpgrade(fada, new Set(fada.improvements.map(label)), new Set()), null);
  // Backup round-trip carrega o "tenho esse"
  const round = parseB(expB({ owned: { "★Delcatty": true } }));
  assert.deepEqual(round.owned, { "★Delcatty": true });
  const app = readFileSync(new URL("../public/assets/app.js", import.meta.url), "utf8");
  for (const needle of ["data-owned", "Tenho esse", "Time inicial · núcleo",
    "Opções possíveis", "Onde usar", "DPS alvo por papel", "Próximo upgrade",
    "Requisitos mínimos recomendados", "state.owned"])
    assert.ok(app.includes(needle), "app sem rotações novas: " + needle);
  const css = readFileSync(new URL("../public/assets/styles.css", import.meta.url), "utf8");
  for (const needle of [".rot-grid{", ".rot-card{", ".rot-owned.on{",
    "grid-template-columns:repeat(2,minmax(0,1fr))"])
    assert.ok(css.includes(needle), "css das rotações sem: " + needle);
  console.log("rotações 3 camadas OK — 17 elementos, DPS alvo, onde usar, tenho esse");
}
