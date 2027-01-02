import { CATALOG, CATALOG_COUNT, MOVE_META, loadCatalog, spriteUrls, TIER_ORDER, SR_PLUS, BALL_REF, POKELOG_ROUTE, ROTATIONS, MAPPED_HUNTS, ROLE_OF, HUNT_REF, ROTATION_NOTES } from "./data.js?v=20270102a";
import { multiplier, runeStatus, shardPlan, hazard, lureGroups, HAZARD_TABLE, hazardRequired, hazardLevelFor, clamp, stats, fmt, fmtK, TYPES,
  STAGES, stageRemaining, stageComplete, heldCost, heldTierOf, starCost, boostCost,
  ballPlan, sessionGroups, parseHuntAnalyzer, parseSessionValue, exportBackup, parseBackup,
  teamDamageSummary, rankOptions, swapCostKk, parseDamage, migrateDamage, parseKk, fmtKk,
  typesHitBy, matchesElement, teamHuntAverages, rotationTeam, swapCandidates, rotationLayers, nextUpgrade, rotationProgress,
  rotationHunts, DPS_TARGETS, dpsTarget, nextSteps,
  BOOST_BANDS, BOOST_EARLY, BOOST_DIRECT_DEFAULT_PRICE, boostPlan, directBoostStats,
  STAR_TIERS, starPlan } from "./logic.js?v=20270102a";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LS_KEY = "alliancehub-state-v1";

const slotDefault = () => ({ name: "", damage: "", held: "Attack T4", star: 0, boost: 0,
  targetHeld: "", targetStar: "", targetBoost: "" });
const defaultState = () => ({
  profile: { char: "", world: "", level: "", rune: "", balance: 0 }, // rune "" = não preenchida (assume R0 e avisa)
  pokelogs: {},            // id -> true (feito) — legado/checklist
  pokelogStages: {},       // id -> {n1,n2,n3,s1}
  shardStock: 0, shardPrice: "",
  team: Array.from({ length: 6 }, slotDefault),
  teamHazard: { required: "" }, // exigido por lure p/ "qual Hazard fecha" no Meu time
  sessions: [],            // {hunt, minutes, balance, xp, date, kills?, loot?, supplies?, damage?}
  ballLogs: [],            // {pokemon, tier, balls}
  ballCounter: { name: "", count: 0 },
  ballCarry: { tier: "Super Rare", carry: "" },
  hazard: { format: "3x3", damages: ["", "", "", "", "", ""], required: "", rune: "", target: "", precision: "" },
  hazardScenarios: [],     // {name, format, damages, required, rune, target, precision}
  craft: { fragment: "", items: "", stone: "", qty: 1 },
  boostCalc: { from: 0, to: 70, count: 1, reserve: "", slot: "",
    prices: { earlyKk: "", directKk: "", bandKk: {} } }, // vazio = referência comunidade
  starCalc: { tier: "T1", from: 0, to: 5, count: 1, pay: "diamond", slot: "", copyKk: "" },
  quests: [],              // {name, note, done}
  owned: {},               // "★Nome" -> true ("tenho esse" nas rotações)
  tool: "hunts",
  prices: { heldT1: "", heldT2: "", heldT3: "", heldT4: "", heldT5: "", heldT6: "",
    diamond: "", ball: "", starDiamonds: "", starKk: "", boostKk: "" },
});
/** Estado salvo antigo/importado nunca quebra a tela: funde com os defaults. */
function normalizeState(raw) {
  const d = defaultState(), s = (raw && typeof raw === "object") ? raw : {};
  const out = { ...d, ...s };
  for (const k of ["profile", "hazard", "craft", "prices", "ballCounter", "ballCarry", "teamHazard", "boostCalc", "starCalc"])
    out[k] = { ...d[k], ...(s[k] && typeof s[k] === "object" ? s[k] : {}) };
  out.boostCalc.prices = { ...d.boostCalc.prices,
    ...(s.boostCalc?.prices && typeof s.boostCalc.prices === "object" ? s.boostCalc.prices : {}) };
  out.boostCalc.prices.bandKk = (out.boostCalc.prices.bandKk
    && typeof out.boostCalc.prices.bandKk === "object") ? out.boostCalc.prices.bandKk : {};
  out.boostCalc.from = clamp(out.boostCalc.from, 0, 100);
  out.boostCalc.to = clamp(out.boostCalc.to, 0, 100);
  out.boostCalc.count = clamp(out.boostCalc.count, 1, 6);
  if (!STAR_TIERS[out.starCalc.tier]) out.starCalc.tier = "T1";
  out.starCalc.from = clamp(out.starCalc.from, 0, 5);
  out.starCalc.to = clamp(out.starCalc.to, 0, 5);
  out.starCalc.count = clamp(out.starCalc.count, 1, 6);
  out.starCalc.pay = out.starCalc.pay === "gold" ? "gold" : "diamond";
  out.hazard.damages = Array.from({ length: 6 }, (_, i) => s.hazard?.damages?.[i] ?? "");
  out.team = Array.from({ length: 6 }, (_, i) => ({ ...slotDefault(), ...(s.team?.[i] || {}) }));
  for (const k of ["sessions", "ballLogs", "hazardScenarios", "quests"])
    out[k] = Array.isArray(s[k]) ? s[k] : [];
  // Itens importados/antigos nunca quebram nem distorcem médias.
  out.sessions = out.sessions.filter((x) => x && typeof x === "object")
    .map((x) => ({ hunt: String(x.hunt || "").slice(0, 60),
      minutes: clamp(x.minutes, 0, 10080), balance: clamp(x.balance, -1e12, 1e12),
      xp: clamp(x.xp, 0, 1e12), date: String(x.date || "").slice(0, 10),
      ...(x.kills ? { kills: clamp(x.kills, 0, 1e9) } : {}),
      ...(x.loot != null ? { loot: clamp(x.loot, -1e12, 1e12) } : {}),
      ...(x.supplies != null ? { supplies: clamp(x.supplies, -1e12, 1e12) } : {}),
      // Sessão antiga sem dano continua sem o campo (= sem dados na tela).
      ...(x.damage != null ? { damage: clamp(x.damage, 0, 1e15) } : {}) }))
    .filter((x) => x.hunt && x.minutes > 0);
  out.ballLogs = out.ballLogs.filter((x) => x && typeof x === "object")
    .map((x) => ({ pokemon: String(x.pokemon || "").slice(0, 60), balls: clamp(x.balls, 0, 1e6) }))
    .filter((x) => x.balls > 0);
  out.quests = out.quests.filter((x) => x && typeof x === "object" && x.name)
    .map((x) => ({ name: String(x.name).slice(0, 80), note: String(x.note || "").slice(0, 120), done: !!x.done }));
  out.hazardScenarios = out.hazardScenarios.filter((x) => x && typeof x === "object")
    .map((x) => ({ name: String(x.name || "Cenário").slice(0, 60),
      format: x.format === "2x2x2" ? "2x2x2" : "3x3",
      damages: Array.from({ length: 6 }, (_, i) => x.damages?.[i] ?? 0),
      required: x.required ?? 0,
      rune: x.rune === "" || x.rune == null ? "" : clamp(x.rune, 0, 5),
      target: x.target === "" || x.target == null ? "" : clamp(x.target, 0, 17),
      precision: clamp(x.precision, 0, 100) }));
  // Dano salvo antigo misturava milhares com número cheio (213 ao lado de
  // 213000 — print 29/12/2026): < 10.000 é lido em k. Preço salvo já era
  // em kk (30 = 30kk) e NÃO muda de unidade.
  if (out.profile.rune !== "" && out.profile.rune != null)
    out.profile.rune = clamp(out.profile.rune, 0, 5); else out.profile.rune = "";
  if (out.hazard.rune !== "" && out.hazard.rune != null)
    out.hazard.rune = clamp(out.hazard.rune, 0, 5); else out.hazard.rune = "";
  out.hazard.target = out.hazard.target === "" || out.hazard.target == null
    ? "" : clamp(out.hazard.target, 0, 17);
  for (const slot of out.team) slot.damage = migrateDamage(slot.damage) || "";
  out.teamHazard.required = migrateDamage(out.teamHazard.required) || "";
  out.hazard.damages = out.hazard.damages.map((d) => migrateDamage(d) || "");
  out.hazard.required = migrateDamage(out.hazard.required) || "";
  for (const sc of out.hazardScenarios) {
    sc.damages = sc.damages.map((d) => migrateDamage(d));
    sc.required = migrateDamage(sc.required);
  }
  // Preço salvo como texto ("30kk", "470k") vira número em kk; número
  // salvo já era kk e fica igual (30 continua 30kk, nunca vira 30).
  const sanitizeKk = (obj, keys) => { for (const k of keys)
    if (typeof obj[k] === "string" && obj[k].trim()) obj[k] = parseKk(obj[k]) ?? ""; };
  sanitizeKk(out.prices, Object.keys(out.prices).filter((k) => k !== "starDiamonds"));
  sanitizeKk(out.craft, ["fragment", "items", "stone"]);
  sanitizeKk(out.boostCalc.prices, ["earlyKk", "directKk"]);
  sanitizeKk(out.boostCalc.prices.bandKk, Object.keys(out.boostCalc.prices.bandKk));
  sanitizeKk(out.starCalc, ["copyKk"]);
  if (typeof out.shardPrice === "string" && out.shardPrice.trim())
    out.shardPrice = parseKk(out.shardPrice) ?? "";
  // Rota antiga agrupada (Eevee·Meowth·Rattata num id só) -> logs individuais.
  const ROUTE_SPLIT = { "eevee-meowth-rattata": ["eevee", "meowth", "rattata"],
    "pidgey-spearow": ["pidgey", "spearow"],
    "caterpie-pineco-weedle": ["caterpie", "pineco", "weedle"],
    "cleffa-flabebe-igglybuff": ["cleffa", "flabebe", "igglybuff"] };
  for (const [oldId, newIds] of Object.entries(ROUTE_SPLIT)) {
    if (out.pokelogs[oldId] !== undefined || out.pokelogStages[oldId] !== undefined) {
      for (const id of newIds) {
        if (out.pokelogs[id] === undefined) out.pokelogs[id] = out.pokelogs[oldId];
        if (out.pokelogStages[id] === undefined) out.pokelogStages[id] = out.pokelogStages[oldId];
      }
      delete out.pokelogs[oldId]; delete out.pokelogStages[oldId];
    }
  }
  for (const k of ["pokelogs", "pokelogStages"])
    out[k] = (s[k] && typeof s[k] === "object") ? s[k] : {};
  // "Tenho esse" das rotações: só rótulo -> true, com teto — estado
  // antigo sem o campo nasce vazio e importado torto não quebra a tela.
  out.owned = {};
  if (s.owned && typeof s.owned === "object" && !Array.isArray(s.owned))
    for (const [k, v] of Object.entries(s.owned).slice(0, 500))
      if (v && typeof k === "string" && k.trim()) out.owned[k.trim().slice(0, 60)] = true;
  return out;
}
let state = loadLocal();
let user = null, supabase = null, saveTimer = null, tab = "inicio";
let huntElement = "Fada", rotationElement = "Terra", finderMode = "poke", sessionQuery = "";
// Painel aberto em cada slot do Meu time (trocar/editar/meta): efêmero,
// não persiste no estado/conta — o card nasce limpo, painel só acionado.
const slotPanels = {};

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
const findEntry = (label) => {
  const q = String(label || "").trim();
  return CATALOG.find((e) => entryName(e) === q)
    || CATALOG.find((e) => entryName(e).toLowerCase() === q.toLowerCase()) || null;
};
const normText = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const findByName = (name) => {
  const q = String(name || "").trim().toLowerCase().replace(/^★/, "");
  return CATALOG.find((e) => e.variant === "shiny" && e.name.toLowerCase() === q)
    || CATALOG.find((e) => e.name.toLowerCase() === q);
};
// Valores sempre em k/kk (1k = 1.000, 1kk = 1.000.000): 30kk, 470k, 10k.
const kk = fmtKk;
const kkVal = (v) => (v === "" || v === null || v === undefined || !num(v) ? "" : fmtKk(num(v)));

// ---------- Identidade visual: ícones e cores ----------
const ICONS = {
  inicio: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  pokelogs: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  time: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5"/><circle cx="17.5" cy="9" r="2.8"/><path d="M16 15.2c2.6.2 4.7 1.7 5.4 4.8"/>',
  tier: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  sessoes: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  ferramentas: '<path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3z"/>',
  hunts: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  rotacoes: '<circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="5" r="2.5"/><path d="M5 16.5v-5a4 4 0 0 1 4-4h6.5"/>',
  hazard: '<path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5z"/>',
  balls: '<circle cx="12" cy="12" r="9"/><path d="M3.5 9.5h17M3.5 14.5h17"/><circle cx="12" cy="12" r="2.6"/>',
  craft: '<path d="m14 5 5 5L8.5 20.5a2.1 2.1 0 0 1-3-3z"/><path d="m12.5 6.5 5 5"/>',
  boost: '<path d="M5 17l7-7 7 7"/><path d="M5 11l7-7 7 7"/>',
  estrelas: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.8 6.6 19.6l1.1-6L3.2 9.4l6.1-.8z"/>',
  quests: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-3-2.2L13 21l-3-2.2L7 21l-3-2.2V4a1 1 0 0 1 2-1z" transform="translate(1 0)"/><path d="M9 8h6M9 12h6"/>',
  precos: '<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="8" cy="8" r="1.8"/>',
  links: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  backup: '<path d="M5 3h11l5 5v13H5z"/><path d="M8 3v5h8V3M8 21v-7h8v7"/>',
  rune: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2"/>',
  swap: '<path d="M4 7h12.5L13 3.5M20 17H7.5L11 20.5"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  shield: '<path d="M12 3l7 2.8V11c0 4.8-3 8.1-7 10-4-1.9-7-5.2-7-10V5.8z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevUp: '<path d="m6 15 6-6 6 6"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
const ELEMENT_COLORS = { Normal: "#b8b8a8", Fogo: "#ff7a45", "Água": "#4fa8ff",
  "Elétrico": "#ffd83d", Planta: "#5fd35f", Gelo: "#7fe3e0", Lutador: "#e0654f",
  Veneno: "#b678e0", Terra: "#d9a45b", Voador: "#9db8ff", "Psíquico": "#ff7ab8",
  Inseto: "#a8c93f", Pedra: "#c2a878", Fantasma: "#9a8ae0", "Dragão": "#8a7bff",
  Sombrio: "#a89ab5", "Aço": "#b8c4d4", Fada: "#ff9fd0" };
const elColor = (el) => ELEMENT_COLORS[el] || "#8c9ee0";
const elChip = (el, suffix = "") => el
  ? `<span class="chip el" style="--el:${elColor(el)}">${esc(el)}${suffix}</span>` : "";
const tierChip = (tier) => tier
  ? `<span class="chip tier tier-${tier.toLowerCase().replace(/\s+/g, "-")}">${esc(tier)}</span>`
  : '<span class="chip">sem dados</span>';
const fmtMult = (mult) => (Math.round(mult * 100) / 100).toFixed(2)
  .replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
const multChip = (mult) =>
  `<span class="chip mult${mult < 2 ? " half" : ""}">${fmtMult(mult)}×</span>`;
const averageChip = (average) =>
  `<span class="chip mult average${average < 2 ? " half" : ""}">média ${fmtMult(average)}×</span>`;
// Passivas confirmadas contra Dragão: Fada (Fairy Aura) e Dragão.
const passiveNote = (element) => element === "Fada"
  ? "Fairy Aura: 2× em todo Dragão"
  : element === "Dragão" ? "passiva de Dragão: 2× em todo Dragão" : "";
const eyebrow = (iconName, text) => `<p class="eyebrow">${icon(iconName)}${text}</p>`;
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
  } else if (changed) render(); // saiu: tela reflete visitante na hora
}
function authMsg(t, ok = false) {
  const el = $("#authError");
  el.textContent = t || "";
  el.classList.toggle("success", !!ok);
}
// Erros do Supabase vêm em inglês: traduz os conhecidos pra orientar
// em pt-BR (principalmente conta criada mas e-mail ainda não confirmado).
function authErrorText(error) {
  const m = (error?.message || "").toLowerCase();
  if (m.includes("email not confirmed") || m.includes("not confirmed"))
    return "Falta confirmar seu e-mail: abra sua caixa de entrada e clique no link de confirmação (se não achar, olhe no spam / lixo eletrônico). Depois volte aqui e toque em Entrar.";
  if (m.includes("invalid login credentials"))
    return "E-mail ou senha não conferem. Confira os dois — ou toque em “Esqueci minha senha” se precisar trocar a senha.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "Esse e-mail já tem conta. Toque em Entrar com sua senha — ou em “Esqueci minha senha” se não lembrar dela.";
  if (m.includes("password should be") || m.includes("weak password"))
    return "Senha muito curta/fraca: use pelo menos 8 caracteres.";
  if (m.includes("invalid email") || m.includes("unable to validate email"))
    return "Esse e-mail não parece válido. Confira se digitou certinho.";
  if (m.includes("rate limit") || m.includes("too many") || m.includes("only request this after"))
    return "Muitas tentativas em pouco tempo. Espere um minutinho e tente de novo.";
  if (m.includes("signups not allowed") || m.includes("signup is disabled"))
    return "Cadastro fechado no momento. Tente de novo mais tarde.";
  if (m.includes("fetch") || m.includes("network"))
    return "Sem conexão com o servidor de login. Confira sua internet e tente de novo.";
  return "Não deu certo: " + (error?.message || "erro desconhecido");
}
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
  if (error) authMsg(authErrorText(error));
  else $("#authDialog").close();
});
$("#signupBtn").addEventListener("click", async () => {
  if (!supabase) return authMsg("Login não configurado neste deploy ainda.");
  if (!$("#authEmail").value.includes("@")) return authMsg("Digite um e-mail válido.");
  if ($("#authPassword").value.length < 8) return authMsg("Senha com pelo menos 8 caracteres.");
  const { data, error } = await supabase.auth.signUp({
    email: $("#authEmail").value.trim(), password: $("#authPassword").value,
    options: { emailRedirectTo: location.origin } });
  if (error) return authMsg(authErrorText(error));
  if (data?.session) { // confirmação desligada: já entrou direto
    authMsg("Conta criada e você já entrou ✓ Seu progresso agora fica salvo na conta.", true);
    return $("#authDialog").close();
  }
  if (data?.user && !(data.user.identities || []).length) // e-mail já cadastrado
    return authMsg("Esse e-mail já tem conta. Toque em Entrar com sua senha — se ainda não confirmou, procure o link de confirmação no seu e-mail (olhe no spam / lixo eletrônico).");
  authMsg("Conta criada ✓ Agora falta só confirmar: abra seu e-mail e clique no link de confirmação que a gente enviou (se não achar, olhe no spam / lixo eletrônico). Depois volte aqui e toque em Entrar, com o mesmo e-mail e senha.", true);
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
  if (error) return authMsg(authErrorText(error));
  authMsg("Link de redefinição enviado ✓ Abra seu e-mail e clique no link para trocar a senha (se não achar, olhe no spam / lixo eletrônico).", true);
});

