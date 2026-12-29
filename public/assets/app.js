import { CATALOG, CATALOG_COUNT, loadCatalog, spriteUrls, TIER_ORDER, SR_PLUS, BALL_REF, POKELOG_ROUTE, ROTATIONS, MAPPED_HUNTS } from "./data.js?v=20261229c";
import { multiplier, runeStatus, shardPlan, hazard, clamp, stats, fmt, fmtK, TYPES,
  STAGES, stageRemaining, stageComplete, heldCost, heldTierOf, starCost, boostCost,
  ballPlan, sessionGroups, exportBackup, parseBackup } from "./logic.js?v=20261229c";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LS_KEY = "alliancehub-state-v1";

const slotDefault = () => ({ name: "", damage: "", held: "Attack T4", star: 0, boost: 0,
  targetHeld: "", targetStar: "", targetBoost: "" });
const defaultState = () => ({
  profile: { char: "", world: "", level: "", rune: 0, balance: 0 },
  pokelogs: {},            // id -> true (feito) — legado/checklist
  pokelogStages: {},       // id -> {n1,n2,n3,s1}
  shardStock: 0, shardPrice: "",
  team: Array.from({ length: 6 }, slotDefault),
  sessions: [],            // {hunt, minutes, balance, xp, date}
  ballLogs: [],            // {pokemon, tier, balls}
  ballCounter: { name: "", count: 0 },
  ballCarry: { tier: "Super Rare", carry: "" },
  hazard: { format: "3x3", damages: ["", "", "", "", "", ""], required: "", rune: 0, precision: "" },
  hazardScenarios: [],     // {name, format, damages, required, rune, precision}
  craft: { fragment: "", items: "", stone: "", qty: 1 },
  quests: [],              // {name, note, done}
  tool: "hunts",
  prices: { heldT1: "", heldT2: "", heldT3: "", heldT4: "", heldT5: "", heldT6: "",
    diamond: "", ball: "", starDiamonds: "", starKk: "", boostKk: "" },
});
/** Estado salvo antigo/importado nunca quebra a tela: funde com os defaults. */
function normalizeState(raw) {
  const d = defaultState(), s = (raw && typeof raw === "object") ? raw : {};
  const out = { ...d, ...s };
  for (const k of ["profile", "hazard", "craft", "prices", "ballCounter", "ballCarry"])
    out[k] = { ...d[k], ...(s[k] && typeof s[k] === "object" ? s[k] : {}) };
  out.hazard.damages = Array.from({ length: 6 }, (_, i) => s.hazard?.damages?.[i] ?? "");
  out.team = Array.from({ length: 6 }, (_, i) => ({ ...slotDefault(), ...(s.team?.[i] || {}) }));
  for (const k of ["sessions", "ballLogs", "hazardScenarios", "quests"])
    out[k] = Array.isArray(s[k]) ? s[k] : [];
  for (const k of ["pokelogs", "pokelogStages"])
    out[k] = (s[k] && typeof s[k] === "object") ? s[k] : {};
  return out;
}
let state = loadLocal();
let user = null, supabase = null, saveTimer = null, tab = "inicio";
let huntElement = "Fada", rotationElement = "Terra", finderMode = "poke", sessionQuery = "";

function loadLocal() {
  try { return normalizeState(JSON.parse(localStorage.getItem(LS_KEY) || "{}")); }
  catch { return defaultState(); }
}
function persist() {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
  if (user && supabase) {
    $("#syncBadge").textContent = "salvando…";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const { error } = await supabase.from("user_state")
        .upsert({ user_id: user.id, state, updated_at: new Date().toISOString() });
      $("#syncBadge").textContent = error ? "erro ao salvar" : "salvo na conta ✓";
    }, 600);
  }
}
const num = (v, max = 1e9) => clamp(v, 0, max, 0);
const entryName = (e) => e.label || (e.variant === "shiny" ? "★" + e.name : e.name);
const findEntry = (label) => CATALOG.find((e) => entryName(e) === label);
const findByName = (name) => {
  const q = String(name || "").trim().toLowerCase().replace(/^★/, "");
  return CATALOG.find((e) => e.variant === "shiny" && e.name.toLowerCase() === q)
    || CATALOG.find((e) => e.name.toLowerCase() === q);
};
const kk = (v) => v === null || v === undefined ? "sem dados"
  : Number(v).toFixed(2).replace(".", ",") + "kk";
// Sprite com fallback em cadeia (jsDelivr → raw GitHub → espécie base →
// inicial do nome). Nunca imagem quebrada; estrela dourada só no nome.
function spriteImg(e, cls = "mini") {
  const urls = spriteUrls(e);
  return `<span class="${cls}"><img data-sprite data-urls="${esc(urls.join("|"))}" src="${esc(urls[0])}"
    alt="" loading="lazy" decoding="async" width="96" height="96"></span>`;
}
const dexImg = (dex, cls = "mini") => spriteImg({ dex, variant: "normal" }, cls);
document.addEventListener("error", (ev) => {
  const img = ev.target;
  if (!(img instanceof HTMLImageElement) || !img.hasAttribute("data-sprite")) return;
  const urls = (img.dataset.urls || "").split("|").filter(Boolean);
  const next = (+img.dataset.step || 0) + 1;
  if (urls[next]) { img.dataset.step = next; img.src = urls[next]; } else img.remove();
}, true);
document.addEventListener("load", (ev) => {
  const img = ev.target;
  if (img instanceof HTMLImageElement && img.hasAttribute("data-sprite"))
    img.closest(".avatar")?.classList.add("has-img");
}, true);

// ---------- Auth / config ----------
async function initAuth() {
  const cfg = window.PKA_CONFIG || null; // assets/config.js (chave pública)
  if (!cfg?.supabaseUrl || !cfg?.supabaseAnonKey) {
    $("#demoBanner").hidden = false;
    $("#authBtn").textContent = "Entrar (demo)";
    return;
  }
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  supabase = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey); // só anon key pública; RLS protege
  const { data } = await supabase.auth.getSession();
  await setUser(data.session?.user || null);
  supabase.auth.onAuthStateChange(async (_e, session) => setUser(session?.user || null));
}
async function setUser(u) {
  const changed = u?.id !== user?.id;
  user = u;
  $("#authBtn").textContent = user ? "Sair" : "Entrar";
  $("#syncBadge").textContent = user ? (user.email || "logado") : "visitante";
  if (user && changed) {
    const { data, error } = await supabase.from("user_state").select("state").eq("user_id", user.id).maybeSingle();
    if (!error && data?.state) { state = normalizeState(data.state); localStorage.setItem(LS_KEY, JSON.stringify(state)); }
    else if (!error) persist(); // primeira vez: sobe o estado local pra conta
    render();
  }
}
function authMsg(t) { $("#authError").textContent = t || ""; }
$("#authBtn").addEventListener("click", async () => {
  if (user && supabase) { await supabase.auth.signOut(); return; }
  authMsg(supabase ? "" : "Login não configurado neste deploy ainda (ver README).");
  $("#authDialog").showModal();
});
$("#closeAuth").addEventListener("click", () => $("#authDialog").close());
$("#authForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (!supabase) return authMsg("Login não configurado neste deploy ainda.");
  const { error } = await supabase.auth.signInWithPassword({
    email: $("#authEmail").value.trim(), password: $("#authPassword").value });
  if (error) authMsg("Não entrou: " + error.message);
  else $("#authDialog").close();
});
$("#signupBtn").addEventListener("click", async () => {
  if (!supabase) return authMsg("Login não configurado neste deploy ainda.");
  const { error } = await supabase.auth.signUp({
    email: $("#authEmail").value.trim(), password: $("#authPassword").value,
    options: { emailRedirectTo: location.origin } });
  authMsg(error ? "Não criou: " + error.message : "Conta criada ✓ Confira seu e-mail para confirmar, depois entre.");
});
$("#googleBtn").addEventListener("click", async () => {
  if (!supabase) return authMsg("Login não configurado neste deploy ainda.");
  const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin } });
  if (error) authMsg("Google não abriu: " + error.message + " (provedor pode estar desativado no Supabase)");
});
$("#resetBtn").addEventListener("click", async () => {
  if (!supabase) return authMsg("Login não configurado neste deploy ainda.");
  const email = $("#authEmail").value.trim();
  if (!email) return authMsg("Digite seu e-mail primeiro.");
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
  authMsg(error ? error.message : "Link de redefinição enviado ✓");
});

