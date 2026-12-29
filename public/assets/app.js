import { CATALOG, CATALOG_COUNT, loadCatalog, spriteUrls, TIER_ORDER, SR_PLUS, BALL_REF, POKELOG_ROUTE, ROTATIONS, MAPPED_HUNTS } from "./data.js?v=20261229b";
import { multiplier, runeStatus, shardPlan, hazard, clamp, stats, fmt, fmtK, TYPES } from "./logic.js?v=20261229b";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LS_KEY = "alliancehub-state-v1";

const defaultState = () => ({
  profile: { char: "", world: "", level: "", rune: 0, balance: 0 },
  pokelogs: {},            // id -> true (feito)
  shardStock: 0, shardPrice: "",
  team: Array.from({ length: 6 }, () => ({ name: "", damage: "", held: "Attack T4", star: 0, boost: 0 })),
  sessions: [],            // {hunt, minutes, balance, xp, date}
  ballLogs: [],            // {pokemon, tier, balls}
  hazard: { format: "3x3", damages: ["", "", "", "", "", ""], required: "", rune: 0, precision: "" },
  craft: { fragment: "", items: "", stone: "", qty: 1 },
  prices: { heldT4: "", heldT5: "", diamond: "", ball: "" },
});
let state = loadLocal();
let user = null, supabase = null, saveTimer = null, tab = "inicio";

function loadLocal() {
  try { return { ...defaultState(), ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") }; }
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
  const next = (+img.dataset.step || 0) + 1; // indice proprio: nao depende de img.src normalizado
  if (urls[next]) { img.dataset.step = next; img.src = urls[next]; } else img.remove();
}, true);
document.addEventListener("load", (ev) => {
  const img = ev.target;
  if (img instanceof HTMLImageElement && img.hasAttribute("data-sprite"))
    img.closest(".avatar")?.classList.add("has-img"); // sprite carregou: some a inicial de tras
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
    if (!error && data?.state) { state = { ...defaultState(), ...data.state }; localStorage.setItem(LS_KEY, JSON.stringify(state)); }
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
function renderNav() {
  $("#mainNav").innerHTML = TABS.map(([id, label]) =>
    `<button type="button" data-tab="${id}" class="${tab === id ? "active" : ""}">${label}</button>`).join("");
  $("#mainNav").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => { tab = b.dataset.tab; render(); }));
}
$("#globalSearch").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) return;
  const tool = TABS.find(([, l]) => l.toLowerCase().includes(q));
  if (tool) { tab = tool[0]; render(); return; }
  if (CATALOG.some((c) => entryName(c).toLowerCase().includes(q))) { tab = "tier"; render(q); }
});

function nextLog() { return POKELOG_ROUTE.find((l) => !state.pokelogs[l.id]) || null; }
function teamEntries() { return state.team.map((s) => ({ slot: s, entry: findEntry(s.name) })).filter((t) => t.entry); }
function bestHunts(element, fairyAura) {
  return CATALOG.filter((e) => e.variant === "shiny" && SR_PLUS.includes(e.tier) && e.types.length)
    .map((e) => ({ e, mult: multiplier(element, e.types, { fairyAura }) }))
    .filter((h) => h.mult >= 1.5)
    .sort((a, b) => b.mult - a.mult || TIER_ORDER.indexOf(a.e.tier) - TIER_ORDER.indexOf(b.e.tier))
    .slice(0, 6);
}