// ---------- Navegação ----------
const TABS = [["inicio", "Início"], ["pokelogs", "Pokélogs"], ["time", "Meu time"],
  ["tier", "Tier List"], ["sessoes", "Sessões de hunt"], ["ferramentas", "Ferramentas"]];
const TOOLS = [["hunts", "Hunts por elemento"], ["rotacoes", "Rotações · Hunt Finder"],
  ["hazard", "Dano & Hazard"], ["balls", "Balls & médias"], ["boost", "Calculadora de boost"],
  ["estrelas", "Calculadora de estrelas"], ["craft", "Craft de boost"],
  ["quests", "Quests"], ["precos", "Preços do servidor"], ["links", "Links"], ["backup", "Backup"]];
function renderNav() {
  $("#mainNav").innerHTML = TABS.map(([id, label]) =>
    `<button type="button" data-tab="${id}" class="${tab === id ? "active" : ""}" ${tab === id ? 'aria-current="page"' : ""}>${icon(id)}<span>${label}</span></button>`).join("");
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
  if (CATALOG.some((c) => entryName(c).toLowerCase().includes(q)
      || (c.tier || "").toLowerCase().includes(q)
      || c.types.some((t) => t.toLowerCase().includes(q))
      || (c.fighting || "").toLowerCase().includes(q))) { tab = "tier"; render(q); }
});

// ---------- Domínio compartilhado ----------
function logStages(id) {
  if (state.pokelogStages[id]) return state.pokelogStages[id];
  return state.pokelogs[id] ? { n1: true, n2: true, n3: true, s1: true } : {};
}
function nextLog() { return POKELOG_ROUTE.find((l) => !stageComplete(logStages(l.id))) || null; }
function teamEntries() { return state.team.map((s, i) => ({ slot: s, i, entry: findEntry(s.name) })).filter((t) => t.entry); }
function bestHunts(element, limit = 6) {
  return CATALOG.filter((e) => e.variant === "shiny" && SR_PLUS.includes(e.tier) && e.types.length)
    .map((e) => ({ e, mult: multiplier(element, e.types) }))
    .filter((h) => h.mult >= 1.5)
    .sort((a, b) => b.mult - a.mult || TIER_ORDER.indexOf(a.e.tier) - TIER_ORDER.indexOf(b.e.tier)
      || a.e.name.localeCompare(b.e.name))
    .slice(0, limit);
}
const sourceSeal = (e) => e.source === "wiki" ? '<span class="chip ok">wiki oficial</span>'
  : e.source === "wiki-es" ? '<span class="chip">wiki ES · comunidade</span>'
  : e.source ? '<span class="chip">comunidade</span>' : "";
// Moveset: resumo curto na lista (só a contagem) e detalhe na JANELA do
// Pokémon — o expandido inline cortava o nome dos ataques no celular
// (Aqu…, Th… — print 29/12/2026). Na janela o nome vai inteiro.
// [slot, nome, cooldown, elemento]; passiva (slot PASSIVE/PASSIVA) sai
// da contagem e ganha destaque próprio; "40s · ÁREA" (★Delcatty, dado
// conferido no jogo) vira cooldown + selo ÁREA e manda sobre o dicionário.
// Alcance Área/Alvo e efeito vêm de MOVE_META (PKA Smart, parcial);
// golpe fora do dicionário = sem selo (sem dados), nunca inventar.
const isPassive = ([slot]) => /^passiv/i.test(slot || "");
const attackCount = (e) => (e.moves || []).filter((m) => !isPassive(m)).length;
const movesLabel = (e) => e.moves?.length ? attackCount(e) + " ataques" : "moveset sem dados";
function moveRow([slot, name, cd, el], passive = false) {
  const [cool, ...tags] = String(cd || "").split("·").map((s) => s.trim());
  const meta = passive ? null : MOVE_META[name];
  const target = tags.find((t) => /^(área|alvo)$/i.test(t)) || meta?.t;
  const seals = [
    ...(target ? [`<span class="move-area${/^alvo$/i.test(target) ? " alvo" : ""}">${esc(target.toUpperCase())}</span>`] : []),
    ...tags.filter((t) => !/^(área|alvo)$/i.test(t)).map((t) => `<span class="move-area">${esc(t)}</span>`),
    ...((meta?.fx || []).map((f) => `<span class="move-fx">${esc(f)}</span>`)),
  ].join("");
  return `<div class="move-row${passive ? " passive" : ""}" style="--el:${elColor(el)}">
    <span class="move-slot">${passive ? "✦" : esc(slot || "·")}</span>
    <span class="move-name">${passive ? '<span class="move-tag">Passiva</span>' : ""}<span class="move-title">${esc(name)}</span>${seals}</span>
    ${el ? `<span class="move-el">${esc(el)}</span>` : "<span></span>"}
    <span class="move-cd">${esc(cool)}</span></div>`;
}
function movesetButton(e) {
  const label = esc(entryName(e));
  const count = e.moves?.length
    ? `<span class="moveset-count">${attackCount(e)} ataques${e.moves.length > attackCount(e) ? " + passiva" : ""}</span>`
    : '<span class="chip">sem dados</span>';
  return `<button type="button" class="moveset-btn" data-poke="${label}" aria-label="Ver moveset de ${label}">Moveset ${count}<span class="moveset-chev" aria-hidden="true"></span></button>`;
}
// No Meu time a ficha é só resumo/edição: sem botão de moveset e sem
// abrir a janela ao tocar no Pokémon (pedido do Flávio, 29/12/2026).
// A janela continua nas outras telas; o picker mantém o atalho porque
// ali a pessoa ainda está escolhendo um Pokémon novo.
function pokeCard(e, extra = "", { moveset = true } = {}) {
  const label = entryName(e);
  const name = label.replace("★", '<span class="star">★</span>');
  const el = e.fighting || e.types[0];
  const avatar = moveset
    ? `<button type="button" class="avatar poke-open" style="--el:${elColor(el)}" data-poke="${esc(label)}" aria-label="Abrir ficha de ${esc(label)}"><span class="initial" aria-hidden="true">${esc(e.name[0])}</span>${spriteImg(e, "avatar-img")}</button>`
    : `<div class="avatar" style="--el:${elColor(el)}" aria-hidden="true"><span class="initial">${esc(e.name[0])}</span>${spriteImg(e, "avatar-img")}</div>`;
  const title = moveset
    ? `<button type="button" class="poke-name" data-poke="${esc(label)}">${name}</button>`
    : `<span class="poke-name static">${name}</span>`;
  return `<div class="poke">${avatar}
    <div class="poke-main">${title} ${tierChip(e.tier)} ${sourceSeal(e)}
    <div class="poke-meta">#${e.dex}${e.types.length ? " · " + esc(e.types.join("/")) : ""} · gen ${e.gen}${e.hp ? " · HP " + e.hp : ""}${e.level ? " · lvl " + e.level : ""}</div>
    ${e.fighting ? `<div>${elChip(e.fighting, (e.fighting !== e.types[0] ? " · bate" : "") + (e.fightingAssumed ? " (pelo tipo)" : ""))}</div>` : ""}
    ${e.note ? `<div class="muted">${esc(e.note)}</div>` : ""}${extra}
    ${moveset ? movesetButton(e) : ""}
    </div></div>`;
}
const huntLine = (h, { open = true } = {}) => {
  const inner = `${spriteImg(h.e)}
  <span class="hunt-main"><span class="hunt-name">${esc(entryName(h.e))}</span>
  <span class="muted"> · ${esc(h.e.types.join("/"))}${MAPPED_HUNTS.includes(h.e.name) ? " · mapeada" : ""}</span></span>
  ${tierChip(h.e.tier)}${multChip(h.mult)}`;
  return open
    ? `<button type="button" class="hunt-line" data-poke="${esc(entryName(h.e))}" aria-label="Abrir ficha de ${esc(entryName(h.e))}">${inner}</button>`
    : `<div class="hunt-line">${inner}</div>`;
};

// Hunt pela média do time: resumo limpo (alvo + média) e detalhe
// expansível com o multiplicador de cada membro e quem puxa pra baixo.
// Sem abrir a janela do Pokémon — no Meu time ela continua fora.
function teamHuntLine(h) {
  const members = h.memberMults || [];
  const pull = h.pullDown || [];
  const pullText = pull.length
    ? `Quem puxa pra baixo: <strong>${pull.map((m) =>
        `${esc(entryName(m.entry))} (${fmtMult(m.mult)}×)`).join(" · ")}</strong>.`
    : `Ninguém puxa pra baixo: os ${members.length} batem ${fmtMult(h.average)}×.`;
  const weighted = h.weightedAverage != null
    ? ` Média ponderada pelo dano${h.knownDamageCount < members.length
        ? ` (${h.knownDamageCount} com dano preenchido)` : ""}: <strong>${fmtMult(h.weightedAverage)}×</strong>`
      + ` · dano efetivo <strong>${fmtK(h.effectiveDamage)}</strong>.`
    : "";
  return `<details class="team-hunt">
    <summary class="hunt-line team-hunt-summary">${spriteImg(h.e)}
      <span class="hunt-main"><span class="hunt-name">${esc(entryName(h.e))}</span>
      <span class="muted"> · ${esc(h.e.types.join("/"))}${MAPPED_HUNTS.includes(h.e.name) ? " · mapeada" : ""}</span></span>
      ${tierChip(h.e.tier)}${averageChip(h.average)}</summary>
    <div class="team-hunt-detail">
      <p class="muted">${pullText}${weighted}</p>
      <div class="team-hunt-members">${members.map((m) => `
        <div class="team-hunt-member${m.mult < h.average - 1e-9 ? " pull" : ""}">
          ${spriteImg(m.entry)}<span class="team-hunt-member-name"><strong>${esc(entryName(m.entry))}</strong>
          <span class="muted">${m.damage ? `${fmtK(m.damage)} → ${fmtK(m.effectiveDamage)}` : "dano sem preencher"}</span></span>
          ${elChip(m.element)}${multChip(m.mult)}
        </div>`).join("")}</div>
    </div>
  </details>`;
}

// ---------- Janela do Pokémon ----------
// Dialog nativo (Esc e backdrop de graça): sprite grande, tier, tipo(s),
// elemento que bate e o moveset completo com nome inteiro. Abre tocando
// em qualquer [data-poke] — ficha, chip do time/rotação, linha de hunt,
// picker — via delegação, então conteúdo injetado depois também abre.
function pokeDialogHtml(e) {
  const label = entryName(e);
  const name = label.replace("★", '<span class="star">★</span>');
  const el = e.fighting || e.types[0];
  const attacks = (e.moves || []).filter((m) => !isPassive(m));
  const passives = (e.moves || []).filter(isPassive);
  const variant = { shiny: "★ Shiny", normal: "Normal", mega: "Mega", ultimate: "Ultimate" }[e.variant] || "";
  const meta = [`#${e.dex}`, `gen ${e.gen}`, e.hp ? "HP " + e.hp : "",
    e.level ? "lvl " + e.level : ""].filter(Boolean).join(" · ");
  return `<div class="poke-sheet" style="--el:${elColor(el)}">
    <header class="poke-hero">
      <div class="avatar poke-hero-avatar" style="--el:${elColor(el)}" aria-hidden="true"><span class="initial">${esc(e.name[0])}</span>${spriteImg(e, "avatar-img")}</div>
      <div class="poke-hero-main">
        <p class="poke-kicker">${esc(variant)} · ${esc(meta)}</p>
        <h2 id="pokeDialogName" class="poke-hero-name">${name}</h2>
        <div class="row poke-hero-chips">${tierChip(e.tier)}${sourceSeal(e)}${e.types.map((t) => elChip(t)).join("")}</div>
        ${e.fighting ? `<p class="poke-fighting">Bate de ${elChip(e.fighting, (e.fighting !== e.types[0] ? " · pelo moveset" : "") + (e.fightingAssumed ? " (pelo tipo)" : ""))}</p>` : ""}
      </div>
    </header>
    ${e.note ? `<p class="poke-note">${esc(e.note)}</p>` : ""}
    <section class="poke-moves">
      <div class="row spread poke-moves-head"><h3>Moveset</h3>
      ${e.moves?.length ? `<span class="moveset-count">${attacks.length} ataques${passives.length ? " + passiva" : ""}</span>` : '<span class="chip">sem dados</span>'}</div>
      ${e.moves?.length
        ? `<div class="move-list">${attacks.map((m) => moveRow(m)).join("")}${passives.map((m) => moveRow(m, true)).join("")}</div>
           <p class="muted move-source">Fonte: ${esc(e.movesSource || "wiki oficial · 29/12/2026")} ·
           selo ÁREA/ALVO: PKA Smart (parcial) — sem selo = alcance sem dados ·
           efeito (atordoa/confunde): sem dados, nenhuma fonte do PKA publica</p>`
        : '<div class="poke-nodata"><p>Ataques ainda não publicados na fonte.</p><p class="muted">Sem dados, sem inventar — quando a fonte publicar, aparece aqui.</p></div>'}
    </section>
  </div>`;
}
function openPoke(e) {
  const dlg = $("#pokeDialog");
  if (!dlg || !e) return;
  $("#pokeDialogBody").innerHTML = pokeDialogHtml(e);
  $("#pokeDialogBody").scrollTop = 0;
  if (!dlg.open) dlg.showModal();
  $(".poke-close", dlg)?.focus({ preventScroll: true });
}
document.addEventListener("click", (ev) => {
  if (ev.target.closest("[data-poke-close]")) { $("#pokeDialog")?.close(); return; }
  const opener = ev.target.closest("[data-poke]");
  if (opener) openPoke(findEntry(opener.dataset.poke));
});
$("#pokeDialog")?.addEventListener("click", (ev) => {
  if (ev.target === ev.currentTarget) ev.currentTarget.close(); // tocou fora
});


// ---------- Hazard: tabela de dano por nível × runa ----------
// Tabela enviada pelo Flávio em 29/12/2026 (logic.js: HAZARD_TABLE).
// Runa do perfil vazia = assume R0 e avisa pra preencher (seletor em Pokélogs).
const profileRune = () => state.profile.rune === "" || state.profile.rune == null
  ? { rune: 0, assumed: true } : { rune: clamp(state.profile.rune, 0, 5), assumed: false };
const hazardSummary = (lvl) => lvl.level >= 0
  ? `fecha <strong>H${lvl.level}</strong> ✓ · precisão ${lvl.precision} pts`
    + (lvl.next ? ` · faltam <strong>${fmtK(lvl.next.missing)}</strong> pro H${lvl.next.level} (${fmtK(lvl.next.required)}/lure)` : " · teto da tabela")
  : `não fecha nem o <strong>H0</strong> · faltam <strong>${fmtK(lvl.next.missing)}</strong> pro H0 (${fmtK(lvl.next.required)}/lure)`;
const runeWarn = (assumed) => assumed
  ? '<p class="muted">⚠ Runa não preenchida — assumindo <strong>R0</strong>. Preencha em <button class="btn small ghost" data-goto="pokelogs">Pokélogs · Runa atual</button></p>' : "";
function hazardTableHtml(rune, closedLevel) {
  return `<details class="hazard-table"><summary>Tabela de dano por Hazard (H0–H17 × R0–R5)</summary>
    <p class="muted">Dano exigido por lure · tabela enviada pelo Flávio, 29/12/2026 ·
    coluna <strong>R${rune}</strong> destacada${closedLevel >= 0 ? ` · linha do <strong>H${closedLevel}</strong> fechado destacada` : ""}.</p>
    <div class="table-wrap"><table><thead><tr><th>Hazard</th>${[0,1,2,3,4,5].map((r) =>
      `<th class="${r === rune ? "hz-col" : ""}">R${r}</th>`).join("")}<th>Precisão</th></tr></thead>
    <tbody>${HAZARD_TABLE.map((row, h) => `<tr class="${h === closedLevel ? "hz-row" : ""}">
      <th>H${h}</th>${row.requiredK.map((k, r) =>
        `<td class="${r === rune ? "hz-col" : ""}">${k}k</td>`).join("")}
      <td>${row.precision} pts</td></tr>`).join("")}</tbody></table></div></details>`;
}