// ---------- Navegação ----------
const TABS = [["inicio", "Início"], ["pokelogs", "Pokélogs"], ["time", "Meu time"],
  ["tier", "Tier List"], ["sessoes", "Sessões de hunt"], ["ferramentas", "Ferramentas"]];
const TOOLS = [["hunts", "Hunts por elemento"], ["rotacoes", "Rotações · Hunt Finder"],
  ["hazard", "Dano & Hazard"], ["balls", "Balls & médias"], ["craft", "Craft de boost"],
  ["quests", "Quests"], ["precos", "Preços do servidor"], ["links", "Links"], ["backup", "Backup"]];
function renderNav() {
  $("#mainNav").innerHTML = TABS.map(([id, label]) =>
    `<button type="button" data-tab="${id}" class="${tab === id ? "active" : ""}">${label}</button>`).join("");
  $("#mainNav").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => { tab = b.dataset.tab; render(); }));
}
$("#globalSearch").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) return;
  const tool = TOOLS.find(([, l]) => l.toLowerCase().includes(q));
  if (tool) { tab = "ferramentas"; state.tool = tool[0]; render(); return; }
  const t = TABS.find(([, l]) => l.toLowerCase().includes(q));
  if (t) { tab = t[0]; render(); return; }
  if (CATALOG.some((c) => entryName(c).toLowerCase().includes(q))) { tab = "tier"; render(q); }
});

// ---------- Domínio compartilhado ----------
function logStages(id) {
  if (state.pokelogStages[id]) return state.pokelogStages[id];
  return state.pokelogs[id] ? { n1: true, n2: true, n3: true, s1: true } : {};
}
function nextLog() { return POKELOG_ROUTE.find((l) => !stageComplete(logStages(l.id))) || null; }
function teamEntries() { return state.team.map((s, i) => ({ slot: s, i, entry: findEntry(s.name) })).filter((t) => t.entry); }
function bestHunts(element, fairyAura, limit = 6) {
  return CATALOG.filter((e) => e.variant === "shiny" && SR_PLUS.includes(e.tier) && e.types.length)
    .map((e) => ({ e, mult: multiplier(element, e.types, { fairyAura }) }))
    .filter((h) => h.mult >= 1.5)
    .sort((a, b) => b.mult - a.mult || TIER_ORDER.indexOf(a.e.tier) - TIER_ORDER.indexOf(b.e.tier)
      || a.e.name.localeCompare(b.e.name))
    .slice(0, limit);
}
const sourceSeal = (e) => e.source === "wiki" ? '<span class="chip ok">wiki oficial</span>'
  : e.source ? '<span class="chip">comunidade</span>' : "";
function pokeCard(e, extra = "") {
  const name = entryName(e).replace("★", '<span class="star">★</span>');
  return `<div class="poke"><div class="avatar" aria-hidden="true"><span class="initial">${esc(e.name[0])}</span>${spriteImg(e, "avatar-img")}</div>
    <div><strong>${name}</strong> ${e.tier ? `<span class="chip gold">${esc(e.tier)}</span>` : '<span class="chip">sem dados</span>'} ${sourceSeal(e)}
    <div class="muted">#${e.dex}${e.types.length ? " · " + esc(e.types.join("/")) : ""}${e.fighting ? " · bate " + esc(e.fighting) + (e.fightingAssumed ? " (pelo tipo)" : "") : ""} · gen ${e.gen}${e.hp ? " · HP " + e.hp : ""}${e.level ? " · lvl " + e.level : ""}</div>
    ${e.note ? `<div class="muted">${esc(e.note)}</div>` : ""}${extra}
    ${e.moves ? `<details><summary>Moveset</summary>${e.moves.map((m) => `<div>${esc(m)}</div>`).join("")}</details>` : ""}
    </div></div>`;
}
const huntLine = (h) => `<p>${spriteImg(h.e)} ${esc(entryName(h.e))} <span class="chip gold">${h.mult}×</span>
  <span class="muted">${esc(h.e.tier)} · ${esc(h.e.types.join("/"))}${MAPPED_HUNTS.includes(h.e.name) ? " · mapeada" : ""}</span></p>`;

// ---------- Início ----------
function viewInicio() {
  const p = state.profile, r = runeStatus(num(p.balance), clamp(p.rune, 0, 5));
  const next = nextLog(), team = teamEntries();
  const el = team[0]?.entry.fighting;
  const hunts = el ? bestHunts(el, team.some((t) => t.entry.fairyAura || t.entry.fighting === "Fada")) : [];
  const s = stats(state.sessions.map((x) => x.minutes ? x.balance / (x.minutes / 60) : 0));
  const damages = state.team.map((x) => num(x.damage));
  const hz3 = hazard(damages, "3x3", 0), hz2 = hazard(damages, "2x2x2", 0);
  return `<div class="grid">
    <section class="card"><h2>Personagem</h2>
      <label>Char <input data-bind="profile.char" value="${esc(p.char)}" maxlength="40" placeholder="nome do char"></label>
      <div class="row"><label>Mundo <input data-bind="profile.world" value="${esc(p.world)}" maxlength="30" placeholder="seu mundo"></label>
      <label>Level <input data-bind="profile.level" type="number" min="1" max="2000" value="${esc(p.level)}"></label></div>
      <p class="muted">${user ? "Dados salvos na sua conta, isolados dos outros usuários." : "Visitante: dados só neste aparelho. Entre para salvar na conta."}</p>
    </section>
    <section class="card"><h2>Pokélogs &amp; runa</h2>
      <p><span class="big">${fmt(p.balance)}/${fmt(r.cost || p.balance)}</span> pts · runa de Attack nível ${clamp(p.rune, 0, 5)}</p>
      <div class="bar"><i style="width:${r.cost ? Math.min(100, num(p.balance) / r.cost * 100) : 100}%"></i></div>
      <p>${r.cost ? `Faltam <strong>${fmt(r.missing)} pts</strong> pra runa ${r.next} (comprar gasta os pontos).` : "Runa no máximo ✓"}</p>
      ${next ? `<p>Próximo log: ${(next.dexes || []).map((d) => dexImg(d)).join("")} <strong>${esc(next.name)}</strong> (+${stageRemaining(logStages(next.id))} pts restantes${next.shard ? "" : ", sem gastar shard"})</p>` : ""}
      <button class="btn primary" data-goto="pokelogs">Abrir Pokélogs</button>
    </section>
    <section class="card"><h2>Meu time</h2>
      ${team.length ? team.map((t) => `<span class="chip">${spriteImg(t.entry)}${esc(entryName(t.entry))} · ${esc(t.entry.fighting)}</span>`).join("")
        : `<p class="muted">Nenhum Pokémon ainda (máx. 6).</p>`}
      ${damages.some((d) => d > 0) ? `<p class="muted">Hazard — lure mais fraco: 3x3 <strong>${fmtK(hz3.weakest)}</strong> · 2x2x2 <strong>${fmtK(hz2.weakest)}</strong></p>` : ""}
      ${hunts.length ? `<p>Melhores hunts SR+ do elemento ${esc(el)}:</p>${hunts.slice(0, 3).map(huntLine).join("")}` : ""}
      <button class="btn" data-goto="time">Montar time</button>
    </section>
    <section class="card"><h2>Sessões de hunt</h2>
      <p>${state.sessions.length ? `${state.sessions.length} sessão(ões) · balance/h médio <strong>${fmtK(s?.mean)}</strong>` : "Nenhuma sessão registrada ainda."}</p>
      <button class="btn" data-goto="sessoes">Registrar sessão</button>
      <h3>Ferramentas</h3>
      <div class="row">${TOOLS.slice(0, 5).map(([id, l]) =>
        `<button class="btn small" data-tool="${id}">${l}</button>`).join("")}</div>
    </section>
  </div>`;
}