function viewInicio() {
  const p = state.profile, r = runeStatus(num(p.balance), clamp(p.rune, 0, 5));
  const next = nextLog(), team = teamEntries();
  const el = team[0]?.entry.fighting;
  const hunts = el ? bestHunts(el, team.some((t) => t.entry.fairyAura || t.entry.fighting === "Fada")) : [];
  const s = stats(state.sessions.map((x) => x.minutes ? x.balance / (x.minutes / 60) : 0));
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
      ${next ? `<p>Próximo log: ${(next.dexes || []).map((d) => dexImg(d)).join("")} <strong>${esc(next.name)}</strong> (+${next.points} pts${next.shard ? "" : ", sem gastar shard"})</p>` : ""}
      <button class="btn primary" data-goto="pokelogs">Abrir Pokélogs</button>
    </section>
    <section class="card"><h2>Meu time</h2>
      ${team.length ? team.map((t) => `<span class="chip">${spriteImg(t.entry)}${esc(entryName(t.entry))} · ${esc(t.entry.fighting)}</span>`).join("")
        : `<p class="muted">Nenhum Pokémon ainda (máx. 6).</p>`}
      ${hunts.length ? `<p>Melhores hunts SR+ do elemento ${esc(el)}: ${hunts.map((h) => `${spriteImg(h.e)}${esc(entryName(h.e))} <span class="chip gold">${h.mult}×</span>`).join(" ")}</p>` : ""}
      <button class="btn" data-goto="time">Montar time</button>
    </section>
    <section class="card"><h2>Sessões de hunt</h2>
      <p>${state.sessions.length ? `${state.sessions.length} sessão(ões) · balance/h médio <strong>${fmtK(s?.mean)}</strong>` : "Nenhuma sessão registrada ainda."}</p>
      <button class="btn" data-goto="sessoes">Registrar sessão</button>
    </section>
  </div>`;
}

function viewPokelogs() {
  const p = state.profile, r = runeStatus(num(p.balance), clamp(p.rune, 0, 5));
  const next = nextLog();
  const plan = shardPlan(r.missing, { stock: num(state.shardStock) });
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
    </section>
    <section class="card"><h2>Plano de shards</h2>
      ${next ? `<p>Próximo log: ${(next.dexes || []).map((d) => dexImg(d)).join("")} <strong>${esc(next.name)}</strong> (+${next.points}${next.shard ? "" : ", sem gastar shard"})</p>` : "<p>Rota completa ✓</p>"}
      <p>Depois dele faltam <strong>${fmt(plan.afterFree)} pts</strong> → plano de <strong>${plan.shards} shards</strong>
         (≈+${fmt(plan.estimatedPoints)} pts, estimativa) · comprar <strong>${plan.toBuy}</strong> descontando o estoque.</p>
      <div class="row">
        <label>Estoque de shards <input data-bind="shardStock" type="number" min="0" max="10000" value="${esc(state.shardStock)}"></label>
        <label>Preço da shard (kk) <input data-bind="shardPrice" type="number" min="0" step="0.01" value="${esc(state.shardPrice)}" placeholder="estimativa"></label>
      </div>
      ${state.shardPrice ? `<p>Custo estimado: <strong>${(plan.toBuy * num(state.shardPrice)).toFixed(2).replace(".", ",")}kk</strong> <span class="chip">estimativa</span></p>` : ""}
      <p class="muted">Antes de farmar: confirme Shiny Buff 100% + Pokélog Boost ligados.</p>
    </section>
    <section class="card"><h2>Rota em checklist</h2>
      <table>${POKELOG_ROUTE.map((l) => `<tr>
        <td><label style="margin:0"><input type="checkbox" data-log="${l.id}" ${state.pokelogs[l.id] ? "checked" : ""}> ${(l.dexes || []).map((d) => dexImg(d)).join("")} ${esc(l.name)}</label></td>
        <td>+${l.points} pts</td><td>${state.pokelogs[l.id] ? '<span class="check">✓</span>' : ""}</td>
        <td class="muted">${esc(l.note || (l.shard ? "Shard " + l.shard : ""))}</td></tr>`).join("")}
      </table>
      <details><summary>Editor de etapas</summary>
        <p class="muted">Normal +1/+3/+6 = 10 pts · Shiny +2/+6/+12 = 20 pts · rota usa normal + 1ª shiny = 12.
        Marque no checklist só o que já fechou; log antigo parcial entra pelo saldo, sem somar de novo.</p>
      </details>
    </section>
  </div>`;
}