// ---------- Início ----------
function viewInicio() {
  const p = state.profile, r = runeStatus(num(p.balance), clamp(p.rune, 0, 5));
  const next = nextLog(), team = teamEntries();
  const hunts = teamHuntAverages(CATALOG, team,
    { srPlus: SR_PLUS, tierOrder: TIER_ORDER, limit: 3 });
  const s = stats(state.sessions.map((x) => x.minutes ? x.balance / (x.minutes / 60) : 0));
  const damages = state.team.map((x) => num(x.damage));
  const hz3 = hazard(damages, "3x3", 0), hz2 = hazard(damages, "2x2x2", 0);
  const pr = profileRune();
  const lvl3 = hazardLevelFor(hz3.weakest, pr.rune), lvl2 = hazardLevelFor(hz2.weakest, pr.rune);
  const pct = r.cost ? Math.min(100, num(p.balance) / r.cost * 100) : 100;
  const toolDesc = { hunts: "quem apanha 2×/1,5×", rotacoes: "Hunt Finder completo",
    hazard: "6 danos, lure fraco manda", balls: "contador e médias", boost: "custo até +70, sem enrolação", estrelas: "Diamonds + kk + cópias", craft: "receita do dia" };
  return `<div class="home-grid">
    <section class="card">${eyebrow("inicio", "Personagem")}
      <h2>${p.char ? esc(p.char) : "Seu char"}</h2>
      <label>Char <input data-bind="profile.char" value="${esc(p.char)}" maxlength="40" placeholder="nome do char"></label>
      <div class="row"><label>Mundo <input data-bind="profile.world" value="${esc(p.world)}" maxlength="30" placeholder="seu mundo"></label>
      <label>Level <input data-bind="profile.level" type="number" min="1" max="2000" value="${esc(p.level)}"></label></div>
      <p class="muted">${user ? "Dados salvos na sua conta, isolados dos outros usuários." : "Visitante: dados só neste aparelho. Entre para salvar na conta."}</p>
    </section>
    <section class="card">${eyebrow("rune", "Pokélogs & runa")}
      <div class="rune-hero"><span class="big">${fmt(p.balance)}</span>
        <span class="of">/ ${fmt(r.cost || p.balance)} pts · runa de Attack nível ${pr.rune}${pr.assumed ? " (assumida — preencha em Pokélogs)" : ""}</span></div>
      <div class="bar" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <div class="bar-meta"><span>${r.cost ? `Faltam <strong>${fmt(r.missing)} pts</strong> pra runa ${r.next}` : "Runa no máximo ✓"}</span><span>${Math.round(pct)}%</span></div>
      <p class="muted">Comprar a runa gasta os pontos.</p>
      ${next ? `<div class="next-log">${(next.dexes || []).map((d) => dexImg(d)).join("")}
        <span>Próximo log<br><strong>${esc(next.name)}</strong>
        <span class="muted">+${stageRemaining(logStages(next.id))} pts${next.shard ? "" : " · sem gastar shard"}</span></span></div>` : ""}
      <button class="btn primary" data-goto="pokelogs">Abrir Pokélogs</button>
    </section>
    <section class="card">${eyebrow("time", "Meu time")}
      <h2>${team.length ? team.length + "/6 no time" : "Monte seu time"}</h2>
      ${team.length ? `<div class="row">${team.map((t) =>
          `<button type="button" class="chip team-chip" data-poke="${esc(entryName(t.entry))}">${spriteImg(t.entry)}<span><strong>${esc(entryName(t.entry))}</strong><br>${elChip(t.entry.fighting)}</span></button>`).join("")}</div>`
        : `<div class="empty">Nenhum Pokémon ainda (máx. 6).</div>`}
      ${damages.some((d) => d > 0) ? `<div class="stat-row">
        <div class="stat"><b>${lvl3.level >= 0 ? "H" + lvl3.level : "—"}</b><span>Hazard 3x3 fecha · fraco ${fmtK(hz3.weakest)}</span></div>
        <div class="stat"><b>${lvl2.level >= 0 ? "H" + lvl2.level : "—"}</b><span>Hazard 2x2x2 fecha · fraco ${fmtK(hz2.weakest)}</span></div>
        <div class="stat"><b>${fmtK(damages.reduce((a, b) => a + b, 0))}</b><span>dano total do time</span></div></div>
        <p class="muted">Pela tabela (runa R${pr.rune}): 3x3 ${hazardSummary(lvl3)} ·
        2x2x2 ${hazardSummary(lvl2)}${lvl2.level < 0 ? " — lure de 2 soma menos, é o formato" : ""}.</p>
        <p class="muted">Lures 3x3: ${hz3.lures.map(fmtK).join(" · ")} · 2x2x2: ${hz2.lures.map(fmtK).join(" · ")}</p>
        ${runeWarn(pr.assumed)}` : ""}
      ${hunts.length ? `<h3>Melhores hunts SR+ pela média do time</h3>${hunts.map(teamHuntLine).join("")}` : ""}
      <button class="btn" data-goto="time">${team.length ? "Ver meu time" : "Montar time"}</button>
    </section>
    <section class="card">${eyebrow("sessoes", "Sessões de hunt")}
      ${state.sessions.length ? `<div class="stat-row">
          <div class="stat"><b>${state.sessions.length}</b><span>sessão(ões)</span></div>
          <div class="stat"><b>${fmtK(s?.mean)}</b><span>balance/h médio</span></div></div>`
        : `<div class="empty">Nenhuma sessão registrada ainda.</div>`}
      <p><button class="btn" data-goto="sessoes">Registrar sessão</button></p>
      <h3>Ferramentas</h3>
      <div class="tool-shortcuts">${TOOLS.slice(0, 5).map(([id, l]) =>
        `<button class="tool-shortcut" data-tool="${id}">${icon(id)}<b>${l}</b><span>${toolDesc[id] || ""}</span></button>`).join("")}</div>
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
    <section class="card">${eyebrow("rune", "Pokélogs")}<h2>Saldo &amp; runa</h2>
      <p><span class="big">${fmt(p.balance)}/${fmt(r.cost)}</span> · faltam <strong>${fmt(r.missing)}</strong></p>
      <div class="bar"><i style="width:${r.cost ? Math.min(100, num(p.balance) / r.cost * 100) : 100}%"></i></div>
      <div class="row">
        <label>Saldo de pontos <input data-bind="profile.balance" type="number" min="0" max="100000" value="${esc(p.balance)}"></label>
        <label>Runa atual <select data-bind="profile.rune">
          <option value="" ${p.rune === "" || p.rune == null ? "selected" : ""}>— preencher</option>
          ${[0,1,2,3,4,5].map((n) =>
          `<option value="${n}" ${p.rune !== "" && p.rune != null && clamp(p.rune,0,5)===n?"selected":""}>${n}</option>`).join("")}</select></label>
      </div>
      <button class="btn primary" id="buyRune" ${r.canBuy ? "" : "disabled"}>Comprar runa ${r.next} (−${fmt(r.cost)} pts)</button>
      <p class="muted">Comprar gasta os pontos. Etapa já coletada não rende de novo — confira a 1ª medalha.</p>
      <p class="muted">Rota restante: <strong>${routeRemaining} pts</strong> em ${POKELOG_ROUTE.filter((l) => !stageComplete(logStages(l.id))).length} log(s).</p>
    </section>
    <section class="card">${eyebrow("pokelogs", "Rota")}<h2>Plano de shards</h2>
      ${next ? `<p>Próximo log: ${(next.dexes || []).map((d) => dexImg(d)).join("")} <strong>${esc(next.name)}</strong>
        (+${stageRemaining(logStages(next.id))} pts restantes${next.shard ? ", usa shard " + esc(next.shard) : ", sem gastar shard"})</p>` : "<p>Rota completa ✓</p>"}
      <p>Depois dele faltam <strong>${fmt(plan.afterFree)} pts</strong> → plano de <strong>${plan.shards} shards</strong>
         (≈+${fmt(plan.estimatedPoints)} pts, estimativa) · comprar <strong>${plan.toBuy}</strong> descontando o estoque.</p>
      <div class="row">
        <label>Estoque de shards <input data-bind="shardStock" type="number" min="0" max="10000" value="${esc(state.shardStock)}"></label>
        <label>Preço da shard (k/kk) <input data-bind="shardPrice" inputmode="decimal" value="${kkVal(state.shardPrice)}" placeholder="ex.: 2kk"></label>
      </div>
      ${state.shardPrice ? `<p>Custo estimado: <strong>${kk(plan.toBuy * num(state.shardPrice))}</strong> <span class="chip">estimativa</span></p>` : ""}
      <p class="muted">Antes de farmar: confirme Shiny Buff 100% + Pokélog Boost ligados.</p>
    </section>
    <section class="card">${eyebrow("pokelogs", "Checklist")}<h2>Rota em checklist · editor por etapa</h2>
      <p class="muted">Normal +1/+3/+6 = 10 pts · Shiny 1ª +2 · rota = normal + 1ª shiny = 12/log.
      Log antigo parcial: marque só as etapas já feitas — o restante recalcula sozinho.</p>
      ${POKELOG_ROUTE.map((l) => { const st = logStages(l.id), done = stageComplete(st);
        return `<div class="logrow${done ? " done" : ""}"><div class="logrow-head">
        <label><input type="checkbox" data-log="${l.id}" ${done ? "checked" : ""}>
          ${(l.dexes || []).map((d) => dexImg(d)).join("")} <strong>${esc(l.name)}</strong></label>
        <span class="chip ${done ? "ok" : "gold"}">${done ? "✓ feito" : "+" + stageRemaining(st) + " pts"}</span>
        <span class="muted">${esc(l.note || (l.shard ? "Shard " + l.shard : "sem shard"))}</span></div>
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
    const starPlanRow = starPlan(entry.tier, num(s.star), num(s.targetStar) || num(s.star),
      { diamondPriceKk: state.prices.diamond });
    const star = starPlanRow.supported
      ? { stars: Math.max(0, starPlanRow.to - starPlanRow.from), diamonds: starPlanRow.diamonds,
          kk: starPlanRow.kk, kkTotal: starPlanRow.kkTotal }
      : starCost(num(s.star), num(s.targetStar) || num(s.star),
        { diamondsPerStar: state.prices.starDiamonds, kkPerStar: state.prices.starKk,
          diamondPriceKk: state.prices.diamond });
    const boost = boostCost(num(s.boost), num(s.targetBoost) || num(s.boost), state.prices.boostKk);
    const parts = [held.cost, star.kkTotal, boost.kk];
    const totalKk = parts.every((v) => v !== null) ? parts.reduce((a, b) => a + b, 0) : null;
    const wants = held.cost > 0 || star.stars > 0 || boost.points > 0 || held.missingPrices.length;
    return { s, i, entry, held, star, boost, totalKk, wants };
  }).filter((r) => r.wants);
}
// Picker do slot: busca com imagem, tier e elemento que bate (datalist não
// mostra imagem). Ultimate fica fora (ainda indisponível no jogo).
function pickerMatches(query) {
  const q = normText(query).replace(/^★/, "").trim();
  const pool = CATALOG.filter((e) => e.variant !== "ultimate" && (e.tier || e.variant === "mega"));
  const score = (e) => {
    const name = normText(entryName(e)).replace(/^★/, "");
    if (!q) return 2;
    if (name.startsWith(q)) return 0;
    if (name.includes(q)) return 1;
    return 9;
  };
  return pool.map((e) => ({ e, s: score(e) })).filter((x) => x.s < 9)
    .sort((a, b) => a.s - b.s
      || TIER_ORDER.indexOf(a.e.tier || "T7") - TIER_ORDER.indexOf(b.e.tier || "T7")
      || entryName(a.e).localeCompare(entryName(b.e)))
    .slice(0, 10).map((x) => x.e);
}
function pickerResultsHtml(i, query) {
  const inTeam = new Set(teamEntries().map((t) => entryName(t.entry)));
  const list = pickerMatches(query);
  if (!list.length) return '<p class="muted">Nada com esse nome na base (sem tier = fora).</p>';
  return list.map((e) => {
    const label = entryName(e);
    const name = label.replace("★", '<span class="star">★</span>');
    return `<div class="picker-row"><button type="button" class="picker-item" data-pick="${i}" data-pick-name="${esc(label)}">
      ${spriteImg(e)}<span class="picker-main"><strong>${name}</strong>
      <span class="muted">${e.fighting ? "bate " + esc(e.fighting) + (e.fightingAssumed ? " (pelo tipo)" : "") : "elemento sem dados"} · ${esc(e.types.join("/"))} · ${movesLabel(e)}</span></span>
      ${e.tier ? tierChip(e.tier) : '<span class="chip">Mega · sem dados</span>'}
      ${inTeam.has(label) ? '<span class="chip">no time</span>' : ""}</button><button type="button" class="picker-view" data-poke="${esc(label)}" aria-label="Ver ficha e moveset de ${esc(label)}">${icon("eye")}<span>Moveset</span></button></div>`;
  }).join("");
}
// Card do slot (redesenho 29/12/2026, print do Flávio): hero com
// sprite/nome/tier, dano como número principal e held/estrela/boost
// como mini-stats alinhadas — sem chip solto repetindo o elemento.
// Trocar/Editar/Meta são botões que abrem painel só quando acionados.
function slotHero(entry) {
  const label = entryName(entry);
  const name = label.replace("★", '<span class="star">★</span>');
  const el = entry.fighting || entry.types[0];
  // Tipo no meta só quando acrescenta (dual ou diferente do que bate);
  // senão o chip do elemento já diz, sem repetir "Fada · Fada".
  const showTypes = entry.types.length > 1 || (entry.types[0] && entry.types[0] !== entry.fighting);
  const meta = [`#${entry.dex}`, showTypes ? entry.types.join("/") : "", `gen ${entry.gen}`,
    entry.hp ? "HP " + entry.hp : "", entry.level ? "lvl " + entry.level : ""]
    .filter(Boolean).join(" · ");
  return `<div class="slot-hero">
    <div class="avatar slot-avatar" style="--el:${elColor(el)}" aria-hidden="true"><span class="initial">${esc(entry.name[0])}</span>${spriteImg(entry, "avatar-img")}</div>
    <div class="slot-hero-main">
      <div class="slot-name-row"><span class="slot-name">${name}</span>${tierChip(entry.tier)}</div>
      <div class="slot-meta">${esc(meta)}</div>
      <div class="slot-chips">${entry.fighting
        ? elChip(entry.fighting, (entry.fighting !== entry.types[0] ? " · bate" : "")
          + (entry.fightingAssumed ? " (pelo tipo)" : "")) : ""}${sourceSeal(entry)}</div>
      ${entry.note ? `<div class="slot-note">${esc(entry.note)}</div>` : ""}
    </div></div>`;
}
function slotStats(s, entry) {
  const meta = (v, fmt) => num(v) ? `<small class="slot-stat-meta">meta ${fmt(num(v))}</small>` : "";
  const cell = (cls, iconName, label, value, sub = "") =>
    `<div class="slot-stat ${cls}"><span class="slot-stat-label">${icon(iconName)}${label}</span>
      <strong>${value}</strong>${sub}</div>`;
  return `<div class="slot-stats${entry ? "" : " dim"}">
    ${cell("main", "hazard", "Dano", num(s.damage) ? fmtK(num(s.damage)) : "—",
      `<small>${num(s.damage) ? "dummy · final" : "preencher"}</small>`)}
    ${cell("", "shield", "Held", `<span title="${esc(s.held || "")}">${esc(s.held || "—")}</span>`, meta(s.targetHeld, (v) => "T" + v))}
    ${cell("", "estrelas", "Estrela", `<span class="star">★</span>${num(s.star)}`,
      meta(s.targetStar, (v) => "★" + v))}
    ${cell("", "boost", "Boost", "+" + num(s.boost), meta(s.targetBoost, (v) => "+" + v))}
  </div>`;
}
function viewTime() {
  const team = teamEntries();
  const summary = teamDamageSummary(state.team.map((s) => s.damage));
  const damages = summary.damages;
  const names = state.team.map((s) => s.name);
  const duplicated = new Set(names.filter((n, i) => n && names.indexOf(n) !== i));
  const rows = improvementRows();
  const rowBySlot = new Map(rows.map((r) => [r.i, r]));
  // Elementos que o time bate (na ordem dos slots), com quem caça cada um.
  const elements = [];
  for (const t of team) {
    if (!t.entry.fighting) continue;
    let g = elements.find((x) => x.element === t.entry.fighting);
    if (!g) { g = { element: t.entry.fighting, members: [] }; elements.push(g); }
    g.members.push(t);
  }
  const teamHunts = teamHuntAverages(CATALOG, team,
    { srPlus: SR_PLUS, tierOrder: TIER_ORDER, limit: 8 });
  const required = num(state.teamHazard?.required); // alvo manual (opcional)
  const pr = profileRune();
  const hzByFormat = ["3x3", "2x2x2"].map((format) => {
    const base = hazard(damages, format, 0);
    const lvl = hazardLevelFor(base.weakest, pr.rune);
    // Sem alvo manual, o "falta por lure" mira o próximo Hazard da tabela.
    const target = required || (lvl.next ? lvl.next.required : lvl.required);
    return { format, groups: lureGroups(format), lvl, target,
      res: hazard(damages, format, target) };
  });
  const teamLabels = new Set(team.map((t) => entryName(t.entry)));
  // Rotação do elemento dominante: time ideal vs time atual. A recomendação
  // de melhoria nasce da rotação (Fada, Fogo...), não solta.
  const dominant = [...elements].sort((a, b) => b.members.length - a.members.length)[0] || null;
  const rotation = dominant ? ROTATIONS.find((r) => r.element === dominant.element) : null;
  const ideal = dominant ? rotationTeam(CATALOG, dominant.element, TIER_ORDER) : [];
  const idealMissing = ideal.filter((e) => !teamLabels.has(entryName(e)));
  // Trocas: candidatos da rotação de cada elemento do time (ideal que falta,
  // ★Smeargle elemental, Mega, shiny SR+) + shiny da mesma espécie.
  const swapMap = new Map();
  for (const g of elements)
    for (const c of swapCandidates(CATALOG, g.element, teamLabels, TIER_ORDER, SR_PLUS)) {
      const label = entryName(c.entry);
      const cur = swapMap.get(label) || { entry: c.entry, reasons: [] };
      for (const r of c.reasons) if (!cur.reasons.includes(r)) cur.reasons.push(r);
      swapMap.set(label, cur);
    }
  for (const t of team) {
    if (t.entry.variant !== "normal") continue;
    const shiny = CATALOG.find((e) => e.dex === t.entry.dex && e.variant === "shiny" && e.tier);
    if (shiny && !teamLabels.has(entryName(shiny))) {
      const cur = swapMap.get(entryName(shiny)) || { entry: shiny, reasons: [] };
      cur.reasons.push("shiny da mesma espécie de " + t.entry.name);
      swapMap.set(entryName(shiny), cur);
    }
  }
  // Reinvestimento no novo: held sequencial até o tier do slot que ele ocupa.
  const weakestHeldTier = summary.weakestIndex >= 0
    ? heldTierOf(state.team[summary.weakestIndex].held) : 0;
  const heldPrices = {}; for (let t = 1; t <= 6; t++) heldPrices[t] = state.prices["heldT" + t];
  const reinvest = weakestHeldTier ? heldCost(0, weakestHeldTier, heldPrices) : { cost: 0, missingPrices: [] };
  const swaps = [...swapMap.values()]
    .sort((a, b) => Number(idealMissing.some((e) => entryName(e) === entryName(b.entry)))
        - Number(idealMissing.some((e) => entryName(e) === entryName(a.entry)))
      || TIER_ORDER.indexOf(a.entry.tier || "T7") - TIER_ORDER.indexOf(b.entry.tier || "T7")
      || entryName(a.entry).localeCompare(entryName(b.entry)))
    .slice(0, 6)
    .map((c) => {
      const balls = BALL_REF[c.entry.tier] || null;
      const ballsKk = swapCostKk(balls, state.prices.ball);
      const totalKk = ballsKk !== null && reinvest.cost !== null ? ballsKk + reinvest.cost : ballsKk;
      return { ...c, balls, ballsKk, reinvestKk: reinvest.cost, totalKk, kk: totalKk };
    });
  // Próximos passos automáticos por membro: held × estrela × boost comparáveis.
  const autoSteps = team.flatMap((t) => nextSteps(t.slot, state.prices, t.entry.tier)
    .map((st) => ({ ...st, entry: t.entry, slotIndex: t.i })));
  const { ranked, best, unpriced } = rankOptions([
    ...autoSteps.map((st) => ({ kind: st.kind, label: `${entryName(st.entry)}: ${st.label}`, kk: st.kk, entry: st.entry })),
    ...rows.map((r) => ({ kind: "meta", label: "Meta de " + entryName(r.entry), kk: r.totalKk, entry: r.entry })),
    ...swaps.map((sw) => ({ kind: "trocar", label: "Trocar por " + entryName(sw.entry), kk: sw.kk, entry: sw.entry })),
  ]);
  const targetSlot = summary.weakestIndex >= 0 ? summary.weakestIndex
    : state.team.findIndex((s) => !s.name);
  const slotCard = (s, i) => {
    const entry = findEntry(s.name);
    const r = rowBySlot.get(i);
    const weakest = summary.weakestIndex === i && !!entry;
    // Painel nasce fechado (card limpo); nome não achado já abre a busca
    // pra pessoa corrigir. Depois, só o botão que ela tocar.
    if (slotPanels[i] === undefined) slotPanels[i] = !entry && s.name ? "trocar" : "";
    const panel = slotPanels[i];
    const el = entry?.fighting || entry?.types[0];
    const tool = (id, iconName, label, dot = false) =>
      `<button type="button" class="slot-tool${panel === id ? " active" : ""}"
        data-slot-panel="${i}:${id}" aria-expanded="${panel === id}">${icon(iconName)}${label}${dot ? '<span class="slot-tool-dot" aria-hidden="true"></span>' : ""}</button>`;
    const panels = {
      trocar: `<div class="slot-panel">
        <label class="slot-field"><span>${entry ? "Trocar por" : "Buscar Pokémon"}</span>
          <input data-picker="${i}" maxlength="60" autocomplete="off"
            placeholder="nome — ex.: Delcatty, Mega Clefable, Smeargle"></label>
        <div class="picker-results" id="picker-${i}" hidden></div>
        ${entry ? '<p class="slot-hint">Trocar mantém dano, held, estrela e boost do slot — ajuste depois se precisar.</p>' : ""}
      </div>`,
      editar: `<div class="slot-panel"><div class="slot-fields">
          <label class="slot-field"><span>Dano dummy (k/kk)</span>
            <input data-team="${i}" data-field="damage" inputmode="decimal" value="${s.damage ? fmtK(num(s.damage)) : ""}" placeholder="ex.: 213k"></label>
          <label class="slot-field"><span>Held atual</span>
            <input data-team="${i}" data-field="held" list="heldList" value="${esc(s.held)}" maxlength="30"></label>
          <label class="slot-field"><span>Estrelas</span>
            <input data-team="${i}" data-field="star" type="number" min="0" max="5" value="${esc(s.star)}"></label>
          <label class="slot-field"><span>Boost</span>
            <input data-team="${i}" data-field="boost" type="number" min="0" max="100" value="${esc(s.boost)}"></label>
        </div>
        <p class="slot-hint">Dano do dummy já é o final com o held e sem a runa — held não soma de novo.
        Pode digitar 213, 213k, 213.000 ou 0,213kk.</p>
      </div>`,
      meta: `<div class="slot-panel"><div class="slot-fields meta">
          <label class="slot-field"><span>Held alvo</span>
            <input data-team="${i}" data-field="targetHeld" type="number" min="0" max="6" value="${esc(s.targetHeld)}" placeholder="tier 5"></label>
          <label class="slot-field"><span>Estrela alvo</span>
            <input data-team="${i}" data-field="targetStar" type="number" min="0" max="5" value="${esc(s.targetStar)}" placeholder="★5"></label>
          <label class="slot-field"><span>Boost alvo</span>
            <input data-team="${i}" data-field="targetBoost" type="number" min="0" max="100" value="${esc(s.targetBoost)}" placeholder="+70"></label>
        </div>
        ${r ? `<div class="slot-meta-cost"><span>held ${kk(r.held.cost)}${r.held.missingPrices.length ? ` (falta preço T${r.held.missingPrices.join(", T")})` : ""}</span>
          <span>estrela ${r.star.diamonds === null ? "sem dados" : r.star.diamonds + " Diamonds"} + ${kk(r.star.kk)}</span>
          <span>boost ${kk(r.boost.kk)}${r.boost.over70 ? " (só até +70)" : ""}</span>
          <strong>total ${kk(r.totalKk)}</strong></div>`
          : '<p class="slot-hint">Defina um alvo pra ver o custo da meta aqui e no ranking de melhorias.</p>'}
      </div>`,
    };
    return `<section class="card slot${weakest ? " weakest" : ""}${entry ? "" : " empty-slot"}"
        ${el ? `style="--el:${elColor(el)}"` : ""} aria-label="Slot ${i + 1}${entry ? ": " + esc(entryName(entry)) : " vazio"}">
      <div class="slot-top">
        <span class="slot-tag">Slot ${i + 1}</span>
        ${weakest ? `<span class="slot-weak">${icon("hazard")}menor dano</span>` : ""}
        <span class="slot-actions">
          <button type="button" class="slot-icon-btn" data-slot-move="${i}:-1" ${i === 0 ? "disabled" : ""}
            title="Mover pra cima (ordem dos lures)" aria-label="Mover slot ${i + 1} pra cima">${icon("chevUp")}</button>
          <button type="button" class="slot-icon-btn" data-slot-move="${i}:1" ${i === 5 ? "disabled" : ""}
            title="Mover pra baixo (ordem dos lures)" aria-label="Mover slot ${i + 1} pra baixo">${icon("chevDown")}</button>
          ${s.name ? `<button type="button" class="slot-icon-btn danger" data-slot-clear="${i}"
            title="Remover do time" aria-label="Remover ${esc(s.name)} do time">${icon("x")}</button>` : ""}
        </span>
      </div>
      ${entry ? slotHero(entry)
        : `<div class="slot-empty"><span class="slot-empty-ball" aria-hidden="true"></span>
            <strong>${s.name ? "Não achei “" + esc(s.name) + "”" : "Slot vazio"}</strong>
            <span>${s.name ? "Escolha um Pokémon na busca abaixo." : "Adicione um Pokémon pra fechar o time de 6."}</span>
          </div>`}
      ${slotStats(s, entry)}
      ${entry && duplicated.has(s.name) ? '<p class="slot-warn">⚠ Repetido no time.</p>' : ""}
      ${entry && !num(s.damage) ? '<p class="slot-warn">Sem dano do dummy: conta 0 no Hazard.</p>' : ""}
      ${num(s.boost) > 70 || num(s.targetBoost) > 70 ? '<p class="slot-warn">Boost acima de +70: método muda, custo/chance <strong>sem dados</strong> — cálculo para em +70.</p>' : ""}
      <div class="slot-tools" role="group" aria-label="Ações do slot ${i + 1}">
        ${tool("trocar", entry ? "swap" : "plus", entry ? "Trocar" : "Adicionar")}
        ${tool("editar", "edit", "Editar")}
        ${tool("meta", "hunts", "Meta", !!r)}
      </div>
      ${panels[panel] || ""}
    </section>`;
  };
  const lureHtml = ({ format, groups, res, lvl, target }) => `
    <h3>${format} — lure mais fraco <strong>${fmtK(res.weakest)}</strong></h3>
    <p>${hazardSummary(lvl)} <span class="muted">(tabela, runa R${pr.rune})</span>
      ${required ? (res.closes ? '<span class="check">alvo manual fecha ✓</span>'
        : `<span class="chip gold">alvo manual: faltam ${fmtK(res.missing)}</span>`) : ""}</p>
    ${lvl.level < 0 ? '<p class="muted">Lure de 2 soma menos que lure de 3 — com esse dano o formato não alcança o H0; não é erro de conta.</p>' : ""}
    <div class="row lures">${groups.map((g, li) => `
      <div class="lure${res.lures[li] === res.weakest ? " weak" : ""}">
        <strong>Lure ${li + 1} · ${fmtK(res.lures[li])}</strong>
        ${res.lures[li] === res.weakest ? '<span class="chip gold">mais fraco</span>' : ""}
        ${g.map((i) => { const e = findEntry(state.team[i].name);
          return `<div class="lure-member">${e ? spriteImg(e) : ""}<span>${e ? esc(entryName(e)) : "slot " + (i + 1) + " vazio"}
            <span class="muted">${fmtK(damages[i])}</span></span></div>`; }).join("")}
        ${res.perLureMissing[li] > 0
          ? `<div class="muted">faltam ${fmtK(res.perLureMissing[li])} neste lure pro ${required ? "alvo manual" : lvl.next ? "H" + lvl.next.level : "H" + lvl.level}</div>`
          : '<div class="check">fecha ✓</div>'}
      </div>`).join("")}</div>`;
  return `<datalist id="heldList">${[1,2,3,4,5,6].map((t) => `<option value="Attack T${t}">`).join("")}</datalist>
  <section class="card team-head">${eyebrow("time", "Meu time")}<div class="row spread"><h2>Seu time de 6</h2>
    <span class="chip">${team.length}/6 Pokémon</span></div>
    ${team.length ? `<div class="row">${team.map((t) =>
        `<span class="chip team-chip">${spriteImg(t.entry)}<span><strong>${esc(entryName(t.entry))}</strong><br>${elChip(t.entry.fighting)}</span></span>`).join("")}</div>
      <p class="muted">Elementos: ${elements.map((g) => `<strong>${esc(g.element)}</strong> (${g.members.length})`).join(" · ") || "sem dados"}
      · dano total <strong>${fmtK(summary.total)}</strong>${summary.weakestIndex >= 0
        ? ` · menor dano: slot ${summary.weakestIndex + 1}` : ""}</p>`
      : '<p class="muted">Monte o time nos slots abaixo — hunts, Hazard e melhorias aparecem sozinhos.</p>'}
  </section>
  <div class="grid team-grid">${state.team.map(slotCard).join("")}</div>
  <div class="grid">
    <section class="card">${eyebrow("hunts", "Hunts")}<h2>O que o time caça</h2>
      ${team.length ? `<p class="muted">Pela <strong>média dos ${team.length} Pokémon</strong> do time
        (${elements.map((g) => `${esc(g.element)} ×${g.members.length}`).join(" · ") || "sem elemento que bate"}),
        não por cada elemento separado. Expanda um alvo pra ver quem puxa pra baixo.</p>
        ${elements.some((g) => g.element === "Fada" || g.element === "Dragão")
          ? '<p class="muted">Passivas: Fada e Dragão batem 2× em todo Dragão — caçando Dragão, servem Fada, Gelo e Dragão.</p>' : ""}
        ${teamHunts.map(teamHuntLine).join("")
          || '<p class="muted">Nenhum alvo SR+ acima de 1× na média desse time.</p>'}
        <p class="muted">Só Super Rare pra cima, multiplicador líquido (sem 4×).</p>`
        : '<p class="muted">Monte o time para ver o que ele caça pela média.</p>'}
    </section>
    <section class="card">${eyebrow("hazard", "Hazard")}<h2>Hazard com esse dano</h2>
      <p class="muted">Pela tabela de dano por Hazard (runa R${pr.rune} do seu perfil) — automático.
      Ordem dos slots = ordem dos lures (↑↓ nos slots pra balancear).
      O lure mais fraco manda. Dano do dummy já é final com held, sem runa.</p>
      ${runeWarn(pr.assumed)}
      ${summary.filledCount ? hzByFormat.map(lureHtml).join("")
        : '<p class="muted">Preencha o dano do dummy nos slots para ver os lures.</p>'}
      ${hazardTableHtml(pr.rune, hzByFormat[0].lvl.level)}
      <details><summary>Alvo manual (opcional, fora da tabela)</summary>
      <label>Dano exigido por lure
        <input data-bind="teamHazard.required" inputmode="decimal" value="${state.teamHazard?.required ? fmtK(num(state.teamHazard.required)) : ""}" placeholder="ex.: 652k — vazio usa a tabela"></label></details>
      <p class="muted">Simulação bruta e separada (cenários): <button class="btn small ghost" data-tool="hazard">Dano &amp; Hazard</button></p>
    </section>
    <section class="card">${eyebrow("tier", "Investimento")}<h2>Melhorias futuras · melhorar × trocar</h2>
      ${dominant ? `<h3>Rotação ${elChip(dominant.element)}${rotation ? ` <span class="chip">#${rotation.rank} das rotações${rotation.score ? " · " + rotation.score : ""}</span>` : ""}</h3>
      <p class="muted">Bate 2× em: <strong>${typesHitBy(dominant.element).join(", ") || "—"}</strong>${passiveNote(dominant.element) ? " · " + passiveNote(dominant.element) : ""}.
      Time ideal da rotação (da tier list atual) vs seu time:</p>
      <div class="row">${ideal.map((e) => { const has = teamLabels.has(entryName(e));
        return `<span class="chip team-chip${has ? "" : " missing"}">${spriteImg(e)}<span><strong>${esc(entryName(e))}</strong><br>${e.tier ? tierChip(e.tier) : '<span class="chip">Mega · sem dados</span>'} ${has ? '<span class="check">no time ✓</span>' : state.owned?.[entryName(e)] ? '<span class="check">você tem ✓</span>' : '<span class="chip gold">falta</span>'}</span></span>`; }).join("")}</div>
      ${idealMissing.length ? `<p class="muted">Falta pra fechar a rotação: <strong>${idealMissing.map((e) => esc(entryName(e))).join(" · ")}</strong> — são as trocas prioritárias abaixo.</p>`
        : '<p class="check">Seu time já fecha a rotação ideal ✓ — o próximo passo é investir em quem está.</p>'}
      <p class="muted">Outras rotações: <button class="btn small ghost" data-tool="rotacoes">Rotações · Hunt Finder</button></p>` : ""}
      ${best ? `<p class="verdict"><span class="trophy" aria-hidden="true">🏆</span><span>Próximo passo recomendado: <strong>${esc(best.label)}</strong> · ${kk(best.kk)}</span> <span class="chip">estimativa</span></p>` : ""}
      ${ranked.length ? `<h3>Ranking de opções (held × estrela × boost × troca)</h3>${ranked.slice(0, 10).map((o, i) =>
        `<p class="option${i === 0 ? " best" : ""}">${spriteImg(o.entry)} <strong>${esc(o.label)}</strong>
          <span class="chip">${o.kind}</span> · <strong>${kk(o.kk)}</strong> <span class="chip">estimativa</span></p>`).join("")}` : ""}
      ${autoSteps.length ? `<h3>Próximo passo de cada membro</h3>${team.map((t) => `
        <p>${spriteImg(t.entry)} <strong>${esc(entryName(t.entry))}</strong> —
        ${autoSteps.filter((st) => st.slotIndex === t.i).map((st) =>
          `${esc(st.label)}: <strong>${kk(st.kk)}</strong> <span class="muted">(${esc(st.detail)})</span>`).join(" · ")}</p>`).join("")}
        <p class="muted">Ganho de dano de held/estrela/boost: <strong>sem dados aqui</strong> — compare o custo e confirme no dummy depois (dummy já é final com held, sem runa).</p>` : ""}
      ${rows.length ? `<h3>Suas metas definidas</h3>${rows.map((r) => `<p>${spriteImg(r.entry)} <strong>${esc(entryName(r.entry))}</strong> —
        held ${kk(r.held.cost)}${r.held.missingPrices.length ? ` (falta preço T${r.held.missingPrices.join(", T")})` : ""} ·
        estrela ${r.star.diamonds === null ? "sem dados" : r.star.diamonds + " Diamonds"} + ${kk(r.star.kk)} ·
        boost ${kk(r.boost.kk)}${r.boost.over70 ? " (só até +70)" : ""} ·
        <strong>total ${kk(r.totalKk)}</strong></p>`).join("")}` : ""}
      ${swaps.length ? `<h3>Trocar por melhor (da rotação)</h3>${swaps.map((sw) => `
        <div class="option">${pokeCard(sw.entry, "", { moveset: false })}
        <p>${sw.reasons.map((r) => `<span class="chip gold">${esc(r)}</span>`).join(" ")}</p>
        <p class="muted">${sw.balls ? `Balls (max broke de referência): ~${fmt(sw.balls)} <span class="chip">estimativa</span>` : "Balls de referência: sem dados pra esse tier"}${sw.ballsKk !== null
          ? ` ≈ <strong>${kk(sw.ballsKk)}</strong>` : sw.balls ? " · preço da ball sem dados (preencha em Preços)" : ""}
          ${sw.reinvestKk !== null && sw.reinvestKk > 0 ? `· reinvestir held até T${weakestHeldTier}: <strong>${kk(sw.reinvestKk)}</strong> · total <strong>${kk(sw.totalKk)}</strong>` : ""}
          ${targetSlot >= 0 ? `· entra no slot ${targetSlot + 1}${summary.weakestIndex >= 0 ? " (menor dano)" : " (vazio)"}` : ""}</p>
        ${targetSlot >= 0 ? `<button class="btn small" data-apply-swap="${esc(entryName(sw.entry))}">Colocar no slot ${targetSlot + 1}</button>
        <span class="muted">mantém dano/held do slot — ajuste depois de trocar</span>` : ""}
        </div>`).join("")}` : ""}
      ${unpriced.length ? `<p class="muted">Fora do veredito por falta de preço (sem dados): ${[...new Set(unpriced.map((o) => o.label))].slice(0, 8).map(esc).join(" · ")}.
        <button class="btn small ghost" data-tool="precos">Preços do servidor</button></p>`
        : '<p class="muted">Preços em Ferramentas → Preços do servidor (estimativa, editável).</p>'}
      <p class="muted">Held sequencial sem revenda; estrela = Diamonds + kk; boost para em +70 (acima, sem dados).</p>
    </section>
  </div>`;
}