// ---------- Pokélogs unificado ----------
function viewPokelogs() {
  const p = state.profile, r = runeStatus(num(p.balance), clamp(p.rune, 0, 5));
  const next = nextLog();
  const freePoints = next && !next.shard ? stageRemaining(logStages(next.id)) : 0;
  const plan = shardPlan(r.missing, { freePoints, stock: num(state.shardStock) });
  const routeRemaining = POKELOG_ROUTE.reduce((sum, l) => sum + stageRemaining(logStages(l.id)), 0);
  return `<div class="grid">
    <section class="card"><h2>Saldo &amp; runa</h2>
      <p><span class="big">${fmt(p.balance)}/${fmt(r.cost)}</span> · faltam <strong>${fmt(r.missing)}</strong></p>
      <div class="bar"><i style="width:${r.cost ? Math.min(100, num(p.balance) / r.cost * 100) : 100}%"></i></div>
      <div class="row">
        <label>Saldo de pontos <input data-bind="profile.balance" type="number" min="0" max="100000" value="${esc(p.balance)}"></label>
        <label>Runa atual <select data-bind="profile.rune">${[0,1,2,3,4,5].map((n) =>
          `<option ${clamp(p.rune,0,5)===n?"selected":""}>${n}</option>`).join("")}</select></label>
      </div>
      <button class="btn primary" id="buyRune" ${r.canBuy ? "" : "disabled"}>Comprar runa ${r.next} (−${fmt(r.cost)} pts)</button>
      <p class="muted">Comprar gasta os pontos. Etapa já coletada não rende de novo — confira a 1ª medalha.</p>
      <p class="muted">Rota restante: <strong>${routeRemaining} pts</strong> em ${POKELOG_ROUTE.filter((l) => !stageComplete(logStages(l.id))).length} log(s).</p>
    </section>
    <section class="card"><h2>Plano de shards</h2>
      ${next ? `<p>Próximo log: ${(next.dexes || []).map((d) => dexImg(d)).join("")} <strong>${esc(next.name)}</strong>
        (+${stageRemaining(logStages(next.id))} pts restantes${next.shard ? ", usa shard " + esc(next.shard) : ", sem gastar shard"})</p>` : "<p>Rota completa ✓</p>"}
      <p>Depois dele faltam <strong>${fmt(plan.afterFree)} pts</strong> → plano de <strong>${plan.shards} shards</strong>
         (≈+${fmt(plan.estimatedPoints)} pts, estimativa) · comprar <strong>${plan.toBuy}</strong> descontando o estoque.</p>
      <div class="row">
        <label>Estoque de shards <input data-bind="shardStock" type="number" min="0" max="10000" value="${esc(state.shardStock)}"></label>
        <label>Preço da shard (kk) <input data-bind="shardPrice" type="number" min="0" step="0.01" value="${esc(state.shardPrice)}" placeholder="estimativa"></label>
      </div>
      ${state.shardPrice ? `<p>Custo estimado: <strong>${kk(plan.toBuy * num(state.shardPrice))}</strong> <span class="chip">estimativa</span></p>` : ""}
      <p class="muted">Antes de farmar: confirme Shiny Buff 100% + Pokélog Boost ligados.</p>
    </section>
    <section class="card"><h2>Rota em checklist · editor por etapa</h2>
      <p class="muted">Normal +1/+3/+6 = 10 pts · Shiny 1ª +2 · rota = normal + 1ª shiny = 12/log.
      Log antigo parcial: marque só as etapas já feitas — o restante recalcula sozinho.</p>
      ${POKELOG_ROUTE.map((l) => { const st = logStages(l.id), done = stageComplete(st);
        return `<div class="logrow">
        <label style="margin:0"><input type="checkbox" data-log="${l.id}" ${done ? "checked" : ""}>
          ${(l.dexes || []).map((d) => dexImg(d)).join("")} <strong>${esc(l.name)}</strong></label>
        <span class="chip ${done ? "ok" : "gold"}">${done ? "✓ feito" : "+" + stageRemaining(st) + " pts"}</span>
        <span class="muted">${esc(l.note || (l.shard ? "Shard " + l.shard : "sem shard"))}</span>
        <div class="row stages">${STAGES.map((s) =>
          `<label class="stage"><input type="checkbox" data-stage="${l.id}:${s.id}" ${st[s.id] ? "checked" : ""}> ${s.label} +${s.points}</label>`).join("")}
        </div></div>`; }).join("")}
    </section>
  </div>`;
}