function pokeCard(e, extra = "") {
  const name = entryName(e).replace("★", '<span class="star">★</span>');
  return `<div class="poke"><div class="avatar" aria-hidden="true"><span class="initial">${esc(e.name[0])}</span>${spriteImg(e, "avatar-img")}</div>
    <div><strong>${name}</strong> ${e.tier ? `<span class="chip gold">${esc(e.tier)}</span>` : '<span class="chip">sem dados</span>'}
    <div class="muted">#${e.dex}${e.types.length ? " · " + esc(e.types.join("/")) : ""}${e.fighting ? " · bate " + esc(e.fighting) : ""} · gen ${e.gen}${e.hp ? " · HP " + e.hp : ""}${e.level ? " · lvl " + e.level : ""}</div>
    ${e.note ? `<div class="muted">${esc(e.note)}</div>` : ""}${extra}
    ${e.moves ? `<details><summary>Moveset</summary>${e.moves.map((m) => `<div>${esc(m)}</div>`).join("")}</details>` : ""}
    </div></div>`;
}

function viewTime() {
  const options = CATALOG.filter((e) => e.tier).map((e) => `<option value="${esc(entryName(e))}">`).join("");
  const team = teamEntries();
  const el = team[0]?.entry.fighting;
  const fairy = team.some((t) => t.entry.fairyAura || t.entry.fighting === "Fada");
  const hunts = el ? bestHunts(el, fairy) : [];
  const damages = state.team.map((s) => num(s.damage));
  const hz3 = hazard(damages, "3x3", 0), hz2 = hazard(damages, "2x2x2", 0);
  const weakestIdx = damages.indexOf(Math.min(...damages.filter((d) => d > 0), Infinity));
  const swap = el ? CATALOG.filter((e) => e.variant === "shiny" && e.fighting === el && e.tier &&
      !team.some((t) => entryName(t.entry) === entryName(e)))
    .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier))[0] : null;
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
      ${num(s.boost) > 70 ? '<p class="muted">Boost acima de +70: custo/chance <strong>sem dados</strong>.</p>' : ""}
    </section>`).join("")}
    <section class="card"><h2>O que o time caça</h2>
      ${el ? `<p>Elemento principal: <strong>${esc(el)}</strong>${fairy ? " · Fairy Aura: 2× em todo Dragão" : ""}</p>
        ${hunts.map((h) => `<p>${spriteImg(h.e)} ${esc(entryName(h.e))} <span class="chip gold">${h.mult}×</span> <span class="muted">${esc(h.e.tier)}</span></p>`).join("") || '<p class="muted">Sem hunt SR+ a 1,5×+ nesse elemento na base.</p>'}
        <p class="muted">Só Super Rare pra cima, multiplicador líquido (sem 4×).</p>`
        : '<p class="muted">Monte o time para ver as hunts.</p>'}
      <h3>Hazard com esse dano</h3>
      <p>3x3 lures: <strong>${hz3.lures.map(fmtK).join(" · ")}</strong> · 2x2x2: <strong>${hz2.lures.map(fmtK).join(" · ")}</strong></p>
      <p class="muted">O lure mais fraco manda. Confira o nível exato na calculadora bruta em Ferramentas.</p>
      ${swap ? `<h3>Melhor troca</h3>${pokeCard(swap)}<p class="muted">Candidato mais forte do elemento fora do time${weakestIdx >= 0 ? `, no lugar do slot ${weakestIdx + 1} (menor dano)` : ""}. Balls de referência do tier: ~${fmt(BALL_REF[swap.tier] || 0)} <span class="chip">estimativa</span></p>` : ""}
    </section>
  </div>`;
}

const TIER_LABEL = { Mythic: "Mythic", Legendary: "Legendary · Lendário",
  "Ultra Rare": "Ultra Rare", "Super Rare": "Super Rare" };