// ---------- Tier List ----------
const TIER_LABEL = { Mythic: "Mythic", Legendary: "Legendary · Lendário",
  "Ultra Rare": "Ultra Rare", "Super Rare": "Super Rare" };
function viewTier(q = "") {
  // Filtro de elemento é efêmero (não persiste no estado/conta), igual à aba.
  const variant = viewTier.variant || "shiny";
  const element = viewTier.element || "";
  if (q) viewTier.q = q; // busca global preservada ao trocar aba/elemento
  const query = viewTier.q || "";
  const base = CATALOG.filter((e) => e.variant === variant
    && (variant === "ultimate" || variant === "mega" || e.tier))
    .filter((e) => !query || entryName(e).toLowerCase().includes(query)
      || (e.tier || "").toLowerCase().includes(query)
      || e.types.some((t) => t.toLowerCase().includes(query))
      || (e.fighting || "").toLowerCase().includes(query))
    .sort((a, b) => a.dex - b.dex);
  const list = base.filter((e) => matchesElement(e, element));
  const counts = Object.fromEntries(TYPES.map((t) =>
    [t, base.filter((e) => matchesElement(e, t)).length]));
  const groups = (variant === "ultimate"
    ? [{ tier: "Ultimate (indisponível)", items: list }]
    : [...TIER_ORDER.map((t) => ({ tier: t, items: list.filter((e) => e.tier === t) })),
       { tier: "Sem tier confirmado", items: list.filter((e) => !e.tier) }])
      .filter((g) => g.items.length);
  return `<section class="card">${eyebrow("tier", "Base de tiers")}<div class="row spread"><h2>Tier List</h2>
    <span class="chip">fonte atual · base ${CATALOG_COUNT || CATALOG.length} registros</span></div>
    <div class="row variant-tabs">${[["normal", "Normal"], ["shiny", "★ Shiny"], ["mega", "Mega"], ["ultimate", "Ultimate (indisponível)"]]
      .map(([v, l]) => `<button class="btn small ${variant === v ? "primary" : ""}" data-variant="${v}">${l}</button>`).join("")}</div>
    <p class="muted">Normal e ★Shiny separados; estrela dourada no nome. Sem tier em fonte atual = fora da lista.
    Ultimate separado (indisponível). Selo mostra a fonte de cada ficha.</p>
    <div class="tier-filter-head"><strong>Elemento</strong></div>
    <div class="el-grid tier-elements">
      <button class="el-btn ${!element ? "active" : ""}" style="--el:var(--accent)" data-tier-element="" aria-pressed="${!element}">Todos <small>${base.length}</small></button>
      ${TYPES.map((t) => `<button class="el-btn ${element === t ? "active" : ""}" style="--el:${elColor(t)}" data-tier-element="${esc(t)}" aria-pressed="${element === t}">${esc(t)} <small>${counts[t]}</small></button>`).join("")}
    </div>
    <p class="muted tier-count"><strong>${list.length}</strong> Pokémon${element ? ` · ${esc(element)}` : ""}${query ? ` · busca “${esc(query)}” <button class="btn small ghost" data-tier-clear-q>limpar busca</button>` : ""}</p>
    ${groups.map((g, i) => `<section class="tier-section">
      <div class="tier-head tier-${Math.min(i, 6)}"><h3>${esc(TIER_LABEL[g.tier] || g.tier)}</h3>
      <span class="chip">${g.items.length} Pokémon</span></div>
      <div class="tier-grid">${g.items.map((e) => `<div class="card" data-poke="${esc(entryName(e))}">${pokeCard(e)}</div>`).join("")}</div>
    </section>`).join("") || '<div class="empty">Nada nesse filtro.</div>'}
  </section>`;
}