// ---------- Meu time + melhorias ----------
function improvementRows() {
  const prices = {}; for (let t = 1; t <= 6; t++) prices[t] = state.prices["heldT" + t];
  return teamEntries().map(({ slot: s, i, entry }) => {
    const held = heldCost(heldTierOf(s.held), num(s.targetHeld) || heldTierOf(s.held), prices);
    const star = starCost(num(s.star), num(s.targetStar) || num(s.star),
      { diamondsPerStar: state.prices.starDiamonds, kkPerStar: state.prices.starKk });
    const boost = boostCost(num(s.boost), num(s.targetBoost) || num(s.boost), state.prices.boostKk);
    const parts = [held.cost, star.kk, boost.kk];
    const totalKk = parts.every((v) => v !== null) ? parts.reduce((a, b) => a + b, 0) : null;
    const wants = held.cost > 0 || star.stars > 0 || boost.points > 0 || held.missingPrices.length;
    return { s, i, entry, held, star, boost, totalKk, wants };
  }).filter((r) => r.wants);
}
function viewTime() {
  const options = CATALOG.filter((e) => e.tier || e.variant === "mega")
    .map((e) => `<option value="${esc(entryName(e))}">`).join("");
  const team = teamEntries();
  const el = team[0]?.entry.fighting;
  const fairy = team.some((t) => t.entry.fairyAura || t.entry.fighting === "Fada");
  const hunts = el ? bestHunts(el, fairy) : [];
  const damages = state.team.map((s) => num(s.damage));
  const hz3 = hazard(damages, "3x3", 0), hz2 = hazard(damages, "2x2x2", 0);
  const filled = damages.filter((d) => d > 0);
  const weakestIdx = filled.length ? damages.indexOf(Math.min(...filled)) : -1;
  const swap = el ? CATALOG.filter((e) => e.variant === "shiny" && e.fighting === el && e.tier &&
      !team.some((t) => entryName(t.entry) === entryName(e)))
    .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier))[0] : null;
  const swapBalls = swap ? (BALL_REF[swap.tier] || null) : null;
  const swapKk = swapBalls && num(state.prices.ball) ? swapBalls * num(state.prices.ball) : null;
  const rows = improvementRows();
  const candidates = [
    ...rows.filter((r) => r.totalKk !== null).map((r) => ({ label: "Melhorar " + entryName(r.entry), kk: r.totalKk })),
    ...(swapKk !== null ? [{ label: "Trocar por " + entryName(swap), kk: swapKk }] : []),
  ].sort((a, b) => a.kk - b.kk);
  return `<datalist id="pokeList">${options}</datalist><div class="grid">
    ${state.team.map((s, i) => `<section class="card"><h3>Slot ${i + 1}</h3>
      <label>Pokémon <input data-team="${i}" data-field="name" list="pokeList" value="${esc(s.name)}" maxlength="60" placeholder="★Delcatty"></label>
      ${findEntry(s.name) ? pokeCard(findEntry(s.name)) : '<p class="muted">Escolha da lista (máx. 6 no time).</p>'}
      <div class="row">
        <label>Dano dummy (final, com held) <input data-team="${i}" data-field="damage" type="number" min="0" value="${esc(s.damage)}" placeholder="210000"></label>
        <label>Held <input data-team="${i}" data-field="held" value="${esc(s.held)}" maxlength="30"></label>
        <label>Estrelas <input data-team="${i}" data-field="star" type="number" min="0" max="5" value="${esc(s.star)}"></label>
        <label>Boost <input data-team="${i}" data-field="boost" type="number" min="0" max="100" value="${esc(s.boost)}"></label>
      </div>
      <details><summary>Meta de melhoria</summary><div class="row">
        <label>Held alvo (tier) <input data-team="${i}" data-field="targetHeld" type="number" min="0" max="6" value="${esc(s.targetHeld)}" placeholder="5"></label>
        <label>Estrela alvo <input data-team="${i}" data-field="targetStar" type="number" min="0" max="5" value="${esc(s.targetStar)}"></label>
        <label>Boost alvo <input data-team="${i}" data-field="targetBoost" type="number" min="0" max="100" value="${esc(s.targetBoost)}"></label>
      </div></details>
      ${num(s.boost) > 70 || num(s.targetBoost) > 70 ? '<p class="muted">Boost acima de +70: método muda, custo/chance <strong>sem dados</strong> — cálculo para em +70.</p>' : ""}
    </section>`).join("")}
    <section class="card"><h2>O que o time caça</h2>
      ${el ? `<p>Elemento principal: <strong>${esc(el)}</strong>${fairy ? " · Fairy Aura: 2× em todo Dragão" : ""}</p>
        ${hunts.map(huntLine).join("") || '<p class="muted">Sem hunt SR+ a 1,5×+ nesse elemento na base.</p>'}
        <p class="muted">Só Super Rare pra cima, multiplicador líquido (sem 4×).</p>`
        : '<p class="muted">Monte o time para ver as hunts.</p>'}
      <h3>Hazard com esse dano</h3>
      <p>3x3 lures: <strong>${hz3.lures.map(fmtK).join(" · ")}</strong> (fraco ${fmtK(hz3.weakest)}) ·
         2x2x2: <strong>${hz2.lures.map(fmtK).join(" · ")}</strong> (fraco ${fmtK(hz2.weakest)})</p>
      <p class="muted">O lure mais fraco manda. Nível exato: calculadora bruta em Ferramentas.</p>
    </section>
    <section class="card"><h2>Melhorias futuras · melhorar × trocar</h2>
      ${rows.length ? rows.map((r) => `<p>${spriteImg(r.entry)} <strong>${esc(entryName(r.entry))}</strong> —
        held ${kk(r.held.cost)}${r.held.missingPrices.length ? ` (falta preço T${r.held.missingPrices.join(", T")})` : ""} ·
        estrela ${r.star.diamonds === null ? "sem dados" : r.star.diamonds + " Diamonds"} + ${kk(r.star.kk)} ·
        boost ${kk(r.boost.kk)}${r.boost.over70 ? " (só até +70)" : ""} ·
        <strong>total ${kk(r.totalKk)}</strong></p>`).join("")
        : '<p class="muted">Defina uma meta (held/estrela/boost alvo) num slot para comparar.</p>'}
      ${swap ? `<h3>Melhor troca</h3>${pokeCard(swap)}
        <p class="muted">Mais forte do elemento fora do time${weakestIdx >= 0 ? `, no lugar do slot ${weakestIdx + 1} (menor dano)` : ""}.
        Balls de referência: ~${fmt(swapBalls || 0)} <span class="chip">estimativa</span>${swapKk !== null ? ` ≈ <strong>${kk(swapKk)}</strong>` : " · preencha o preço da ball pra virar kk"}</p>` : ""}
      ${candidates.length ? `<p class="verdict">Melhor custo-benefício agora: <strong>${esc(candidates[0].label)}</strong> · ${kk(candidates[0].kk)} <span class="chip">estimativa</span></p>`
        : '<p class="muted">Preencha preços em Ferramentas → Preços do servidor para o veredito em kk.</p>'}
      <p class="muted">Held sequencial sem revenda; estrela = Diamonds + kk; ganho de dano não é inventado — compare com o dummy depois.</p>
    </section>
  </div>`;
}

// ---------- Tier List ----------
const TIER_LABEL = { Mythic: "Mythic", Legendary: "Legendary · Lendário",
  "Ultra Rare": "Ultra Rare", "Super Rare": "Super Rare" };
function viewTier(q = "") {
  const variant = viewTier.variant || "shiny";
  const list = CATALOG.filter((e) => e.variant === variant && (variant === "ultimate" || e.tier))
    .filter((e) => !q || entryName(e).toLowerCase().includes(q))
    .sort((a, b) => a.dex - b.dex);
  const groups = variant === "ultimate"
    ? [{ tier: "Ultimate (indisponível)", items: list }]
    : TIER_ORDER.map((t) => ({ tier: t, items: list.filter((e) => e.tier === t) }))
      .filter((g) => g.items.length);
  return `<section class="card"><div class="row spread"><h2>Tier List</h2>
    <span class="chip">fonte atual · base ${CATALOG_COUNT || CATALOG.length} registros</span></div>
    <div class="row">${[["normal", "Normal"], ["shiny", "★ Shiny"], ["mega", "Mega"], ["ultimate", "Ultimate (indisponível)"]]
      .map(([v, l]) => `<button class="btn small ${variant === v ? "primary" : ""}" data-variant="${v}">${l}</button>`).join("")}</div>
    <p class="muted">Normal e ★Shiny separados; estrela dourada no nome. Sem tier em fonte atual = fora da lista.
    Ultimate separado (indisponível). Selo mostra a fonte de cada ficha.</p>
    ${groups.map((g, i) => `<section class="tier-section">
      <div class="tier-head tier-${Math.min(i, 6)}"><h3>${esc(TIER_LABEL[g.tier] || g.tier)}</h3>
      <span class="chip">${g.items.length} Pokémon</span></div>
      <div class="grid">${g.items.map((e) => `<div class="card">${pokeCard(e)}</div>`).join("")}</div>
    </section>`).join("") || '<p class="muted">Nada nesse filtro.</p>'}
  </section>`;
}