function viewTier(q = "") {
  const variant = viewTier.variant || "shiny";
  const list = CATALOG.filter((e) => e.variant === variant && (variant === "ultimate" || e.tier))
    .filter((e) => !q || entryName(e).toLowerCase().includes(q))
    .sort((a, b) => a.dex - b.dex);
  // Separada por tier, na ordem que ja existe nos dados (TIER_ORDER):
  // Mythic, Legendary, Ultra Rare, Super Rare, T1, T2... Sem tier = fora
  // da lista; Ultimate tem secao propria (ainda indisponivel no jogo).
  const groups = variant === "ultimate"
    ? [{ tier: "Ultimate (indisponível)", items: list }]
    : TIER_ORDER.map((t) => ({ tier: t, items: list.filter((e) => e.tier === t) }))
      .filter((g) => g.items.length);
  return `<section class="card"><div class="row spread"><h2>Tier List</h2>
    <span class="chip">fonte atual · base ${CATALOG_COUNT || CATALOG.length} registros</span></div>
    <div class="row">${[["normal", "Normal"], ["shiny", "★ Shiny"], ["mega", "Mega"], ["ultimate", "Ultimate (indisponível)"]]
      .map(([v, l]) => `<button class="btn small ${variant === v ? "primary" : ""}" data-variant="${v}">${l}</button>`).join("")}</div>
    <p class="muted">Normal e ★Shiny separados; estrela dourada no nome. Sem tier em fonte atual = fora da lista.
    Ultimate separado (indisponível). HP/level da fonte quando houver.</p>
    ${groups.map((g, i) => `<section class="tier-section">
      <div class="tier-head tier-${Math.min(i, 6)}"><h3>${esc(TIER_LABEL[g.tier] || g.tier)}</h3>
      <span class="chip">${g.items.length} Pokémon</span></div>
      <div class="grid">${g.items.map((e) => `<div class="card">${pokeCard(e)}</div>`).join("")}</div>
    </section>`).join("") || '<p class="muted">Nada nesse filtro.</p>'}
  </section>`;
}