// ---------- Sessões de hunt ----------
function viewSessoes() {
  const rows = state.sessions.map((s, i) => ({ ...s, i, perH: s.minutes ? s.balance / (s.minutes / 60) : 0, xpH: s.minutes ? s.xp / (s.minutes / 60) : 0 }));
  const groups = sessionGroups(state.sessions);
  const best = groups[0];
  const s = stats(rows.map((r) => r.perH));
  const shown = rows.filter((r) => !sessionQuery || r.hunt.toLowerCase().includes(sessionQuery)).reverse();
  const totals = {
    xp: rows.reduce((a, r) => a + (Number(r.xp) || 0), 0),
    gold: rows.reduce((a, r) => a + (Number(r.balance) || 0), 0),
    damage: rows.reduce((a, r) => a + (r.damage != null ? Number(r.damage) || 0 : 0), 0),
    damageSessions: rows.filter((r) => r.damage != null).length,
    minutes: rows.reduce((a, r) => a + (Number(r.minutes) || 0), 0),
  };
  const dateLabel = (date) => {
    const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : date || "sem data";
  };
  const metric = (label, value, sub = "") => `<div class="session-metric">
    <span>${label}</span><strong>${value}</strong>${sub ? `<small>${sub}</small>` : ""}</div>`;
  return `<div class="grid">
    <section class="card">${eyebrow("sessoes", "Registrar")}<h2>Como funciona</h2><ol class="steps">
      <li>Cole o JSON do Hunt Analyzer — o site lê e preenche tudo sozinho.</li>
      <li>Confira a prévia e toque em Registrar. Fica salvo ${user ? "na sua conta" : "neste aparelho"}.</li></ol>
      <label>JSON do Hunt Analyzer <textarea id="sessionJson" rows="4" maxlength="20000" placeholder="Cole aqui o JSON exportado do jogo…"></textarea></label>
      <p id="jsonMsg" class="muted"></p>
      <div class="row">
        <label>Hunt (já vem do JSON) <input id="sHunt" maxlength="60" placeholder="nome da hunt"></label>
        <label>Minutos <input id="sMin" type="number" min="1" max="10080"></label>
        <label>Balance (k/kk) <input id="sBal" inputmode="decimal" placeholder="ex.: 2kk"></label>
        <label>XP (k/kk) <input id="sXp" inputmode="decimal" placeholder="ex.: 1200k"></label>
        <label>Dano (k/kk) <input id="sDamage" inputmode="decimal" placeholder="ex.: 114k"></label>
      </div>
      <p class="muted">Sem JSON? Preenche manual nos campos acima, do mesmo jeito.</p>
      <p id="sessionPreview" class="muted"></p>
      <button class="btn primary" id="addSession">Registrar sessão</button>
    </section>
    <section class="card">${eyebrow("hunts", "Desempenho")}<h2>Resumo</h2>
      ${rows.length ? `<div class="session-best">
          <span class="session-best-label">Melhor farm</span>
          <div class="session-best-main">${findByName(best.hunt) ? spriteImg(findByName(best.hunt)) : ""}
            <strong>${esc(best.hunt)}</strong><b>${fmtK(best.perH)}/h</b></div>
          <small>média de ${best.n} ${best.n === 1 ? "sessão" : "sessões"}</small>
        </div>
        <div class="session-summary-line">
          <span>Balance/h médio <strong>${fmtK(s?.mean || 0)}</strong></span>
          <span>mediana <strong>${fmtK(s?.median || 0)}</strong></span>
          <span>tempo <strong>${fmt(totals.minutes)} min</strong></span>
        </div>
        <div class="session-metrics session-totals" aria-label="Totais das sessões">
          ${metric("XP feito", fmtK(totals.xp), "total")}
          ${metric("Gold feito", fmtK(totals.gold), "balance total")}
          ${metric("Dano", totals.damageSessions ? fmtK(totals.damage) : "sem dados",
            totals.damageSessions === rows.length ? "total"
              : totals.damageSessions ? `em ${totals.damageSessions} de ${rows.length} sessões` : "sem registro")}
        </div>
        <h3>Ranking por hunt</h3><div class="session-ranking">${groups.map((g) =>
          `<div class="session-rank-row">
            <div class="session-rank-head">
              <span class="session-rank-name">${findByName(g.hunt) ? spriteImg(findByName(g.hunt)) : ""}<strong>${esc(g.hunt)}</strong><small>${g.n}×</small></span>
              <b>${fmtK(g.perH)}/h</b>
            </div>
            <div class="session-rank-meta">XP/h ${fmtK(g.xpH)} · XP feito ${fmtK(g.xp)} · gold feito ${fmtK(g.balance)} · dano ${g.damageSessions ? fmtK(g.damage) : "sem dados"}</div>
            <div class="huntbar"><i style="width:${best.perH > 0 ? Math.max(0, Math.min(100, g.perH / best.perH * 100)) : 0}%"></i></div>
          </div>`).join("")}</div>
        <details open><summary>Histórico (${rows.length})</summary>
          <label>Buscar <input id="sessionSearch" value="${esc(sessionQuery)}" maxlength="60" placeholder="nome da hunt"></label>
          <div class="session-history">${shown.map((r) => `<article class="session-entry">
            <div class="session-entry-head">
              <span class="session-entry-name">${findByName(r.hunt) ? spriteImg(findByName(r.hunt)) : ""}<strong>${esc(r.hunt)}</strong></span>
              <span class="session-entry-date">${esc(dateLabel(r.date))}</span>
              <button class="btn small ghost session-delete" data-del-session="${r.i}"
                aria-label="Apagar sessão de ${esc(r.hunt)}">apagar</button>
            </div>
            <p class="session-entry-meta">${fmt(r.minutes)} min${r.kills ? ` · ${fmt(r.kills)} kills` : ""} · balance/h ${fmtK(r.perH)}${r.loot != null || r.supplies != null
              ? ` · loot ${fmtK(r.loot || 0)} · gastos ${fmtK(r.supplies || 0)}` : ""}</p>
            <div class="session-metrics">
              ${metric("XP feito", fmtK(r.xp), `XP/h ${fmtK(r.xpH)}`)}
              ${metric("Gold feito", fmtK(r.balance), "balance")}
              ${metric("Dano", r.damage != null ? fmtK(r.damage) : "sem dados",
                r.damage != null && r.minutes ? `dano/h ${fmtK(r.damage / (r.minutes / 60))}` : "sem registro")}
            </div>
          </article>`).join("")}
          </div>${shown.length ? "" : '<p class="muted">Nada nessa busca.</p>'}</details>`
        : '<div class="empty">Nenhuma sessão ainda. Registre a primeira ao lado.</div>'}
    </section>
  </div>`;
}

// ---------- Ferramentas ----------
function toolHunts() {
  const hunts = bestHunts(huntElement, 60);
  const two = hunts.filter((h) => h.mult === 2), half = hunts.filter((h) => h.mult === 1.5);
  return `<h2>Hunts por elemento</h2>
    <p class="muted">Só Super Rare pra cima, multiplicador líquido (sem 4×; Fada e Dragão batem 2× em todo Dragão).</p>
    <div class="el-grid">${TYPES.map((t) =>
      `<button class="el-btn ${huntElement === t ? "active" : ""}" style="--el:${elColor(t)}" data-hunt-element="${esc(t)}">${esc(t)}</button>`).join("")}</div>
    <h3>${elChip(huntElement)} a 2× (${two.length})</h3>${two.map(huntLine).join("") || '<div class="empty">Nenhuma na base.</div>'}
    <h3>${elChip(huntElement)} a 1,5× (${half.length})</h3>${half.map(huntLine).join("") || '<div class="empty">Nenhuma na base.</div>'}
    <p class="muted">Kill/h e mapa ficam na fonte da comunidade — <button class="btn small ghost" data-tool="rotacoes">abrir Hunt Finder</button></p>`;
}
// Rotações em 3 camadas (02/01/2027, inspirado no pkatools/rotacoes):
// inicial = pool de núcleo, opções = trocas do mesmo nível, melhorias =
// SR+ + ★Smeargle + Mega. Resumo curto no card; moveset na janela.
const ownedLabels = () => new Set(Object.keys(state.owned || {}));
function rotationCard(e, { teamLabels, owned, nextLabel = "" }) {
  const label = entryName(e);
  const name = label.replace("★", '<span class="star">★</span>');
  const role = ROLE_OF[label];
  const target = role ? dpsTarget(role, e.tier) : null;
  const inTeam = teamLabels.has(label), has = owned.has(label);
  return `<div class="rot-card${label === nextLabel ? " next" : ""}${has || inTeam ? " have" : ""}">
    <button type="button" class="rot-card-main" data-poke="${esc(label)}" aria-label="Abrir ficha de ${esc(label)}">
      ${spriteImg(e, "rot-sprite")}
      <span class="rot-name">${name}</span>
      <span class="rot-chips">${e.tier ? tierChip(e.tier) : '<span class="chip">Mega · sem dados</span>'}
      ${target ? `<span class="chip dps" title="DPS alvo ${esc(role)} · lvl 150, sem bônus ATK (comunidade)">alvo ${target}k DPS</span>` : ""}
      ${label === nextLabel ? '<span class="chip gold">próximo upgrade</span>' : ""}
      ${inTeam ? '<span class="check">no seu time ✓</span>' : ""}</span>
      <span class="muted rot-meta">${role ? esc(role) + " · " : ""}${movesLabel(e)}${e.fightingAssumed ? " · bate pelo tipo" : ""}</span>
    </button>
    <button type="button" class="rot-owned${has ? " on" : ""}" data-owned="${esc(label)}"
      aria-pressed="${has}" aria-label="${has ? "Desmarcar" : "Marcar"} tenho esse: ${esc(label)}">${has ? "✓ Tenho esse" : "Tenho esse"}</button>
  </div>`;
}
const layerGrid = (list, ctx) => list.length
  ? `<div class="rot-grid">${list.map((e) => rotationCard(e, ctx)).join("")}</div>`
  : '<div class="empty">Nada nessa camada na base — sem dados, sem inventar.</div>';