// ---------- Sessões de hunt ----------
function viewSessoes() {
  const rows = state.sessions.map((s, i) => ({ ...s, i, perH: s.minutes ? s.balance / (s.minutes / 60) : 0, xpH: s.minutes ? s.xp / (s.minutes / 60) : 0 }));
  const groups = sessionGroups(state.sessions);
  const best = groups[0];
  const s = stats(rows.map((r) => r.perH));
  const shown = rows.filter((r) => !sessionQuery || r.hunt.toLowerCase().includes(sessionQuery));
  return `<div class="grid">
    <section class="card"><h2>Como funciona</h2><ol>
      <li>Cole o JSON do Hunt Analyzer <em>ou</em> preencha manual.</li>
      <li>Confira a prévia (balance/h e XP/h).</li><li>Registre — fica salvo ${user ? "na sua conta" : "neste aparelho"}.</li></ol>
      <label>JSON do Hunt Analyzer <textarea id="sessionJson" rows="4" maxlength="20000" placeholder='{"hunt":"Mightyena","minutes":60,"balance":2000000,"xp":1200000}'></textarea></label>
      <button class="btn" id="parseJson">Ler JSON</button> <span id="jsonMsg" class="muted"></span>
      <div class="row">
        <label>Hunt <input id="sHunt" maxlength="60"></label>
        <label>Minutos <input id="sMin" type="number" min="1" max="10080"></label>
        <label>Balance <input id="sBal" type="number" min="0"></label>
        <label>XP <input id="sXp" type="number" min="0"></label>
      </div>
      <p id="sessionPreview" class="muted"></p>
      <button class="btn primary" id="addSession">Registrar sessão</button>
    </section>
    <section class="card"><h2>Resumo</h2>
      ${rows.length ? `<p>Melhor farm: ${findByName(best.hunt) ? spriteImg(findByName(best.hunt)) : ""} <strong>${esc(best.hunt)}</strong> · ${fmtK(best.perH)}/h (média de ${best.n} sessão(ões))</p>
        <p>Balance/h médio <strong>${fmtK(s.mean)}</strong> · mediana ${fmtK(s.median)} · total ${fmtK(rows.reduce((a, r) => a + r.balance, 0))} ·
        tempo ${fmt(rows.reduce((a, r) => a + r.minutes, 0))} min</p>
        <h3>Ranking por hunt</h3>${groups.map((g) =>
          `<p>${findByName(g.hunt) ? spriteImg(findByName(g.hunt)) : ""} ${esc(g.hunt)} · ${fmtK(g.perH)}/h · XP/h ${fmtK(g.xpH)} <span class="muted">(${g.n}×)</span></p>
           <div class="huntbar"><i style="width:${best.perH ? g.perH / best.perH * 100 : 0}%"></i></div>`).join("")}
        <details open><summary>Histórico (${rows.length})</summary>
          <label>Buscar <input id="sessionSearch" value="${esc(sessionQuery)}" maxlength="60" placeholder="nome da hunt"></label>
          <table>${shown.map((r) => `<tr><td>${esc(r.date || "")}</td>
            <td>${findByName(r.hunt) ? spriteImg(findByName(r.hunt)) : ""} ${esc(r.hunt)}</td><td>${fmt(r.minutes)} min</td>
            <td>${fmtK(r.balance)} · ${fmtK(r.perH)}/h</td>
            <td><button class="btn small ghost" data-del-session="${r.i}">apagar</button></td></tr>`).join("")}
          </table>${shown.length ? "" : '<p class="muted">Nada nessa busca.</p>'}</details>`
        : '<p class="muted">Nenhuma sessão ainda. Registre a primeira ao lado.</p>'}
    </section>
  </div>`;
}