function viewSessoes() {
  const rows = state.sessions.map((s, i) => ({ ...s, i, perH: s.minutes ? s.balance / (s.minutes / 60) : 0, xpH: s.minutes ? s.xp / (s.minutes / 60) : 0 }));
  const best = [...rows].sort((a, b) => b.perH - a.perH)[0];
  const s = stats(rows.map((r) => r.perH));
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
      ${rows.length ? `<p>Melhor farm: ${findByName(best.hunt) ? spriteImg(findByName(best.hunt)) : ""} <strong>${esc(best.hunt)}</strong> · ${fmtK(best.perH)}/h</p>
        <p>Balance/h médio <strong>${fmtK(s.mean)}</strong> · total ${fmtK(rows.reduce((a, r) => a + r.balance, 0))} ·
        tempo ${fmt(rows.reduce((a, r) => a + r.minutes, 0))} min</p>
        <h3>Ranking</h3>${[...rows].sort((a, b) => b.perH - a.perH).map((r) =>
          `<p>${findByName(r.hunt) ? spriteImg(findByName(r.hunt)) : ""} ${esc(r.hunt)} · ${fmtK(r.perH)}/h · XP/h ${fmtK(r.xpH)}</p>
           <div class="huntbar"><i style="width:${best.perH ? r.perH / best.perH * 100 : 0}%"></i></div>`).join("")}
        <details><summary>Histórico (${rows.length})</summary><table>
          ${rows.map((r) => `<tr><td>${esc(r.date || "")}</td><td>${findByName(r.hunt) ? spriteImg(findByName(r.hunt)) : ""} ${esc(r.hunt)}</td><td>${fmt(r.minutes)} min</td>
            <td>${fmtK(r.balance)}</td><td><button class="btn small ghost" data-del-session="${r.i}">apagar</button></td></tr>`).join("")}
        </table></details>`
        : '<p class="muted">Nenhuma sessão ainda. Registre a primeira ao lado.</p>'}
    </section>
  </div>`;
}

function viewFerramentas() {
  const hz = state.hazard;
  const res = hazard(hz.damages.map(num), hz.format, num(hz.required));
  const ballStats = stats(state.ballLogs.map((b) => b.balls));
  const craftCost = num(state.craft.fragment) + num(state.craft.items) + num(state.craft.stone);
  return `<div class="grid">
    <section class="card"><h2>Hunt Finder · pela rotação</h2>
      <div class="row">${ROTATIONS.map((r) => `<button class="btn small" data-rotation="${esc(r.element)}">${esc(r.element)} #${r.rank}</button>`).join("")}</div>
      <div id="rotationResult"><p class="muted">Escolha uma rotação: mostro quem apanha líquido 2×/1,5× (SR+).
      Ranking kill/h só das hunts mapeadas (${MAPPED_HUNTS.length} na base); mapa/coords na fonte da comunidade.</p></div>
    </section>
    <section class="card"><h2>Dano &amp; Hazard (bruto)</h2>
      <p class="muted">Manual e separado do Meu time — nada aqui altera seu time. Sempre 6 danos; o lure mais fraco manda.</p>
      <div class="row"><label>Formato <select data-bind="hazard.format">
        ${["3x3", "2x2x2"].map((f) => `<option ${hz.format === f ? "selected" : ""}>${f}</option>`).join("")}</select></label>
        <label>Dano exigido por lure <input data-bind="hazard.required" type="number" min="0" value="${esc(hz.required)}" placeholder="ex.: 652000"></label>
        <label>Runa <input data-bind="hazard.rune" type="number" min="0" max="5" value="${esc(hz.rune)}"></label>
        <label>Precisão <input data-bind="hazard.precision" type="number" min="0" max="100" value="${esc(hz.precision)}"></label></div>
      <div class="row">${hz.damages.map((d, i) => `<label>Dano ${i + 1} <input data-hazard-damage="${i}" type="number" min="0" value="${esc(d)}"></label>`).join("")}</div>
      <p>Lures: <strong>${res.lures.map(fmtK).join(" · ")}</strong> · mais fraco <strong>${fmtK(res.weakest)}</strong></p>
      <p>${res.closes === null ? '<span class="muted">Informe o dano exigido do Hazard alvo (tabela oficial: sem dados aqui — não inventamos).</span>'
        : res.closes ? '<span class="check">Fecha ✓</span>' : `Faltam <strong>${fmtK(res.missing)}</strong> no lure mais fraco.`}</p>
    </section>
    <section class="card"><h2>Balls &amp; médias</h2>
      <p class="muted">Quantas balls levar? Referência da comunidade por tier (max broke, estimativa):</p>
      <p>${Object.entries(BALL_REF).map(([t, v]) => `<span class="chip">${esc(t)} ~${fmt(v)}</span>`).join("")}</p>
      <div class="row"><label>Pokémon <input id="bName" maxlength="60"></label>
        <label>Balls gastas <input id="bBalls" type="number" min="1" max="1000000"></label>
        <button class="btn" id="addBall">Registrar</button></div>
      ${ballStats ? `<p>Seus registros: ${ballStats.n} · média ${fmt(ballStats.mean)} · mediana ${fmt(ballStats.median)} · p80 ${fmt(ballStats.p80)}</p>` : '<p class="muted">Sem registros seus ainda.</p>'}
    </section>
    <section class="card"><h2>Craft de boost</h2>
      <div class="row">
        <label>Fragment (kk) <input data-bind="craft.fragment" type="number" min="0" step="0.01" value="${esc(state.craft.fragment)}"></label>
        <label>3 itens (kk) <input data-bind="craft.items" type="number" min="0" step="0.01" value="${esc(state.craft.items)}"></label>
        <label>Stone (kk) <input data-bind="craft.stone" type="number" min="0" step="0.01" value="${esc(state.craft.stone)}"></label>
        <label>Quantidade <input data-bind="craft.qty" type="number" min="1" max="10000" value="${esc(state.craft.qty)}"></label>
      </div>
      <p>Custo por boost <strong>${craftCost.toFixed(2).replace(".", ",")}kk</strong> · lote <strong>${(craftCost * Math.max(1, num(state.craft.qty))).toFixed(2).replace(".", ",")}kk</strong> <span class="chip">preços seus, estimativa</span></p>
    </section>
    <section class="card"><h2>Preços do seu servidor</h2>
      <div class="row">
        <label>Held Attack T4 (kk) <input data-bind="prices.heldT4" type="number" min="0" step="0.01" value="${esc(state.prices.heldT4)}"></label>
        <label>Held Attack T5 (kk) <input data-bind="prices.heldT5" type="number" min="0" step="0.01" value="${esc(state.prices.heldT5)}"></label>
        <label>Diamond (kk) <input data-bind="prices.diamond" type="number" min="0" step="0.01" value="${esc(state.prices.diamond)}"></label>
        <label>Ball (kk) <input data-bind="prices.ball" type="number" min="0" step="0.001" value="${esc(state.prices.ball)}"></label>
      </div>
      <p class="muted">Editável por servidor; nada aqui é preço confirmado. Held é sequencial, sem revenda e sem pular tier.</p>
    </section>
    <section class="card"><h2>Backup &amp; links</h2>
      <div class="row"><button class="btn" id="exportBtn">Exportar progresso (JSON)</button>
      <label class="btn">Importar <input id="importFile" type="file" accept="application/json" hidden></label></div>
      <p class="muted">Importar substitui seus dados atuais (com confirmação).</p>
      <p><a href="https://pkatools.com.br/hunts" target="_blank" rel="noopener noreferrer">Hunt Finder da comunidade ↗</a> ·
         <a href="https://alliancestats.com/" target="_blank" rel="noopener noreferrer">AllianceStats ↗</a></p>
    </section>
  </div>`;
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
  document.querySelectorAll("[data-bind]").forEach((input) =>
    input.addEventListener("change", () => {
      const v = input.type === "number" ? clamp(input.value, 0, 1e9, 0) : input.value.slice(0, 200);
      setPath(input.dataset.bind, input.dataset.bind.endsWith("rune") ? clamp(v, 0, 5) : v);
      persist(); render();
    }));
  document.querySelectorAll("[data-log]").forEach((c) =>
    c.addEventListener("change", () => { state.pokelogs[c.dataset.log] = c.checked; persist(); render(); }));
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
  document.querySelectorAll("[data-hazard-damage]").forEach((input) =>
    input.addEventListener("change", () => {
      state.hazard.damages[+input.dataset.hazardDamage] = clamp(input.value, 0, 1e9, 0);
      persist(); render();
    }));
  document.querySelectorAll("[data-rotation]").forEach((b) =>
    b.addEventListener("click", () => {
      const el = b.dataset.rotation;
      const hunts = bestHunts(el, el === "Fada");
      $("#rotationResult").innerHTML = `<h3>Rotação ${esc(el)}</h3>` +
        (hunts.map((h) => `<p>${spriteImg(h.e)} ${esc(entryName(h.e))} <span class="chip gold">${h.mult}×</span> <span class="muted">${esc(h.e.tier)}${MAPPED_HUNTS.includes(h.e.name) ? " · mapeada" : ""}</span></p>`).join("")
          || '<p class="muted">Sem hunt SR+ a 1,5×+ na base.</p>');
    }));
  // Sessões
  const preview = () => {
    const min = num($("#sMin")?.value), bal = num($("#sBal")?.value), xp = num($("#sXp")?.value);
    const el = $("#sessionPreview");
    if (el) el.textContent = min ? `Prévia: balance/h ${fmtK(bal / (min / 60))} · XP/h ${fmtK(xp / (min / 60))}` : "";
  };
  ["sMin", "sBal", "sXp"].forEach((id) => $("#" + id)?.addEventListener("input", preview));
  $("#parseJson")?.addEventListener("click", () => {
    try {
      const raw = $("#sessionJson").value.slice(0, 20000);
      const j = JSON.parse(raw);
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
  $("#addBall")?.addEventListener("click", () => {
    const balls = clamp($("#bBalls").value, 1, 1e6);
    if (!balls) return;
    state.ballLogs.push({ pokemon: $("#bName").value.trim().slice(0, 60), balls });
    persist(); render();
  });
  $("#exportBtn")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ app: "alliancehub", version: 1, state }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "alliancehub-backup.json"; a.click();
    URL.revokeObjectURL(a.href);
  });
  $("#importFile")?.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file || file.size > 1_000_000) return alert("Arquivo inválido ou maior que 1 MB.");
    try {
      const j = JSON.parse(await file.text());
      if (j.app !== "alliancehub" || typeof j.state !== "object") throw new Error("formato");
      if (!confirm("Importar substitui seus dados atuais. Continuar?")) return;
      state = { ...defaultState(), ...j.state }; persist(); render();
    } catch { alert("Não consegui importar: arquivo fora do formato do backup."); }
  });
}

render();
loadCatalog().then(() => render());
initAuth();