function dpsTableHtml() {
  const tiers = ["T3", "T2", "T1", "Super Rare", "Ultra Rare", "Legendary", "Mythic"];
  const short = { "Super Rare": "SR", "Ultra Rare": "UR", Legendary: "Lend.", Mythic: "Mítico" };
  return `<details class="rot-guide"><summary>DPS alvo por papel × tier (referência)</summary>
    <p class="muted">Lvl 150, sem bônus de ATK — referência da comunidade
    (pkatools.com.br/rotacoes, conferido 02/01/2027). Orientação, não regra do jogo.
    O selo "alvo Nk DPS" só aparece onde o papel é conhecido; sem papel publicado, sem selo.</p>
    <div class="table-wrap"><table><thead><tr><th>Papel</th>${tiers.map((t) =>
      `<th>${short[t] || t}</th>`).join("")}</tr></thead>
    <tbody>${Object.entries(DPS_TARGETS).map(([role, byTier]) =>
      `<tr><th>${esc(role)}</th>${tiers.map((t) =>
        `<td>${byTier[t] ? byTier[t] + "k" : "—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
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
    const rot = ROTATIONS.find((r) => r.element === rotationElement);
    const ideal = rotationTeam(CATALOG, rotationElement, TIER_ORDER);
    const teamLabels = new Set(teamEntries().map((t) => entryName(t.entry)));
    const owned = ownedLabels();
    const layers = rotationLayers(CATALOG, rotationElement, TIER_ORDER, SR_PLUS);
    const prog = rotationProgress(layers.initial, owned, teamLabels);
    const next = nextUpgrade(layers, owned, teamLabels);
    const ctx = { teamLabels, owned, nextLabel: next ? entryName(next) : "" };
    const notes = ROTATION_NOTES[rotationElement];
    // Onde usar: referência com kill/h onde existe; senão alvos 2× da base.
    const ref = HUNT_REF[rotationElement];
    const where = ref
      ? ref.map((h) => ({ e: findByName(h.name), mult: 2, killsH: h.killsH, region: h.region }))
          .filter((h) => h.e)
      : rotationHunts(CATALOG, rotationElement, SR_PLUS, TIER_ORDER, 3);
    const whereLine = (h) => `<button type="button" class="hunt-line" data-poke="${esc(entryName(h.e))}" aria-label="Abrir ficha de ${esc(entryName(h.e))}">${spriteImg(h.e)}
      <span class="hunt-main"><span class="hunt-name">${esc(entryName(h.e))}</span>
      <span class="muted"> · ${esc(h.e.types.join("/"))}${h.killsH ? ` · ${fmt(h.killsH)}+ kills/h · ${esc(h.region)}` : MAPPED_HUNTS.includes(h.e.name) ? " · mapeada · kill/h sem dados" : " · kill/h sem dados"}</span></span>
      ${tierChip(h.e.tier)}${multChip(2)}</button>`;
    const progressOf = (element) => {
      const l = rotationLayers(CATALOG, element, TIER_ORDER, SR_PLUS);
      return rotationProgress(l.initial, owned, teamLabels);
    };
    body = `<p class="muted">Rotação de elemento único é situacional: rende em hunt de fraqueza 2× e pede pokes fortes.
      Começando agora? Considere rotação <strong>1,5</strong> (inteiro + metade das skills) ou mista antes de fechar uma dessas.</p>
      <details class="rot-guide"><summary>Requisitos mínimos recomendados (referência)</summary>
        <p class="muted">Orientação da comunidade (pkatools.com.br/rotacoes, 02/01/2027), não regra do jogo:
        Training de ATK nível 30+, held de Attack T4 e pelo menos 2 Pokémon com 2 estrelas.
        SR adequado pode substituir um T1, e o ★Smeargle do elemento entra em praticamente qualquer rotação.</p></details>
      ${dpsTableHtml()}
      <div class="el-grid">${ROTATIONS.map((r) => { const p = progressOf(r.element); return `
        <button class="el-btn ${rotationElement === r.element ? "active" : ""}" style="--el:${elColor(r.element)}" data-rotation="${esc(r.element)}">${esc(r.element)} #${r.rank}${r.score ? " · " + r.score : ""}${p.have ? ` <small>${p.have}/${p.total}</small>` : ""}</button>`; }).join("")}</div>
      <h3>Rotação ${elChip(rotationElement)}${rot ? ` <span class="chip">#${rot.rank} de ${ROTATIONS.length}${rot.score ? " · " + rot.score + " pts" : ""}</span>` : ""}
        <span class="chip${prog.missing ? "" : " ok"}">${prog.have}/${prog.total}${prog.missing ? ` · faltam ${prog.missing} pra fechar o núcleo` : " · núcleo fechado ✓"}</span></h3>
      <div class="bar rot-progress" role="img" aria-label="Progresso do núcleo: ${prog.have} de ${prog.total}"><i style="width:${prog.total ? prog.have / prog.total * 100 : 0}%"></i></div>
      <p>Bate 2× em: <strong>${typesHitBy(rotationElement).join(", ") || "—"}</strong>${passiveNote(rotationElement) ? " · " + passiveNote(rotationElement) : ""}</p>
      ${notes ? `<p class="rot-notes"><span><strong>Vantagem:</strong> ${esc(notes.pros)}</span>
        <span><strong>Desvantagem:</strong> ${esc(notes.cons)}</span></p>` : ""}
      ${next ? `<p class="rot-next">Próximo upgrade: <strong>${esc(entryName(next))}</strong>
        <span class="muted">${next.label?.startsWith("★Smeargle") ? "★Smeargle elemental T1, cooldown de SR (referência da comunidade)" : "SR+ mais acessível que você ainda não tem"} — marcado no card abaixo.</span></p>`
        : '<p class="check">Você já tem todas as melhorias dessa rotação ✓</p>'}
      <h3>Time ideal (6)</h3>
      <div class="row">${ideal.map((e) => `<button type="button" class="chip team-chip" data-poke="${esc(entryName(e))}">${spriteImg(e)}<span><strong>${esc(entryName(e))}</strong><br>${e.tier ? tierChip(e.tier) : '<span class="chip">Mega · sem dados</span>'} <span class="muted">${movesLabel(e)}</span>${teamLabels.has(entryName(e)) ? ' <span class="check">no seu time ✓</span>' : owned.has(entryName(e)) ? ' <span class="check">você tem ✓</span>' : ""}</span></button>`).join("")}</div>
      ${ideal.length < 6 ? `<p class="muted">⚠ A base só tem ${ideal.length} que batem ${esc(rotationElement)} como elemento principal — o resto dessa rotação está <strong>sem dados</strong> aqui.</p>` : ""}
      <h3>Time inicial · núcleo (${layers.initial.length})</h3>
      <p class="muted">Pool pra montar o time — mais de 6 de propósito, pra trocar conforme a hunt.
      Marque <strong>Tenho esse</strong> e o progresso salva ${user ? "na sua conta" : "neste aparelho"}.</p>
      ${layerGrid(layers.initial, ctx)}
      <details class="rot-layer"><summary>Opções possíveis · trocas do mesmo nível (${layers.options.length})</summary>
        ${layerGrid(layers.options, ctx)}</details>
      <details class="rot-layer" ${next ? "open" : ""}><summary>Melhorias · SR+ e ★Smeargle (${layers.improvements.length})</summary>
        ${layerGrid(layers.improvements, ctx)}
        <p class="muted">Mega sem tier confirmado entra marcada "sem dados" — tier não é inventado.</p></details>
      <h3>Onde usar</h3>
      ${where.map(whereLine).join("") || '<p class="muted">Sem alvo SR+ apanhando 2× na base — sem dados.</p>'}
      <p class="muted">${ref
        ? "Kill/h e região: comunidade (pkatools.com.br/rotacoes, conferido 02/01/2027). Drops: sem dados aqui."
        : "Alvos SR+ que apanham 2×, da nossa base. Kill/h, região e drops: sem dados aqui — confira no Hunt Finder da comunidade."}
      Mais alvos em <button class="btn small ghost" data-tool="hunts">Hunts por elemento</button></p>
      <p class="muted">Camadas montadas da tier list atual: quem bate ${esc(rotationElement)} pelo moveset, tier confirmado.
      Melhorias do seu time nascem daqui — veja em Meu time.
      Ranking das rotações (cobertura SR+, qualidade, custo, membros): ${ROTATIONS.map((r) => `${r.rank}º ${esc(r.element)}${r.score ? " (" + r.score + ")" : ""}`).join(" · ")}.
      Nota só onde a referência publicou — resto é só a ordem.</p>`;
  } else {
    const mapped = MAPPED_HUNTS.map((name) => findByName(name)).filter(Boolean)
      .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
    body = `<p class="muted">Só hunts mapeadas (${mapped.length} na base). Kill/h exato: <strong>sem dados aqui</strong> —
      não inventamos; confira na fonte ao vivo.</p>
      ${mapped.map((e) => `<button type="button" class="hunt-line" data-poke="${esc(entryName(e))}" aria-label="Abrir ficha de ${esc(entryName(e))}">${spriteImg(e)}
        <span class="hunt-main"><span class="hunt-name">${esc(entryName(e))}</span>
        <span class="muted"> · ${esc(e.types.join("/"))} · kill/h sem dados</span></span>${tierChip(e.tier)}</button>`).join("")}
      <p><a href="https://pkatools.com.br/hunts" target="_blank" rel="noopener noreferrer">Hunt Finder da comunidade ↗</a> ·
         <a href="https://alliancestats.com/" target="_blank" rel="noopener noreferrer">AllianceStats ↗</a></p>`;
  }
  return `<h2>Rotações · Hunt Finder</h2>
    <div class="row">${modes.map(([id, l]) =>
      `<button class="btn small ${finderMode === id ? "primary" : ""}" data-finder-mode="${id}">${l}</button>`).join("")}</div>${body}`;
}
function toolHazard() {
  const hz = state.hazard;
  const pr = profileRune();
  // Runa do bruto: a escolhida aqui, senão a do perfil (vazia = R0 assumida).
  const runeAssumed = hz.rune === "" || hz.rune == null ? pr.assumed : false;
  const rune = hz.rune === "" || hz.rune == null ? pr.rune : clamp(hz.rune, 0, 5);
  const base = hazard(hz.damages.map((d) => num(d)), hz.format, 0);
  const lvl = hazardLevelFor(base.weakest, rune);
  const hasTarget = hz.target !== "" && hz.target != null;
  const tableRequired = hasTarget ? hazardRequired(hz.target, rune) : 0;
  const manual = num(hz.required);
  const target = manual || tableRequired; // manual continua como alternativa
  const res = hazard(hz.damages.map((d) => num(d)), hz.format, target);
  const pct = target ? Math.min(100, res.weakest / target * 100) : 0;
  const targetLabel = manual ? "alvo manual" : hasTarget ? `H${clamp(hz.target, 0, 17)} (tabela, R${rune})` : "";
  return `<h2>Dano &amp; Hazard (bruto)</h2>
    <p class="muted">Manual e separado do Meu time — nada aqui importa nem altera seu time.
    Sempre 6 danos; 3x3 = 3+3, 2x2x2 = 2+2+2; o lure mais fraco manda.
    Dano do dummy já é final com held, sem runa. Unidade: 1k = 1.000, 1kk = 1.000.000 (213, 213k e 213.000 são o mesmo dano).
    O exigido vem da tabela de dano por Hazard; o campo manual, se preenchido, manda no lugar dela.</p>
    ${runeWarn(runeAssumed)}
    <div class="row"><label>Formato <select data-bind="hazard.format">
      ${["3x3", "2x2x2"].map((f) => `<option ${hz.format === f ? "selected" : ""}>${f}</option>`).join("")}</select></label>
      <label>Runa <select data-bind="hazard.rune">
        <option value="" ${hz.rune === "" || hz.rune == null ? "selected" : ""}>do perfil (R${pr.rune})</option>
        ${[0,1,2,3,4,5].map((n) => `<option value="${n}" ${hz.rune !== "" && hz.rune != null && clamp(hz.rune,0,5)===n ? "selected" : ""}>R${n}</option>`).join("")}</select></label>
      <label>Hazard alvo (tabela) <select data-bind="hazard.target">
        <option value="" ${!hasTarget ? "selected" : ""}>— automático</option>
        ${HAZARD_TABLE.map((row, h) => `<option value="${h}" ${hasTarget && clamp(hz.target,0,17)===h ? "selected" : ""}>H${h} · ${fmtK(hazardRequired(h, rune))}/lure · precisão ${row.precision} pts</option>`).join("")}</select></label>
      <label>Dano exigido manual por lure (k/kk, opcional) <input data-bind="hazard.required" inputmode="decimal" value="${hz.required ? fmtK(num(hz.required)) : ""}" placeholder="vazio usa a tabela"></label></div>
    <div class="row">${hz.damages.map((d, i) => `<label>Dano ${i + 1} (k/kk) <input data-hazard-damage="${i}" inputmode="decimal" value="${d ? fmtK(num(d)) : ""}" placeholder="ex.: 213k"></label>`).join("")}</div>
    <p>Lures: <strong>${res.lures.map(fmtK).join(" · ")}</strong> · mais fraco <strong>${fmtK(res.weakest)}</strong></p>
    <p>Com esse dano (runa R${rune}): ${hazardSummary(lvl)}.</p>
    ${lvl.level < 0 && res.weakest > 0 ? '<p class="muted">Lure de 2 soma menos que lure de 3 — abaixo do H0 é a realidade do formato, não erro de conta.</p>' : ""}
    ${res.closes === null
      ? '<p class="muted">Escolha um Hazard alvo na tabela (ou preencha o exigido manual) para ver fecha/falta.</p>'
      : `<div class="bar"><i style="width:${pct}%"></i></div>
         <p>${res.closes ? `<span class="check">Fecha o ${targetLabel} ✓</span>`
           : `Faltam <strong>${fmtK(res.missing)}</strong> no lure mais fraco pro ${targetLabel} (${fmtK(target)}/lure · ${pct.toFixed(1).replace(".", ",")}% do exigido).`}</p>
         <p class="muted">Falta por lure: ${res.perLureMissing.map((m) => fmtK(m)).join(" · ")}</p>`}
    ${hazardTableHtml(rune, lvl.level)}
    <h3>Cenários salvos</h3>
    <div class="row"><label>Nome <input id="scenarioName" maxlength="60" placeholder="H7 runa 2"></label>
      <button class="btn" id="saveScenario">Salvar cenário atual</button></div>
    ${state.hazardScenarios.length ? state.hazardScenarios.map((sc, i) => {
        const scRune = sc.rune === "" || sc.rune == null ? pr.rune : clamp(sc.rune, 0, 5);
        const scBase = hazard(sc.damages.map((d) => num(d)), sc.format, 0);
        const scLvl = hazardLevelFor(scBase.weakest, scRune);
        const scTarget = num(sc.required)
          || (sc.target !== "" && sc.target != null ? hazardRequired(sc.target, scRune) : 0);
        const r = hazard(sc.damages.map((d) => num(d)), sc.format, scTarget);
        return `<div class="record-row"><span class="grow"><strong>${esc(sc.name)}</strong>
          <span class="muted">${esc(sc.format)} · R${scRune} · lures ${r.lures.map(fmtK).join(" · ")} · fraco ${fmtK(r.weakest)}
          · ${scLvl.level >= 0 ? "fecha H" + scLvl.level + " ✓" : "não fecha H0"}${scLvl.next ? " · faltam " + fmtK(scLvl.next.missing) + " pro H" + scLvl.next.level : ""}
          ${r.closes === null ? "" : r.closes ? " · alvo fecha ✓" : " · alvo: faltam " + fmtK(r.missing)}</span></span>
          <button class="btn small" data-load-scenario="${i}">carregar</button>
          <button class="btn small ghost" data-del-scenario="${i}">apagar</button></div>`; }).join("")
      : '<div class="empty">Nenhum cenário ainda.</div>'}`;
}
function toolBalls() {
  const ballStats = stats(state.ballLogs.map((b) => b.balls));
  const plan = ballPlan(BALL_REF[state.ballCarry.tier], num(state.ballCarry.carry), state.prices.ball);
  const counterEntry = findByName(state.ballCounter.name);
  return `<h2>Balls &amp; médias</h2>
    <h3>Contador</h3>
    <div class="row"><label>Pokémon <input data-bind="ballCounter.name" value="${esc(state.ballCounter.name)}" maxlength="60" placeholder="★Delcatty"></label>
      <span class="counter-num">${fmt(state.ballCounter.count)}</span>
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
        return `<div class="record-row">${e ? spriteImg(e) : ""}<span class="grow">${esc(b.pokemon || "—")} · <strong>${fmt(b.balls)}</strong> balls
          ${ref ? `<span class="muted">(${Math.round(b.balls / ref * 100)}% do max broke ${esc(e.tier)})</span>` : ""}</span>
          <button class="btn small ghost" data-del-ball="${i}">apagar</button></div>`; }).join("")}`
      : '<div class="empty">Sem registros seus ainda.</div>'}`;
}