// ---------- Ferramentas ----------
function toolHunts() {
  const hunts = bestHunts(huntElement, huntElement === "Fada", 60);
  const two = hunts.filter((h) => h.mult === 2), half = hunts.filter((h) => h.mult === 1.5);
  return `<h2>Hunts por elemento</h2>
    <p class="muted">Só Super Rare pra cima, multiplicador líquido (sem 4×; Fada bate 2× em todo Dragão).</p>
    <div class="row">${TYPES.map((t) =>
      `<button class="btn small ${huntElement === t ? "primary" : ""}" data-hunt-element="${esc(t)}">${esc(t)}</button>`).join("")}</div>
    <h3>${esc(huntElement)} a 2× (${two.length})</h3>${two.map(huntLine).join("") || '<p class="muted">Nenhuma na base.</p>'}
    <h3>${esc(huntElement)} a 1,5× (${half.length})</h3>${half.map(huntLine).join("") || '<p class="muted">Nenhuma na base.</p>'}
    <p class="muted">Kill/h e mapa ficam na fonte da comunidade — <button class="btn small ghost" data-tool="rotacoes">abrir Hunt Finder</button></p>`;
}
function toolRotacoes() {
  const modes = [["poke", "Achar poke"], ["rotacao", "Pela rotação"], ["ranking", "Ranking kill/h (mapeadas)"]];
  let body = "";
  if (finderMode === "poke") {
    const targets = CATALOG.filter((e) => e.variant === "shiny" && SR_PLUS.includes(e.tier));
    body = `<label>Pokémon da hunt (SR+) <input id="finderPoke" list="finderList" maxlength="60" placeholder="★Mightyena"></label>
      <datalist id="finderList">${targets.map((e) => `<option value="${esc(entryName(e))}">`).join("")}</datalist>
      <div id="finderResult"><p class="muted">Escolha um Pokémon: mostro quais elementos batem 2×/1,5× nele e as rotações desses elementos.</p></div>`;
  } else if (finderMode === "rotacao") {
    const hunts = bestHunts(rotationElement, rotationElement === "Fada", 12);
    body = `<div class="row">${ROTATIONS.map((r) =>
      `<button class="btn small ${rotationElement === r.element ? "primary" : ""}" data-rotation="${esc(r.element)}">${esc(r.element)} #${r.rank}${r.score ? " · " + r.score : ""}</button>`).join("")}</div>
      <h3>Rotação ${esc(rotationElement)}</h3>
      ${hunts.map(huntLine).join("") || '<p class="muted">Sem hunt SR+ a 1,5×+ na base.</p>'}
      <p class="muted">Ranking das rotações: cobertura SR+, qualidade, custo e membros (referência da comunidade).</p>`;
  } else {
    const mapped = MAPPED_HUNTS.map((name) => findByName(name)).filter(Boolean)
      .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
    body = `<p class="muted">Só hunts mapeadas (${mapped.length} na base). Kill/h exato: <strong>sem dados aqui</strong> —
      não inventamos; confira na fonte ao vivo.</p>
      ${mapped.map((e) => `<p>${spriteImg(e)} ${esc(entryName(e))} <span class="chip gold">${esc(e.tier)}</span>
        <span class="muted">${esc(e.types.join("/"))} · kill/h sem dados</span></p>`).join("")}
      <p><a href="https://pkatools.com.br/hunts" target="_blank" rel="noopener noreferrer">Hunt Finder da comunidade ↗</a> ·
         <a href="https://alliancestats.com/" target="_blank" rel="noopener noreferrer">AllianceStats ↗</a></p>`;
  }
  return `<h2>Rotações · Hunt Finder</h2>
    <div class="row">${modes.map(([id, l]) =>
      `<button class="btn small ${finderMode === id ? "primary" : ""}" data-finder-mode="${id}">${l}</button>`).join("")}</div>${body}`;
}
function toolHazard() {
  const hz = state.hazard;
  const res = hazard(hz.damages.map((d) => num(d)), hz.format, num(hz.required));
  const pct = num(hz.required) ? Math.min(100, res.weakest / num(hz.required) * 100) : 0;
  return `<h2>Dano &amp; Hazard (bruto)</h2>
    <p class="muted">Manual e separado do Meu time — nada aqui importa nem altera seu time.
    Sempre 6 danos; 3x3 = 3+3, 2x2x2 = 2+2+2; o lure mais fraco manda.
    Dano do dummy já é final com held, sem runa.</p>
    <div class="row"><label>Formato <select data-bind="hazard.format">
      ${["3x3", "2x2x2"].map((f) => `<option ${hz.format === f ? "selected" : ""}>${f}</option>`).join("")}</select></label>
      <label>Dano exigido por lure <input data-bind="hazard.required" type="number" min="0" value="${esc(hz.required)}" placeholder="ex.: 652000"></label>
      <label>Runa <input data-bind="hazard.rune" type="number" min="0" max="5" value="${esc(hz.rune)}"></label>
      <label>Precisão <input data-bind="hazard.precision" type="number" min="0" max="100" value="${esc(hz.precision)}"></label></div>
    <div class="row">${hz.damages.map((d, i) => `<label>Dano ${i + 1} <input data-hazard-damage="${i}" type="number" min="0" value="${esc(d)}"></label>`).join("")}</div>
    <p>Lures: <strong>${res.lures.map(fmtK).join(" · ")}</strong> · mais fraco <strong>${fmtK(res.weakest)}</strong></p>
    ${res.closes === null
      ? '<p class="muted">Informe o dano exigido do Hazard alvo (tabela oficial por nível: sem dados aqui — não inventamos).</p>'
      : `<div class="bar"><i style="width:${pct}%"></i></div>
         <p>${res.closes ? '<span class="check">Fecha ✓</span>'
           : `Faltam <strong>${fmtK(res.missing)}</strong> no lure mais fraco (${pct.toFixed(1).replace(".", ",")}% do exigido).`}</p>
         <p class="muted">Falta por lure: ${res.perLureMissing.map((m) => fmtK(m)).join(" · ")}</p>`}
    <h3>Cenários salvos</h3>
    <div class="row"><label>Nome <input id="scenarioName" maxlength="60" placeholder="H7 runa 2"></label>
      <button class="btn" id="saveScenario">Salvar cenário atual</button></div>
    ${state.hazardScenarios.length ? state.hazardScenarios.map((sc, i) => {
        const r = hazard(sc.damages.map((d) => num(d)), sc.format, num(sc.required));
        return `<p><strong>${esc(sc.name)}</strong> <span class="muted">${esc(sc.format)} · fraco ${fmtK(r.weakest)}${r.closes === null ? "" : r.closes ? " · fecha ✓" : " · faltam " + fmtK(r.missing)}</span>
          <button class="btn small" data-load-scenario="${i}">carregar</button>
          <button class="btn small ghost" data-del-scenario="${i}">apagar</button></p>`; }).join("")
      : '<p class="muted">Nenhum cenário ainda.</p>'}`;
}
function toolBalls() {
  const ballStats = stats(state.ballLogs.map((b) => b.balls));
  const plan = ballPlan(BALL_REF[state.ballCarry.tier], num(state.ballCarry.carry), state.prices.ball);
  const counterEntry = findByName(state.ballCounter.name);
  return `<h2>Balls &amp; médias</h2>
    <h3>Contador</h3>
    <div class="row"><label>Pokémon <input data-bind="ballCounter.name" value="${esc(state.ballCounter.name)}" maxlength="60" placeholder="★Delcatty"></label>
      <span class="big">${fmt(state.ballCounter.count)}</span>
      ${counterEntry ? spriteImg(counterEntry) : ""}
      <button class="btn" data-counter="1">+1</button><button class="btn" data-counter="10">+10</button>
      <button class="btn" data-counter="100">+100</button>
      <button class="btn primary" id="saveCounter">Salvar como registro</button>
      <button class="btn ghost" data-counter="reset">zerar</button></div>
    <h3>Quantas balls levar?</h3>
    <p class="muted">Referência da comunidade por tier (max broke do shiny) <span class="chip">estimativa</span>:</p>
    <p>${Object.entries(BALL_REF).map(([t, v]) => `<span class="chip">${esc(t)} ~${fmt(v)}</span>`).join("")}</p>
    <div class="row"><label>Tier <select data-bind="ballCarry.tier">${Object.keys(BALL_REF).map((t) =>
        `<option ${state.ballCarry.tier === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
      <label>Balls que vou levar <input data-bind="ballCarry.carry" type="number" min="0" max="1000000" value="${esc(state.ballCarry.carry)}"></label></div>
    <p>Max broke de referência: <strong>${fmt(plan.ref)}</strong>${plan.pctOfMax !== null
      ? ` · você leva <strong>${plan.pctOfMax.toFixed(0)}%</strong> disso${plan.costKk !== null ? ` ≈ <strong>${kk(plan.costKk)}</strong>` : ""}` : ""}</p>
    <p class="muted">Distribuição completa (mediana/p80) da comunidade: sem dados aqui — veja o AllianceStats nos Links.</p>
    <h3>Seus registros</h3>
    <div class="row"><label>Pokémon <input id="bName" maxlength="60"></label>
      <label>Balls gastas <input id="bBalls" type="number" min="1" max="1000000"></label>
      <button class="btn" id="addBall">Registrar</button></div>
    ${ballStats ? `<p>${ballStats.n} registro(s) · média ${fmt(ballStats.mean)} · mediana ${fmt(ballStats.median)} ·
        p80 ${fmt(ballStats.p80)} · p95 ${fmt(ballStats.p95)} · mín ${fmt(ballStats.min)} · máx ${fmt(ballStats.max)}</p>
      ${state.ballLogs.map((b, i) => { const e = findByName(b.pokemon);
        const ref = e ? BALL_REF[e.tier] : null;
        return `<p>${e ? spriteImg(e) : ""} ${esc(b.pokemon || "—")} · <strong>${fmt(b.balls)}</strong> balls
          ${ref ? `<span class="muted">(${Math.round(b.balls / ref * 100)}% do max broke ${esc(e.tier)})</span>` : ""}
          <button class="btn small ghost" data-del-ball="${i}">apagar</button></p>`; }).join("")}`
      : '<p class="muted">Sem registros seus ainda.</p>'}`;
}
function toolCraft() {
  const craftCost = num(state.craft.fragment) + num(state.craft.items) + num(state.craft.stone);
  return `<h2>Craft de boost</h2>
    <p class="muted">Receita do dia: Fragment + 3 itens + Stone. Preços são seus, do seu servidor.</p>
    <div class="row">
      <label>Fragment (kk) <input data-bind="craft.fragment" type="number" min="0" step="0.01" value="${esc(state.craft.fragment)}"></label>
      <label>3 itens (kk) <input data-bind="craft.items" type="number" min="0" step="0.01" value="${esc(state.craft.items)}"></label>
      <label>Stone (kk) <input data-bind="craft.stone" type="number" min="0" step="0.01" value="${esc(state.craft.stone)}"></label>
      <label>Quantidade de boosts <input data-bind="craft.qty" type="number" min="1" max="10000" value="${esc(state.craft.qty)}"></label>
    </div>
    <p>Custo por boost <strong>${kk(craftCost)}</strong> · lote <strong>${kk(craftCost * Math.max(1, num(state.craft.qty)))}</strong>
      <span class="chip">preços seus, estimativa</span></p>
    <p class="muted">Receita fica salva ${user ? "na sua conta" : "neste aparelho"}. Boost acima de +70: sem dados.</p>`;
}
function toolQuests() {
  return `<h2>Quests</h2>
    <p class="muted">Sua lista de quests — adicione as que está fazendo e marque quando fechar.</p>
    <div class="row"><label>Quest <input id="qName" maxlength="80" placeholder="nome da quest"></label>
      <label>Nota <input id="qNote" maxlength="120" placeholder="passo atual, item que falta…"></label>
      <button class="btn primary" id="addQuest">Adicionar</button></div>
    ${state.quests.length ? state.quests.map((q, i) => `<p>
      <label style="margin:0"><input type="checkbox" data-quest="${i}" ${q.done ? "checked" : ""}>
      <strong>${esc(q.name)}</strong></label> ${q.done ? '<span class="check">✓</span>' : ""}
      <span class="muted">${esc(q.note || "")}</span>
      <button class="btn small ghost" data-del-quest="${i}">apagar</button></p>`).join("")
      : '<p class="muted">Nenhuma quest na lista ainda.</p>'}`;
}
function toolPrecos() {
  const held = [1,2,3,4,5,6].map((t) =>
    `<label>Held Attack T${t} (kk) <input data-bind="prices.heldT${t}" type="number" min="0" step="0.01" value="${esc(state.prices["heldT" + t])}"></label>`).join("");
  return `<h2>Preços do seu servidor</h2>
    <p class="muted">Editável por servidor; nada aqui é preço confirmado — tudo que usa esses valores sai marcado como estimativa.</p>
    <div class="row">${held}</div>
    <div class="row">
      <label>Diamond (kk) <input data-bind="prices.diamond" type="number" min="0" step="0.01" value="${esc(state.prices.diamond)}"></label>
      <label>Ball (kk) <input data-bind="prices.ball" type="number" min="0" step="0.001" value="${esc(state.prices.ball)}"></label>
      <label>Estrela: Diamonds/estrela <input data-bind="prices.starDiamonds" type="number" min="0" step="1" value="${esc(state.prices.starDiamonds)}"></label>
      <label>Estrela: kk/estrela <input data-bind="prices.starKk" type="number" min="0" step="0.01" value="${esc(state.prices.starKk)}"></label>
      <label>Boost: kk/ponto <input data-bind="prices.boostKk" type="number" min="0" step="0.001" value="${esc(state.prices.boostKk)}"></label>
    </div>
    <p class="muted">Held é sequencial, sem revenda e sem pular tier (T4→T6 soma T5+T6).
    Estrelar custa Diamonds <strong>mais</strong> kk. Boost acima de +70: sem dados.</p>`;
}
function toolLinks() {
  const links = [
    ["Hunt Finder da comunidade", "https://pkatools.com.br/hunts", "hunts e rotações"],
    ["Pokélogs (PKA Tools)", "https://pkatools.com.br/pokelog", "logs e runas"],
    ["Rotações (PKA Tools)", "https://pkatools.com.br/rotacoes", "rotações por elemento"],
    ["Calculadora de boost", "https://pkatools.com.br/boost/calculadora", "custo de boost"],
    ["Star Lab", "https://pkatools.com.br/star-lab", "estrelas"],
    ["AllianceStats", "https://alliancestats.com/", "balls, sessões e dados da comunidade"],
  ];
  return `<h2>Links</h2>
    <p class="muted">Dados ao vivo que o AllianceHub não copia ficam na fonte:</p>
    ${links.map(([l, u, d]) => `<p><a href="${u}" target="_blank" rel="noopener noreferrer">${l} ↗</a>
      <span class="muted">· ${d}</span></p>`).join("")}`;
}
function toolBackup() {
  return `<h2>Backup</h2>
    <div class="row"><button class="btn" id="exportBtn">Exportar progresso (JSON)</button>
    <label class="btn">Importar <input id="importFile" type="file" accept="application/json" hidden></label></div>
    <p class="muted">Exporta tudo: perfil, Pokélogs, time, sessões, balls, cenários, quests e preços.
    Importar substitui seus dados atuais (com confirmação, teto de 1 MB).</p>`;
}
function viewFerramentas() {
  const panels = { hunts: toolHunts, rotacoes: toolRotacoes, hazard: toolHazard,
    balls: toolBalls, craft: toolCraft, quests: toolQuests, precos: toolPrecos,
    links: toolLinks, backup: toolBackup };
  if (!panels[state.tool]) state.tool = "hunts";
  return `<div class="row toolnav">${TOOLS.map(([id, l]) =>
      `<button class="btn small ${state.tool === id ? "primary" : ""}" data-tool="${id}">${l}</button>`).join("")}</div>
    <section class="card toolpanel">${panels[state.tool]()}</section>`;
}

// ---------- Render + eventos ----------
function render(q = "") {
  renderNav();
  const views = { inicio: viewInicio, pokelogs: viewPokelogs, time: viewTime,
    tier: () => viewTier(q), sessoes: viewSessoes, ferramentas: viewFerramentas };
  $("#app").innerHTML = views[tab]();
  bind();
}
function setPath(path, value) {
  const parts = path.split("."); let o = state;
  for (const p of parts.slice(0, -1)) o = o[p];
  o[parts.at(-1)] = value;
}
function bind() {
  document.querySelectorAll("[data-goto]").forEach((b) =>
    b.addEventListener("click", () => { tab = b.dataset.goto; render(); }));
  document.querySelectorAll("[data-tool]").forEach((b) =>
    b.addEventListener("click", () => { state.tool = b.dataset.tool; tab = "ferramentas"; persist(); render(); }));
  document.querySelectorAll("[data-bind]").forEach((input) =>
    input.addEventListener("change", () => {
      const v = input.type === "number" ? clamp(input.value, 0, 1e9, 0) : input.value.slice(0, 200);
      setPath(input.dataset.bind, input.dataset.bind.endsWith("rune") ? clamp(v, 0, 5) : v);
      persist(); render();
    }));
  // Pokélogs: checklist e etapas sincronizados
  document.querySelectorAll("[data-log]").forEach((c) =>
    c.addEventListener("change", () => {
      state.pokelogs[c.dataset.log] = c.checked;
      state.pokelogStages[c.dataset.log] = c.checked
        ? { n1: true, n2: true, n3: true, s1: true } : {};
      persist(); render();
    }));
  document.querySelectorAll("[data-stage]").forEach((c) =>
    c.addEventListener("change", () => {
      const [id, stage] = c.dataset.stage.split(":");
      const st = { ...logStages(id), [stage]: c.checked };
      state.pokelogStages[id] = st;
      state.pokelogs[id] = stageComplete(st);
      persist(); render();
    }));
  $("#buyRune")?.addEventListener("click", () => {
    const r = runeStatus(num(state.profile.balance), clamp(state.profile.rune, 0, 5));
    if (!r.canBuy) return;
    state.profile.balance = num(state.profile.balance) - r.cost;
    state.profile.rune = r.next; persist(); render();
  });
  document.querySelectorAll("[data-team]").forEach((input) =>
    input.addEventListener("change", () => {
      const slot = state.team[+input.dataset.team];
      slot[input.dataset.field] = input.type === "number" ? clamp(input.value, 0, 1e9, 0) : input.value.slice(0, 60);
      persist(); render();
    }));
  document.querySelectorAll("[data-variant]").forEach((b) =>
    b.addEventListener("click", () => { viewTier.variant = b.dataset.variant; render(); }));
  // Ferramentas
  document.querySelectorAll("[data-hunt-element]").forEach((b) =>
    b.addEventListener("click", () => { huntElement = b.dataset.huntElement; render(); }));
  document.querySelectorAll("[data-finder-mode]").forEach((b) =>
    b.addEventListener("click", () => { finderMode = b.dataset.finderMode; render(); }));
  document.querySelectorAll("[data-rotation]").forEach((b) =>
    b.addEventListener("click", () => { rotationElement = b.dataset.rotation; render(); }));
  $("#finderPoke")?.addEventListener("change", (e) => {
    const entry = findEntry(e.target.value.trim());
    const box = $("#finderResult");
    if (!entry) { box.innerHTML = '<p class="muted">Não achei esse Pokémon na base SR+.</p>'; return; }
    const hits = TYPES.map((t) => ({ t, mult: multiplier(t, entry.types, { fairyAura: t === "Fada" }) }))
      .filter((h) => h.mult >= 1.5).sort((a, b) => b.mult - a.mult);
    box.innerHTML = pokeCard(entry) + (hits.length
      ? hits.map((h) => { const rot = ROTATIONS.find((r) => r.element === h.t);
          return `<p><strong>${esc(h.t)}</strong> <span class="chip gold">${h.mult}×</span>
            <span class="muted">${rot ? `rotação #${rot.rank}` : "sem rotação mapeada"}</span></p>`; }).join("")
      : '<p class="muted">Nenhum elemento bate 1,5×+ nele.</p>');
  });
  document.querySelectorAll("[data-hazard-damage]").forEach((input) =>
    input.addEventListener("change", () => {
      state.hazard.damages[+input.dataset.hazardDamage] = clamp(input.value, 0, 1e9, 0);
      persist(); render();
    }));
  $("#saveScenario")?.addEventListener("click", () => {
    const name = $("#scenarioName").value.trim().slice(0, 60) || "Cenário " + (state.hazardScenarios.length + 1);
    state.hazardScenarios.push({ name, ...state.hazard, damages: [...state.hazard.damages] });
    persist(); render();
  });
  document.querySelectorAll("[data-load-scenario]").forEach((b) =>
    b.addEventListener("click", () => {
      const sc = state.hazardScenarios[+b.dataset.loadScenario];
      if (sc) state.hazard = { format: sc.format, damages: [...sc.damages],
        required: sc.required, rune: sc.rune, precision: sc.precision };
      persist(); render();
    }));
  document.querySelectorAll("[data-del-scenario]").forEach((b) =>
    b.addEventListener("click", () => { state.hazardScenarios.splice(+b.dataset.delScenario, 1); persist(); render(); }));
  document.querySelectorAll("[data-counter]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ballCounter.count = b.dataset.counter === "reset" ? 0
        : clamp(num(state.ballCounter.count) + num(b.dataset.counter), 0, 1e6);
      persist(); render();
    }));
  $("#saveCounter")?.addEventListener("click", () => {
    if (!num(state.ballCounter.count)) return;
    state.ballLogs.push({ pokemon: state.ballCounter.name.trim().slice(0, 60),
      balls: clamp(state.ballCounter.count, 1, 1e6) });
    state.ballCounter.count = 0; persist(); render();
  });
  $("#addBall")?.addEventListener("click", () => {
    const balls = clamp($("#bBalls").value, 1, 1e6);
    if (!balls) return;
    state.ballLogs.push({ pokemon: $("#bName").value.trim().slice(0, 60), balls });
    persist(); render();
  });
  document.querySelectorAll("[data-del-ball]").forEach((b) =>
    b.addEventListener("click", () => { state.ballLogs.splice(+b.dataset.delBall, 1); persist(); render(); }));
  $("#addQuest")?.addEventListener("click", () => {
    const name = $("#qName").value.trim().slice(0, 80);
    if (!name) return;
    state.quests.push({ name, note: $("#qNote").value.trim().slice(0, 120), done: false });
    persist(); render();
  });
  document.querySelectorAll("[data-quest]").forEach((c) =>
    c.addEventListener("change", () => { state.quests[+c.dataset.quest].done = c.checked; persist(); render(); }));
  document.querySelectorAll("[data-del-quest]").forEach((b) =>
    b.addEventListener("click", () => { state.quests.splice(+b.dataset.delQuest, 1); persist(); render(); }));
  // Sessões
  const preview = () => {
    const min = num($("#sMin")?.value), bal = num($("#sBal")?.value), xp = num($("#sXp")?.value);
    const el = $("#sessionPreview");
    if (el) el.textContent = min ? `Prévia: balance/h ${fmtK(bal / (min / 60))} · XP/h ${fmtK(xp / (min / 60))}` : "";
  };
  ["sMin", "sBal", "sXp"].forEach((id) => $("#" + id)?.addEventListener("input", preview));
  $("#sessionSearch")?.addEventListener("input", (e) => {
    sessionQuery = e.target.value.trim().toLowerCase();
    const pos = e.target.selectionStart; render();
    const input = $("#sessionSearch"); input?.focus(); input?.setSelectionRange(pos, pos);
  });
  $("#parseJson")?.addEventListener("click", () => {
    try {
      const j = JSON.parse($("#sessionJson").value.slice(0, 20000));
      const pick = (...keys) => keys.map((k) => j[k]).find((v) => v !== undefined);
      $("#sHunt").value = String(pick("hunt", "name", "pokemon") || "").slice(0, 60);
      $("#sMin").value = clamp(pick("minutes", "durationMin", "time"), 0, 10080);
      $("#sBal").value = clamp(pick("balance", "profit", "loot"), 0, 1e12);
      $("#sXp").value = clamp(pick("xp", "experience"), 0, 1e12);
      $("#jsonMsg").textContent = "JSON lido ✓ confira a prévia.";
      preview();
    } catch { $("#jsonMsg").textContent = "JSON inválido — confira e tente de novo."; }
  });
  $("#addSession")?.addEventListener("click", () => {
    const hunt = $("#sHunt").value.trim().slice(0, 60), minutes = clamp($("#sMin").value, 1, 10080);
    if (!hunt || !minutes) return;
    state.sessions.push({ hunt, minutes, balance: clamp($("#sBal").value, 0, 1e12),
      xp: clamp($("#sXp").value, 0, 1e12), date: new Date().toISOString().slice(0, 10) });
    persist(); render();
  });
  document.querySelectorAll("[data-del-session]").forEach((b) =>
    b.addEventListener("click", () => { state.sessions.splice(+b.dataset.delSession, 1); persist(); render(); }));
  // Backup
  $("#exportBtn")?.addEventListener("click", () => {
    const blob = new Blob([exportBackup(state)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "alliancehub-backup.json"; a.click();
    URL.revokeObjectURL(a.href);
  });
  $("#importFile")?.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file || file.size > 1_000_000) return alert("Arquivo inválido ou maior que 1 MB.");
    try {
      const imported = parseBackup(await file.text());
      if (!confirm("Importar substitui seus dados atuais. Continuar?")) return;
      state = normalizeState(imported); persist(); render();
    } catch { alert("Não consegui importar: arquivo fora do formato do backup."); }
  });
}

render();
loadCatalog().then(() => render());
initAuth();