// Calculadora de boost própria: atual → alvo e pronto. Modelo por faixa em
// logic.js (wiki até +50, comunidade +50→+70, acima sem dados).
function boostResultHtml() {
  const bc = state.boostCalc, count = clamp(bc.count, 1, 6);
  const plan = boostPlan(num(bc.from), num(bc.to), bc.prices);
  if (plan.to <= plan.from)
    return `<div class="empty">Escolha um alvo maior que o boost atual${plan.over70 ? " — acima de +70 é <strong>sem dados</strong>" : ""}.</div>`;
  const reserve = num(bc.reserve);
  const direct = plan.direct && reserve > 0
    ? directBoostStats(Math.max(plan.from, 50), plan.to, reserve) : null;
  const segRow = (x) => `<tr><td>+${x.from} → +${x.to} ${esc(x.label)}</td>
    <td>${x.chance ? x.chance + "%" : "—"}</td>
    <td>${x.stonesMean === null ? "sem dados" : fmt(x.stonesMean)}</td>
    <td>${x.stonesMax === null && x.stone ? "∞" : x.stonesMax === null ? "—" : fmt(x.stonesMax)}</td>
    <td>${kk(x.costMean)}</td><td><span class="chip">${esc(x.source)}</span></td></tr>`;
  return `<div class="boost-hero">
      <div><span class="big">${kk(plan.costMean * count)}</span>
        <span class="of">custo médio${count > 1 ? ` · ${count} Pokémon` : ""} · +${plan.from} → +${plan.to}</span></div>
      <div class="stat-row">
        <div class="stat"><b>${fmt(plan.stonesMean * count)}</b><span>stones esperadas${plan.stonesUnknown ? " (sem contar +0→+16)" : ""}</span></div>
        ${plan.stonesCraftedMean ? `<div class="stat"><b>${fmt(plan.stonesCraftedMean * count)}</b><span>fabricadas</span></div>` : ""}
        ${plan.stonesDirectMean ? `<div class="stat"><b>${fmt(plan.stonesDirectMean * count)}</b><span>diretas (+50→+70)</span></div>` : ""}
      </div>
      <div class="luck-row">
        <div class="luck good"><span>Sorte boa</span><b>${kk(plan.costGood * count)}</b><small>${fmt(plan.stonesGood * count)} stones</small></div>
        <div class="luck mid"><span>Média</span><b>${kk(plan.costMean * count)}</b><small>${fmt(plan.stonesMean * count)} stones</small></div>
        <div class="luck bad"><span>Sorte ruim</span><b>${kk(plan.costBad * count)}</b><small>${fmt(plan.stonesBad * count)} stones</small></div>
      </div>
      <p class="muted">Sorte boa/ruim: mínimo–teto das fabricadas e percentis 10/90 da stone direta.
      ${plan.direct ? "Stone direta <strong>não tem teto</strong> — o máximo teórico é ilimitado." : `Teto das fabricadas: <strong>${kk(plan.costMax * count)}</strong>.`}
      ${plan.over70 ? " Acima de +70: <strong>sem dados</strong> — cálculo para em +70." : ""}</p>
      ${direct ? `<p>Com <strong>${fmt(reserve)}</strong> stones diretas guardadas: <strong>${(direct.chance * 100).toFixed(1).replace(".", ",")}%</strong>
        de bater +${plan.to} (a partir de +${Math.max(plan.from, 50)}). Reserva não é garantia.</p>` : ""}
      <details><summary>Detalhe por faixa</summary>
        <div class="table-wrap"><table>
          <tr><th>Faixa</th><th>Chance</th><th>Stones média</th><th>Máx.</th><th>Custo médio</th><th>Fonte</th></tr>
          ${plan.segments.map(segRow).join("")}
        </table></div>
        <p class="muted">Até +50: método da wiki oficial; chances, médias e preços de referência da
        comunidade (PKA Tools, 29/12/2026) — estimativa, edite os preços abaixo.
        +50→+70: modelo da comunidade, stone direta 1% sobe / 1% regride / 98% mantém,
        checkpoints +50/+60. Acima de +70: sem dados.</p>
      </details>
    </div>`;
}
function toolBoost() {
  const bc = state.boostCalc, team = teamEntries();
  const craftCost = num(state.craft.fragment) + num(state.craft.items) + num(state.craft.stone);
  const slider = (field, label) => `<label class="boost-field">${label}
    <span class="boost-inputs"><input type="range" id="boost-${field}" min="0" max="100" step="1" value="${num(bc[field])}"
      aria-label="${label} (slider)">
    <input data-bind="boostCalc.${field}" type="number" min="0" max="100" value="${esc(bc[field])}" aria-label="${label}"></span></label>`;
  return `<h2>Calculadora de boost</h2>
    <p class="muted">Boost atual → alvo e pronto: custo médio, stones e faixa de sorte.
    Acima de +70: <strong>sem dados</strong>.</p>
    ${team.length ? `<div class="row">${team.map((t) =>
      `<button class="btn small ${String(bc.slot) === String(t.i) ? "primary" : ""}" data-boost-slot="${t.i}">
        ${spriteImg(t.entry)} ${esc(entryName(t.entry))} · +${num(t.slot.boost)}</button>`).join("")}</div>
      <p class="muted">Toque num membro pra puxar o boost atual dele.</p>` : ""}
    <div class="boost-controls">
      ${slider("from", "Boost atual")}${slider("to", "Boost alvo")}
    </div>
    <div class="row">
      ${[["+10", "rel"], ["+50", 50], ["+60", 60], ["+70", 70]].map(([l, v]) =>
        `<button class="btn small" data-boost-shortcut="${v}">${l}</button>`).join("")}
      <label>Pokémon <select data-bind="boostCalc.count">${[1,2,3,4,5,6].map((n) =>
        `<option value="${n}" ${clamp(bc.count,1,6) === n ? "selected" : ""}>${n}${n === 6 ? " (time)" : ""}</option>`).join("")}</select></label>
      <label>Stones diretas guardadas <input data-bind="boostCalc.reserve" type="number" min="0" max="1000000"
        value="${esc(bc.reserve)}" placeholder="ex.: 11000"></label>
    </div>
    <div id="boostResult">${boostResultHtml()}</div>
    ${bc.slot !== "" && state.team[+bc.slot]?.name ? `<div class="row">
      <button class="btn primary" id="boostApplyMeta">Aplicar meta +${num(bc.to)} em ${esc(state.team[+bc.slot].name)}</button>
      <span class="muted" id="boostApplyMsg"></span></div>` : ""}
    <details><summary>Preços (estimativa — edite pro seu servidor)</summary>
      <div class="row">
        <label>+0→+16 total (k/kk) <input data-bind="boostCalc.prices.earlyKk" inputmode="decimal"
          value="${kkVal(bc.prices.earlyKk)}" placeholder="${fmtKk(BOOST_EARLY.flatKk)} (referência)"></label>
        <label>Stone direta (k/kk) <input data-bind="boostCalc.prices.directKk" inputmode="decimal"
          value="${kkVal(bc.prices.directKk)}" placeholder="${fmtKk(BOOST_DIRECT_DEFAULT_PRICE)} (referência)"></label>
        ${BOOST_BANDS.map((b) => `<label>${b.stone} +${b.from}→+${b.to} (k/kk)
          <input data-bind="boostCalc.prices.bandKk.${b.stone}" inputmode="decimal"
          value="${kkVal(bc.prices.bandKk[b.stone])}" placeholder="${fmtKk(b.defaultPrice)} (referência)"></label>`).join("")}
      </div>
      <p class="muted">Vazio = referência da comunidade (PKA Tools, 29/12/2026), não é preço confirmado. Unidade k/kk: 1k = 1.000, 1kk = 1.000.000.
      ${craftCost > 0 ? `Seu craft sai <strong>${kk(craftCost)}</strong>/boost —
        <button class="btn small ghost" id="boostUseCraft">usar como preço da stone direta</button>` :
        `Monte sua receita em <button class="btn small ghost" data-tool="craft">Craft de boost</button> pra comparar.`}</p>
    </details>`;
}


// Calculadora de estrelas própria (base Star Lab do PKA Tools): tier +
// atual → alvo e pronto. Diamonds MAIS kk, cópias da pirâmide e dano.
function starResultHtml() {
  const sc = state.starCalc, count = clamp(sc.count, 1, 6);
  const plan = starPlan(sc.tier, num(sc.from), num(sc.to),
    { pay: sc.pay, diamondPriceKk: state.prices.diamond, copyKk: sc.copyKk });
  if (!plan.supported)
    return `<div class="empty">Tier <strong>${esc(sc.tier)}</strong>: custo de estrela <strong>sem dados</strong>
      (a base só cobre T3, T2, T1, Super Rare, Ultra Rare e Legendary).</div>`;
  if (plan.to <= plan.from)
    return `<div class="empty">Escolha um alvo maior que a estrela atual (teto 5).</div>`;
  const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  // Comparação rápida do próximo passo, só com membro selecionado.
  let compare = "";
  const t = teamEntries().find((x) => String(x.i) === String(sc.slot));
  if (t) {
    const heldPrices = {}; for (let i = 1; i <= 6; i++) heldPrices[i] = state.prices["heldT" + i];
    const curHeld = heldTierOf(t.slot.held);
    const held = curHeld < 6 ? heldCost(curHeld, curHeld + 1, heldPrices).cost : null;
    const boostTo = Math.min(70, num(t.slot.boost) + 10);
    const boost = num(t.slot.boost) < 70
      ? boostPlan(num(t.slot.boost), boostTo, state.boostCalc.prices).costMean : null;
    const nextStar = plan.from < 5 ? starPlan(sc.tier, plan.from, plan.from + 1,
      { pay: sc.pay, diamondPriceKk: state.prices.diamond, copyKk: sc.copyKk }).kkTotal : null;
    compare = `<div class="luck-row">
      <div class="luck mid"><span>Próxima estrela</span><b>${kk(nextStar)}</b><small>total em kk</small></div>
      <div class="luck"><span>Held +1 tier</span><b>${kk(held)}</b><small>sequencial</small></div>
      <div class="luck"><span>Boost +10</span><b>${kk(boost)}</b><small>custo médio</small></div>
    </div><p class="muted">Comparação do próximo passo de ${esc(entryName(t.entry))} — custo, não ganho.
    Ganho de held/boost: sem dados aqui; confirme no dummy.</p>`;
  }
  return `<div class="boost-hero">
      <div><span class="big">${plan.kkTotal === null ? "sem dados" : kk(plan.kkTotal * count)}</span>
        <span class="of">total em kk${count > 1 ? ` · ${count} Pokémon` : ""} · ${stars(plan.from)} → ${stars(plan.to)} · ${esc(sc.tier)}</span></div>
      <div class="stat-row">
        <div class="stat"><b>${fmt(plan.diamonds * count)}</b><span>Diamonds${sc.pay === "gold" ? " (Gold: metade)" : ""}</span></div>
        <div class="stat"><b>${kk(plan.kk * count)}</b><span>cash${sc.pay === "gold" ? " (Gold: dobro)" : ""}</span></div>
        <div class="stat"><b>${fmt(plan.copies * count)}</b><span>pokés iguais (cópias)</span></div>
        <div class="stat"><b>+${plan.dmgPct}%</b><span>dano estimado</span></div>
      </div>
      <p class="muted">Estrelar custa Diamonds <strong>mais</strong> kk, os dois juntos.
      ${plan.kkTotal === null
        ? `Total em kk precisa do <strong>valor do Diamond</strong> — preencha em Preços do servidor.`
        : `Diamonds convertidos a ${kk(num(state.prices.diamond))} cada (estimativa do seu servidor).`}
      ${plan.copiesKk ? `Cópias incluídas a ${kk(num(sc.copyKk))} cada.` :
        "Preço das cópias não incluído — preencha abaixo se quiser somar."}
      Cada ascensão consome 1 Pokémon idêntico e o sucesso é 100% na regra documentada.</p>
      ${compare}
      <details><summary>Detalhe por estrela (pirâmide)</summary>
        <div class="table-wrap"><table>
          <tr><th>Etapa</th><th>Ascensões</th><th>Diamonds</th><th>Cash</th><th>Dano</th></tr>
          ${plan.steps.map((x) => `<tr><td>★${x.from} → ★${x.to}</td><td>${fmt(x.ascensions * count)}</td>
            <td>${fmt(x.diamonds * count)}</td><td>${kk(x.kk * count)}</td><td>+${x.dmgPct}%</td></tr>`).join("")}
        </table></div>
        <p class="muted">Base: Star Lab do PKA Tools (pkatools.com.br/star-lab, conferido 29/12/2026),
        números da wiki citada lá — estimativa da comunidade, a interface do jogo pode divergir.
        Só T3, T2, T1, Super Rare, Ultra Rare e Legendary; Mythic e T4 pra baixo: sem dados.
        Pagamento misto Diamond/Gold: sem dados (a tabela não fecha numa regra única).</p>
      </details>
    </div>`;
}
function toolEstrelas() {
  const sc = state.starCalc, team = teamEntries();
  const stepper = (field, label) => `<div class="star-field"><span>${label}</span>
    <div class="star-stepper" role="group" aria-label="${label}">${[0,1,2,3,4,5].map((n) =>
      `<button type="button" class="star-btn ${num(sc[field]) >= n && n > 0 ? "on" : ""} ${num(sc[field]) === n ? "sel" : ""}"
        data-star-set="${field}:${n}" aria-label="${label}: ${n} estrela(s)">${n === 0 ? "0" : "★"}</button>`).join("")}
    </div></div>`;
  return `<h2>Calculadora de estrelas</h2>
    <p class="muted">Tier + estrela atual → alvo e pronto: Diamonds, cash, cópias e dano.
    Base do Star Lab (comunidade) — estimativa.</p>
    ${team.length ? `<div class="row">${team.map((t) =>
      `<button class="btn small ${String(sc.slot) === String(t.i) ? "primary" : ""}" data-star-slot="${t.i}">
        ${spriteImg(t.entry)} ${esc(entryName(t.entry))} · ${esc(t.entry.tier || "sem tier")} · ★${num(t.slot.star)}</button>`).join("")}</div>
      <p class="muted">Toque num membro pra puxar tier e estrela atual dele.</p>` : ""}
    <div class="row">
      <label>Tier <select data-bind="starCalc.tier">${Object.keys(STAR_TIERS).map((tier) =>
        `<option value="${tier}" ${sc.tier === tier ? "selected" : ""}>${tier} (+${STAR_TIERS[tier].dmgPct}%/estrela)</option>`).join("")}</select></label>
      <label>Pagar com <select data-bind="starCalc.pay">
        <option value="diamond" ${sc.pay !== "gold" ? "selected" : ""}>Diamond</option>
        <option value="gold" ${sc.pay === "gold" ? "selected" : ""}>Gold (½ Diamonds, 2× kk)</option></select></label>
      <label>Pokémon <select data-bind="starCalc.count">${[1,2,3,4,5,6].map((n) =>
        `<option value="${n}" ${clamp(sc.count,1,6) === n ? "selected" : ""}>${n}${n === 6 ? " (time)" : ""}</option>`).join("")}</select></label>
    </div>
    <div class="boost-controls">${stepper("from", "Estrela atual")}${stepper("to", "Estrela alvo")}</div>
    <div id="starResult">${starResultHtml()}</div>
    ${sc.slot !== "" && state.team[+sc.slot]?.name ? `<div class="row">
      <button class="btn primary" id="starApplyMeta">Aplicar meta ★${num(sc.to)} em ${esc(state.team[+sc.slot].name)}</button>
      <span class="muted" id="starApplyMsg"></span></div>` : ""}
    <details><summary>Preços (estimativa — edite pro seu servidor)</summary>
      <div class="row">
        <label>Diamond (k/kk) <input data-bind="prices.diamond" inputmode="decimal"
          value="${kkVal(state.prices.diamond)}" placeholder="ex.: 470k ou 0,47kk"></label>
        <label>Cópia igual (k/kk) <input data-bind="starCalc.copyKk" inputmode="decimal"
          value="${kkVal(sc.copyKk)}" placeholder="ex.: 5kk · vazio = fora do total"></label>
      </div>
      <p class="muted">Valor do Diamond é o mesmo de <button class="btn small ghost" data-tool="precos">Preços do servidor</button>.
      Custo base por tier vem do Star Lab e não é editável aqui.</p>
    </details>`;
}

function toolCraft() {
  const craftCost = num(state.craft.fragment) + num(state.craft.items) + num(state.craft.stone);
  return `<h2>Craft de boost</h2>
    <p class="muted">Receita do dia: Fragment + 3 itens + Stone. Preços são seus, do seu servidor.</p>
    <div class="row">
      <label>Fragment (k/kk) <input data-bind="craft.fragment" inputmode="decimal" value="${kkVal(state.craft.fragment)}" placeholder="ex.: 1,4kk"></label>
      <label>3 itens (k/kk) <input data-bind="craft.items" inputmode="decimal" value="${kkVal(state.craft.items)}" placeholder="ex.: 900k"></label>
      <label>Stone (k/kk) <input data-bind="craft.stone" inputmode="decimal" value="${kkVal(state.craft.stone)}" placeholder="ex.: 10k"></label>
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
    ${state.quests.length ? state.quests.map((q, i) => `<div class="quest-row${q.done ? " done" : ""}">
      <label><input type="checkbox" data-quest="${i}" ${q.done ? "checked" : ""}>
      <strong>${esc(q.name)}</strong></label> ${q.done ? '<span class="check">✓</span>' : ""}
      <span class="muted">${esc(q.note || "")}</span>
      <button class="btn small ghost" data-del-quest="${i}">apagar</button></div>`).join("")
      : '<div class="empty">Nenhuma quest na lista ainda.</div>'}`;
}
function toolPrecos() {
  const held = [1,2,3,4,5,6].map((t) =>
    `<label>Held Attack T${t} (k/kk) <input data-bind="prices.heldT${t}" inputmode="decimal" value="${kkVal(state.prices["heldT" + t])}" placeholder="ex.: 30kk"></label>`).join("");
  return `<h2>Preços do seu servidor</h2>
    <p class="muted">Editável por servidor; nada aqui é preço confirmado — tudo que usa esses valores sai marcado como estimativa. Unidade: 1k = 1.000, 1kk = 1.000.000 — pode digitar 30, 30kk ou 30000k, é o mesmo preço.</p>
    <div class="row">${held}</div>
    <div class="row">
      <label>Diamond (k/kk) <input data-bind="prices.diamond" inputmode="decimal" value="${kkVal(state.prices.diamond)}" placeholder="ex.: 470k ou 0,47kk"></label>
      <label>Ball (k/kk) <input data-bind="prices.ball" inputmode="decimal" value="${kkVal(state.prices.ball)}" placeholder="ex.: 10k"></label>
      <label>Estrela: Diamonds/estrela <input data-bind="prices.starDiamonds" type="number" min="0" step="1" value="${esc(state.prices.starDiamonds)}"></label>
      <label>Estrela: cash/estrela (k/kk) <input data-bind="prices.starKk" inputmode="decimal" value="${kkVal(state.prices.starKk)}" placeholder="ex.: 5kk"></label>
      <label>Boost: valor/ponto (k/kk) <input data-bind="prices.boostKk" inputmode="decimal" value="${kkVal(state.prices.boostKk)}" placeholder="ex.: 100k"></label>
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
    <div class="link-list">${links.map(([l, u, d]) =>
      `<a class="link-item" href="${u}" target="_blank" rel="noopener noreferrer"><b>${l}</b>
       <span class="muted">${d}</span><span class="arrow" aria-hidden="true">↗</span></a>`).join("")}</div>`;
}
function toolBackup() {
  return `<h2>Backup</h2>
    <div class="row"><button class="btn" id="exportBtn">Exportar progresso (JSON)</button>
    <label class="btn">Importar <input id="importFile" type="file" accept="application/json" hidden></label></div>
    <p class="muted">Exporta tudo: perfil, Pokélogs, time, "tenho esse" das rotações, sessões, balls, cenários, quests e preços.
    Importar substitui seus dados atuais (com confirmação, teto de 1 MB).</p>`;
}
function viewFerramentas() {
  const panels = { hunts: toolHunts, rotacoes: toolRotacoes, hazard: toolHazard,
    balls: toolBalls, boost: toolBoost, estrelas: toolEstrelas, craft: toolCraft, quests: toolQuests, precos: toolPrecos,
    links: toolLinks, backup: toolBackup };
  if (!panels[state.tool]) state.tool = "hunts";
  return `<div class="row toolnav">${TOOLS.map(([id, l]) =>
      `<button class="btn small ${state.tool === id ? "primary" : ""}" data-tool="${id}">${icon(id)}${l}</button>`).join("")}</div>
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
      const path = input.dataset.bind;
      // Dano exigido em k/kk (652, 652k, 652.000); preço em k/kk com
      // unidade interna kk (30, 30kk e 30000k são o mesmo preço).
      const isKkPrice = path === "shardPrice" || path === "starCalc.copyKk"
        || path.startsWith("boostCalc.prices.")
        || (path.startsWith("craft.") && path !== "craft.qty")
        || (path.startsWith("prices.") && path !== "prices.starDiamonds");
      const v = path.endsWith(".required") ? parseDamage(input.value)
        : isKkPrice ? (parseKk(input.value) ?? "")
        : input.type === "number" ? clamp(input.value, 0, 1e9, 0) : input.value.slice(0, 200);
      setPath(path, path.endsWith("rune") ? (v === "" ? "" : clamp(v, 0, 5))
        : path === "hazard.target" ? (v === "" ? "" : clamp(v, 0, 17)) : v);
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
      slot[input.dataset.field] = input.dataset.field === "damage" ? parseDamage(input.value)
        : input.type === "number" ? clamp(input.value, 0, 1e9, 0) : input.value.slice(0, 60);
      persist(); render();
    }));
  // Meu time: Trocar/Editar/Meta abrem painel só quando acionados
  document.querySelectorAll("[data-slot-panel]").forEach((b) =>
    b.addEventListener("click", () => {
      const [i, panel] = b.dataset.slotPanel.split(":");
      slotPanels[+i] = slotPanels[+i] === panel ? "" : panel;
      render();
      if (slotPanels[+i] === "trocar")
        document.querySelector(`[data-picker="${i}"]`)?.focus({ preventScroll: true });
    }));
  // Meu time: picker com imagem/tier (sem re-render, pra não perder o foco)
  document.querySelectorAll("[data-picker]").forEach((input) => {
    const show = () => {
      const box = $("#picker-" + input.dataset.picker);
      if (!box) return;
      box.innerHTML = pickerResultsHtml(+input.dataset.picker, input.value);
      box.hidden = false;
      box.querySelectorAll("[data-pick]").forEach((b) =>
        b.addEventListener("click", () => {
          state.team[+b.dataset.pick].name = b.dataset.pickName;
          slotPanels[+b.dataset.pick] = ""; // escolheu: painel fecha, card limpo
          persist(); render();
        }));
    };
    input.addEventListener("input", show);
    input.addEventListener("focus", show);
  });
  document.querySelectorAll("[data-slot-clear]").forEach((b) =>
    b.addEventListener("click", () => {
      state.team[+b.dataset.slotClear] = slotDefault();
      slotPanels[+b.dataset.slotClear] = "";
      persist(); render();
    }));
  document.querySelectorAll("[data-slot-move]").forEach((b) =>
    b.addEventListener("click", () => {
      const [i, dir] = b.dataset.slotMove.split(":").map(Number);
      const j = i + dir;
      if (j < 0 || j > 5) return;
      [state.team[i], state.team[j]] = [state.team[j], state.team[i]];
      persist(); render();
    }));
  document.querySelectorAll("[data-apply-swap]").forEach((b) =>
    b.addEventListener("click", () => {
      const summary = teamDamageSummary(state.team.map((s) => s.damage));
      const target = summary.weakestIndex >= 0 ? summary.weakestIndex
        : state.team.findIndex((s) => !s.name);
      if (target < 0) return;
      // Só troca o Pokémon; dano/held/estrela/boost o usuário ajusta no slot.
      state.team[target].name = b.dataset.applySwap;
      slotPanels[target] = "";
      persist(); render();
    }));
  document.querySelectorAll("[data-variant]").forEach((b) =>
    b.addEventListener("click", () => { viewTier.variant = b.dataset.variant; render(); }));
  document.querySelectorAll("[data-tier-element]").forEach((b) =>
    b.addEventListener("click", () => { viewTier.element = b.dataset.tierElement; render(); }));
  $("[data-tier-clear-q]")?.addEventListener("click", () => {
    viewTier.q = ""; const g = $("#globalSearch"); if (g) g.value = ""; render();
  });
  // Ferramentas
  document.querySelectorAll("[data-hunt-element]").forEach((b) =>
    b.addEventListener("click", () => { huntElement = b.dataset.huntElement; render(); }));
  document.querySelectorAll("[data-finder-mode]").forEach((b) =>
    b.addEventListener("click", () => { finderMode = b.dataset.finderMode; render(); }));
  document.querySelectorAll("[data-rotation]").forEach((b) =>
    b.addEventListener("click", () => { rotationElement = b.dataset.rotation; render(); }));
  document.querySelectorAll("[data-owned]").forEach((b) =>
    b.addEventListener("click", () => {
      const label = b.dataset.owned;
      if (state.owned[label]) delete state.owned[label]; else state.owned[label] = true;
      persist(); render();
    }));
  $("#finderPoke")?.addEventListener("change", (e) => {
    const entry = findEntry(e.target.value.trim()) || findByName(e.target.value.trim());
    const box = $("#finderResult");
    if (!entry) { box.innerHTML = '<p class="muted">Não achei esse Pokémon na base SR+.</p>'; return; }
    const hits = TYPES.map((t) => ({ t, mult: multiplier(t, entry.types) }))
      .filter((h) => h.mult >= 1.5).sort((a, b) => b.mult - a.mult);
    box.innerHTML = pokeCard(entry) + (hits.length
      ? hits.map((h) => { const rot = ROTATIONS.find((r) => r.element === h.t);
          return `<div class="hunt-line">${elChip(h.t)}
            <span class="muted">${rot ? `rotação #${rot.rank}` : "sem rotação mapeada"}</span>${multChip(h.mult)}</div>`; }).join("")
      : '<p class="muted">Nenhum elemento bate 1,5×+ nele.</p>');
  });
  document.querySelectorAll("[data-hazard-damage]").forEach((input) =>
    input.addEventListener("change", () => {
      state.hazard.damages[+input.dataset.hazardDamage] = parseDamage(input.value);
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
        required: sc.required, rune: sc.rune, target: sc.target ?? "", precision: sc.precision };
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

  // Calculadora de boost: slider atualiza o resultado ao vivo, sem re-render
  for (const field of ["from", "to"]) {
    const range = $("#boost-" + field);
    range?.addEventListener("input", () => {
      state.boostCalc[field] = clamp(range.value, 0, 100);
      const numInput = document.querySelector(`[data-bind="boostCalc.${field}"]`);
      if (numInput) numInput.value = state.boostCalc[field];
      const box = $("#boostResult"); if (box) box.innerHTML = boostResultHtml();
    });
    range?.addEventListener("change", () => { persist(); render(); });
  }
  document.querySelectorAll("[data-boost-shortcut]").forEach((b) =>
    b.addEventListener("click", () => {
      state.boostCalc.to = b.dataset.boostShortcut === "rel"
        ? clamp(num(state.boostCalc.from) + 10, 0, 100) : +b.dataset.boostShortcut;
      persist(); render();
    }));
  document.querySelectorAll("[data-boost-slot]").forEach((b) =>
    b.addEventListener("click", () => {
      const i = +b.dataset.boostSlot;
      state.boostCalc.slot = i;
      state.boostCalc.from = clamp(state.team[i].boost, 0, 100);
      if (num(state.boostCalc.to) <= num(state.boostCalc.from))
        state.boostCalc.to = clamp(num(state.boostCalc.from) + 10, 0, 100);
      persist(); render();
    }));
  $("#boostApplyMeta")?.addEventListener("click", () => {
    const i = +state.boostCalc.slot;
    if (!state.team[i]) return;
    state.team[i].targetBoost = clamp(state.boostCalc.to, 0, 100);
    persist();
    const msg = $("#boostApplyMsg");
    if (msg) msg.textContent = `Meta +${state.team[i].targetBoost} salva no slot ✓ (veja em Meu time)`;
  });
  $("#boostUseCraft")?.addEventListener("click", () => {
    state.boostCalc.prices.directKk =
      num(state.craft.fragment) + num(state.craft.items) + num(state.craft.stone);
    persist(); render();
  });

  // Calculadora de estrelas: stepper, membro do time e meta no slot
  document.querySelectorAll("[data-star-set]").forEach((b) =>
    b.addEventListener("click", () => {
      const [field, n] = b.dataset.starSet.split(":");
      state.starCalc[field] = clamp(+n, 0, 5);
      if (field === "from" && num(state.starCalc.to) <= num(state.starCalc.from))
        state.starCalc.to = clamp(num(state.starCalc.from) + 1, 0, 5);
      persist(); render();
    }));
  document.querySelectorAll("[data-star-slot]").forEach((b) =>
    b.addEventListener("click", () => {
      const i = +b.dataset.starSlot, entry = findEntry(state.team[i]?.name);
      state.starCalc.slot = i;
      if (entry?.tier && STAR_TIERS[entry.tier]) state.starCalc.tier = entry.tier;
      state.starCalc.from = clamp(state.team[i].star, 0, 5);
      if (num(state.starCalc.to) <= num(state.starCalc.from))
        state.starCalc.to = clamp(num(state.starCalc.from) + 1, 0, 5);
      persist(); render();
    }));
  $("#starApplyMeta")?.addEventListener("click", () => {
    const i = +state.starCalc.slot;
    if (!state.team[i]) return;
    state.team[i].targetStar = clamp(state.starCalc.to, 0, 5);
    persist();
    const msg = $("#starApplyMsg");
    if (msg) msg.textContent = `Meta ★${state.team[i].targetStar} salva no slot ✓ (veja em Meu time)`;
  });
  // Sessões: colar o JSON já lê e preenche tudo — nada do que veio
  // no JSON é pedido de novo (Flávio, 30/12/2026). Campos ficam
  // editáveis já preenchidos; manual continua valendo sem JSON.
  let pendingSession = null; // extras lidos do JSON (kills/loot/gastos/dano/data)
  // Campo preenchido sem perder precisão: 113983 vira "113,983k" e
  // volta 113983 ao salvar (fmtK arredondaria pra 114k).
  const fmtSessionValue = (v) => {
    const trim = (x, dec) => x.toFixed(dec).replace(/\.?0+$/, "").replace(".", ",");
    if (Math.abs(v) >= 1e6) return trim(v / 1e6, 6) + "kk";
    return trim(v / 1000, 3) + "k";
  };
  const preview = () => {
    const min = num($("#sMin")?.value), bal = parseSessionValue($("#sBal")?.value),
      xp = parseSessionValue($("#sXp")?.value),
      damageRaw = $("#sDamage")?.value.trim(),
      damage = damageRaw ? parseSessionValue(damageRaw) : null;
    const el = $("#sessionPreview");
    if (el) el.textContent = min ? `Prévia: balance/h ${fmtK(bal / (min / 60))} · XP/h ${fmtK(xp / (min / 60))}` +
      (damage !== null ? ` · dano ${fmtK(damage)} (${fmtK(damage / (min / 60))}/h)` : "") : "";
  };
  ["sMin", "sBal", "sXp", "sDamage"].forEach((id) => $("#" + id)?.addEventListener("input", preview));
  $("#sessionSearch")?.addEventListener("input", (e) => {
    sessionQuery = e.target.value.trim().toLowerCase();
    const pos = e.target.selectionStart; render();
    const input = $("#sessionSearch"); input?.focus(); input?.setSelectionRange(pos, pos);
  });
  const readJson = () => {
    const text = $("#sessionJson").value.slice(0, 20000);
    const msg = $("#jsonMsg");
    if (!text.trim()) { pendingSession = null; msg.textContent = ""; return; }
    const s = parseHuntAnalyzer(text);
    if (!s) {
      pendingSession = null;
      msg.textContent = "Não consegui ler esse JSON — confira se colou o export inteiro do Hunt Analyzer, ou preencha manual abaixo.";
      return;
    }
    pendingSession = s;
    if (s.hunt) $("#sHunt").value = s.hunt;
    if (s.minutes) $("#sMin").value = Math.round(s.minutes);
    if (s.balance !== null) $("#sBal").value = fmtSessionValue(s.balance);
    if (s.xp !== null) $("#sXp").value = fmtSessionValue(s.xp);
    $("#sDamage").value = s.damage !== null ? fmtSessionValue(s.damage) : "";
    const parts = [s.hunt, s.minutes ? `${fmt(s.minutes)} min` : "",
      s.balance !== null ? `balance ${fmtK(s.balance)}` : "",
      s.xp !== null ? `XP ${fmtK(s.xp)}` : "",
      s.kills ? `${fmt(s.kills)} kills` : "",
      s.damage !== null ? `dano ${fmtK(s.damage)}` : "",
      s.loot !== null ? `loot ${fmtK(s.loot)}` : "",
      s.supplies !== null ? `gastos ${fmtK(s.supplies)}` : ""].filter(Boolean);
    msg.textContent = `Lido do JSON ✓ ${parts.join(" · ")} — confira e toque em Registrar.` +
      (s.hunt ? "" : " Só faltou o nome da hunt (não veio no JSON).");
    preview();
  };
  $("#sessionJson")?.addEventListener("input", readJson);
  $("#addSession")?.addEventListener("click", () => {
    const hunt = $("#sHunt").value.trim().slice(0, 60), minutes = clamp($("#sMin").value, 1, 10080);
    if (!hunt || !minutes) {
      $("#jsonMsg").textContent = !hunt
        ? "Falta só o nome da hunt — o resto já veio do JSON."
        : "Falta a duração em minutos.";
      return;
    }
    state.sessions.push({ hunt, minutes,
      balance: clamp(parseSessionValue($("#sBal").value), -1e12, 1e12),
      xp: clamp(parseSessionValue($("#sXp").value), 0, 1e12),
      date: pendingSession?.date || new Date().toISOString().slice(0, 10),
      ...(pendingSession?.kills ? { kills: pendingSession.kills } : {}),
      ...(pendingSession?.loot !== null && pendingSession ? { loot: pendingSession.loot } : {}),
      ...(pendingSession?.supplies !== null && pendingSession ? { supplies: pendingSession.supplies } : {}),
      ...($("#sDamage").value.trim()
        ? { damage: clamp(parseSessionValue($("#sDamage").value), 0, 1e15) } : {}) });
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
