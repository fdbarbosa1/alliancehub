// Base completa: data/catalog.json (926 registros officialTiers do site
// pessoal, só dexId/hp/level/route/source/tier/variant — sem dados pessoais).
// CURATED abaixo guarda tipos/elemento/moveset conhecidos e as variantes
// Mega/Ultimate/Smeargles elementais; loadCatalog() funde os dois.
// variant: normal | shiny | mega | ultimate. fighting = elemento que ele BATE
// (moveset/passiva), que pode diferir do tipo — ex.: ★Delcatty é Normal,
// mas moveset todo Fada + Fairy Aura, então conta como Fada.
const E = (name, dex, types, variant, tier, gen, extra = {}) =>
  ({ name, dex, types, variant, tier, gen, fighting: extra.fighting || types[0],
     fightingExplicit: !!extra.fighting, ...extra });

// Elemento que BATE pelo moveset, auditado 29/12/2026 (PKA Tools campo
// "Moveset" da página shiny + PKA Helper; Mimikyu também palavra do Flávio).
// Shiny e normal PODEM diferir (ex.: Ursaring normal Normal, shiny Terra),
// por isso o mapa é por variante. Sem entrada aqui = "(pelo tipo)".
// ★Cacturne: PKA Tools diz Sombrio, mas a wiki oficial lista só ataques de
// Inseto (zero Sombrio) e o PKA Helper diz Inseto — vale Inseto até o jogo
// dizer o contrário. Bloco "ataques wiki" abaixo: correções de quem estava
// "(pelo tipo)" e tem ≥60% dos ataques (fora Normal) de um elemento só na
// wiki oficial (29/12/2026). Smeargle genérico fica fora: a página dele é o
// set Sombrio padrão e quem vale é o elemental de cada elemento.
const MOVESET_SHINY = {
  // divergem do 1º tipo
  778:"Fada",282:"Fada",212:"Aço",295:"Gelo",277:"Voador",389:"Terra",115:"Lutador",
  128:"Sombrio",247:"Terra",257:"Lutador",260:"Terra",464:"Pedra",472:"Voador",398:"Voador",
  460:"Gelo",357:"Voador",203:"Sombrio",195:"Terra",267:"Voador",269:"Veneno",279:"Voador",
  284:"Voador",291:"Voador",292:"Fantasma",323:"Terra",332:"Inseto",340:"Terra",342:"Sombrio",
  346:"Planta",352:"Sombrio",199:"Psíquico",18:"Voador",31:"Terra",62:"Lutador",73:"Veneno",
  82:"Aço",83:"Voador",85:"Voador",103:"Psíquico",131:"Gelo",164:"Voador",169:"Voador",
  171:"Elétrico",205:"Aço",208:"Terra",214:"Lutador",217:"Terra",219:"Pedra",221:"Terra",
  226:"Voador",233:"Psíquico",241:"Pedra",
  // confirmados batendo o 1º tipo (auditados, não é chute)
  122:"Psíquico",123:"Inseto",143:"Normal",130:"Água",248:"Pedra",230:"Água",229:"Sombrio",
  319:"Água",334:"Dragão",348:"Pedra",454:"Veneno",365:"Gelo",376:"Aço",448:"Lutador",
  411:"Pedra",475:"Psíquico",416:"Inseto",469:"Inseto",336:"Veneno",569:"Veneno",405:"Elétrico",
  306:"Aço",465:"Planta",254:"Planta",317:"Veneno",324:"Fogo",362:"Gelo",373:"Dragão",
  445:"Dragão",429:"Fantasma",65:"Psíquico",126:"Fogo",3:"Planta",6:"Fogo",34:"Veneno",
  49:"Inseto",112:"Terra",121:"Água",124:"Gelo",139:"Pedra",141:"Pedra",178:"Psíquico",
  272:"Água",275:"Planta",286:"Planta",302:"Sombrio",303:"Aço",308:"Lutador",315:"Planta",
  337:"Pedra",338:"Pedra",344:"Terra",369:"Água",375:"Aço",634:"Sombrio",335:"Normal",
  234:"Normal",242:"Normal",264:"Normal",289:"Normal",
  // ataques wiki (correção do "(pelo tipo)")
  17:"Voador",20:"Sombrio",21:"Voador",22:"Voador",39:"Fada",52:"Sombrio",86:"Gelo",
  87:"Gelo",91:"Gelo",137:"Psíquico",163:"Voador",166:"Lutador",170:"Elétrico",207:"Inseto",
  211:"Veneno",274:"Sombrio",276:"Voador",283:"Água",287:"Lutador",290:"Terra",298:"Água",
  333:"Voador",343:"Psíquico",345:"Planta",
};
const MOVESET_NORMAL = { 778:"Fada", 282:"Fada", // conferidos nas duas variantes
  // ataques wiki (correção do "(pelo tipo)"; ex.: Houndoom normal Fogo ×
  // shiny Sombrio, Audino normal Fada, Lucario normal Aço)
  17:"Voador",18:"Voador",21:"Voador",22:"Voador",31:"Terra",39:"Fada",40:"Fada",
  52:"Sombrio",53:"Sombrio",82:"Aço",83:"Voador",85:"Voador",86:"Gelo",87:"Gelo",
  91:"Gelo",112:"Pedra",131:"Gelo",137:"Psíquico",163:"Voador",169:"Voador",199:"Psíquico",
  205:"Aço",207:"Inseto",211:"Veneno",214:"Lutador",226:"Voador",229:"Fogo",257:"Lutador",
  274:"Sombrio",276:"Voador",277:"Voador",283:"Água",287:"Lutador",290:"Terra",298:"Água",
  302:"Fantasma",308:"Psíquico",332:"Sombrio",333:"Voador",337:"Psíquico",342:"Sombrio",
  343:"Psíquico",345:"Planta",346:"Planta",389:"Terra",428:"Lutador",448:"Aço",460:"Gelo",
  464:"Pedra",472:"Voador",491:"Fantasma",531:"Fada",
};
export const movesetOf = (dex, variant) =>
  (variant === "shiny" ? MOVESET_SHINY[dex] : MOVESET_NORMAL[dex]) || null;

// Sprites: PokeAPI/sprites via jsDelivr (CDN), espelho no raw do GitHub.
// Shiny usa sprite shiny; Mega usa o sprite da forma mega (id próprio);
// Ultimate (original do PKA) cai no sprite da espécie (shiny se for shiny).
// A estrela dourada fica só no NOME, nunca sobre a imagem.
const SPRITE_HOSTS = [
  "https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/",
  "https://raw.githubusercontent.com/PokeAPI/sprites/master/",
];
export function spriteUrls(e) {
  const shiny = e.variant === "shiny" || e.shiny === true;
  const id = e.spriteId || e.dex;
  const path = `sprites/pokemon/${shiny && !e.spriteId ? "shiny/" : ""}${id}.png`;
  const urls = SPRITE_HOSTS.map((h) => h + path);
  if (id !== e.dex || shiny) urls.push(SPRITE_HOSTS[0] + `sprites/pokemon/${e.dex}.png`);
  return urls;
}
// Ids das formas Mega na PokeAPI (conferidos: sprite 200 em todas).
const MEGA_SPRITE = {
  "Mega Clefable": 10278, "Mega Venusaur": 10033, "Mega Charizard X": 10034,
  "Mega Charizard Y": 10035, "Mega Blastoise": 10036, "Mega Gengar": 10038,
  "Mega Kangaskhan": 10039, "Mega Pinsir": 10040, "Mega Gyarados": 10041,
  "Mega Aerodactyl": 10042, "Mega Mewtwo X": 10043, "Mega Mewtwo Y": 10044,
  "Mega Ampharos": 10045, "Mega Scizor": 10046, "Mega Heracross": 10047,
  "Mega Houndoom": 10048, "Mega Tyranitar": 10049, "Mega Blaziken": 10050,
  "Mega Gardevoir": 10051, "Mega Mawile": 10052, "Mega Aggron": 10053,
  "Mega Medicham": 10054, "Mega Manectric": 10055, "Mega Banette": 10056,
  "Mega Absol": 10057, "Mega Garchomp": 10058, "Mega Lucario": 10059,
  "Mega Abomasnow": 10060, "Mega Salamence": 10089, "Mega Metagross": 10076,
  "Mega Rayquaza": 10079, "Mega Latias": 10062, "Mega Latios": 10063,
  "Mega Swampert": 10064, "Mega Sceptile": 10065, "Mega Altaria": 10067,
  "Mega Gallade": 10068, "Mega Audino": 10069,
};


// Tipos da espécie por dex (PokeAPI, conferido 29/12/2026) — a base de 926
// só trazia tier; sem tipo, Hunts/Rotações só enxergavam os curados.
// O elemento que BATE (fighting) curado continua mandando (ex.: ★Delcatty).
const TYPE_NAMES = ["Normal","Fogo","Água","Elétrico","Planta","Gelo","Lutador","Veneno","Terra","Voador","Psíquico","Inseto","Pedra","Fantasma","Dragão","Sombrio","Aço","Fada"];
const TYPES_BY_DEX = "4,7;4,7;4,7;1;1;1,9;2;2;2;11;11;11,9;11,7;11,7;11,7;0,9;0,9;0,9;0;0;0,9;0,9;7;7;3;3;8;8;7;7;7,8;7;7;7,8;17;17;1;1;0,17;0,17;7,9;7,9;4,7;4,7;4,7;11,4;11,4;11,7;11,7;8;8;0;0;2;2;6;6;1;1;2;2;2,6;10;10;10;6;6;6;4,7;4,7;4,7;2,7;2,7;12,8;12,8;12,8;1;1;2,10;2,10;3,16;3,16;0,9;0,9;0,9;2;2,5;7;7;2;2,5;13,7;13,7;13,7;12,8;10;10;2;2;3;3;4,10;4,10;8;8;6;6;0;7;7;8,12;8,12;0;4;0;2;2;2;2;2;2,10;10,17;11,9;5,10;3;1;11;0;2;2,9;2,5;0;0;2;3;1;0;12,2;12,2;12,2;12,2;12,9;0;5,9;3,9;1,9;14;14;14,9;10;10;4;4;4;1;1;1;2;2;2;0;0;0,9;0,9;11,9;11,9;11,7;11,7;7,9;2,3;2,3;3;17;0,17;17;17,9;10,9;10,9;3;3;3;4;2,17;2,17;12;2;4,9;4,9;4,9;0;4;4;11,9;2,8;2,8;10;15;15,9;2,10;13;10;10;0,10;11;11,16;0;8,9;16,8;17;17;2,7;11,16;11,12;11,6;15,5;0;0;1;1,12;5,8;5,8;2,12;2;2;5,9;2,9;16,9;15,1;15,1;2,14;8;8;0;0;0;6;6;5,10;3;1;0;0;3;1;2;12,8;12,8;12,15;10,9;1,9;10,4;4;4;4;1;1,6;1,6;2;2,8;2,8;15;15;0;0;11;11;11,9;11;11,7;2,4;2,4;2,4;4;4,15;4,15;0,9;0,9;2,9;2,9;10,17;10,17;10,17;11,2;11,9;4;4,6;0;0;0;11,8;11,9;11,13;0;0;0;6;6;0,17;12;0;0;15,13;16,17;16,12;16,12;16,12;6,10;6,10;3;3;3;3;11;11;4,7;7;7;2,15;2,15;2;2;1,8;1,8;1;10;10;0;8;8,14;8,14;4;4,15;0,9;14,9;0;7;12,10;12,10;2,8;2,8;2;2,15;8,10;8,10;12,4;12,4;12,11;12,11;2;2;0;0;13;13;13;13;4,9;10;15;10;5;5;5,2;5,2;5,2;2;2;2;2,12;2;14;14;14,9;16,10;16,10;16,10;12;5;16;14,10;14,10;2;8;14,9;16,10;10;4;4;4,8;1;1,6;1,6;2;2;2,16;0,9;0,9;0,9;0;0,2;11;11;3;3;3;4,7;4,7;12;12;12,16;12,16;11;11,4;11,9;11,9;11,9;3;2;2;4;4;2;2,8;0;13,9;13,9;0;0;13;15,9;0;0;10;7,15;7,15;16,10;16,10;12;10,17;0;0,9;13,15;14,8;14,8;14,8;0;6;6,16;8;8;7,11;7,15;7,6;7,6;4;2;2;2,9;4,5;4,5;15,5;3,16;0;8,12;4;3;1;17,9;11,9;4;5;8,9;5,8;0;10,6;12,16;13;5,13;3,13;10;10;10;16,14;2,14;1,16;0;13,14;10;2;2;15;4;0;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;0;;;6;;;;;;;;;;;11,7;;;;;;;;;;;;;;;;;;;;;;;7;7;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;14;;;;;;;;;;;;15,14;15,14;15,14;;;;;;;;;;;;;;;;;;;;;;;;0;0,8;;;;;;;;;17;17;17;4;4;;;;;;;;;;;;;;;;;;7,14;;;;;;;;;17;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;13,17".split(";").map((s) =>
  s === "" ? [] : s.split(",").map((i) => TYPE_NAMES[+i]));
export const typesOf = (dex) => TYPES_BY_DEX[dex - 1] || [];

const CURATED = [
  // Fada / time de referência
  E("Clefable", 36, ["Fada"], "mega", "T1", 1, { label: "Mega Clefable", spriteId: MEGA_SPRITE["Mega Clefable"] }),
  E("Florges", 671, ["Fada"], "shiny", "Super Rare", 6),
  E("Florges", 671, ["Fada"], "normal", "T2", 6),
  E("Mimikyu", 778, ["Fantasma", "Fada"], "shiny", "Super Rare", 7, { fighting: "Fada", note: "Tipo Fantasma/Fada, mas ataques todos de Fada (conferido no jogo, 29/12/2026)." }),
  E("Granbull", 210, ["Fada"], "shiny", "T1", 2),
  E("Sylveon", 700, ["Fada"], "shiny", "T1", 6),
  E("Wigglytuff", 40, ["Normal", "Fada"], "shiny", "T1", 1, { fighting: "Fada" }),
  E("Delcatty", 301, ["Normal"], "shiny", "T1", 3, {
    fighting: "Fada", fairyAura: true,
    // Conferido no jogo (print 28/12/2026) — a wiki oficial lista outro set
    // (Normal) pra ela; o do jogo manda. [slot, nome, cooldown, elemento]
    moves: [["", "Heart Pound", "40s · ÁREA", "Fada"], ["", "Draining Kiss", "40s · ÁREA", "Fada"],
      ["", "Moonblast", "40s · ÁREA", "Fada"], ["", "Metronome", "50s · ÁREA", "Fada"],
      ["PASSIVA", "Fairy Aura — 2× em todo Dragão", "", "Fada"]],
    movesSource: "conferido no jogo · 28/12/2026 (wiki lista outro set)",
    note: "Tipo Normal, mas moveset todo Fada (conferido no jogo, 28/12/2026).",
  }),
  E("Delcatty", 301, ["Normal"], "normal", "T3", 3),
  E("Audino", 531, ["Normal"], "shiny", "T1", 5, { fighting: "Fada", note: "Bate de Fada pelo moveset." }),
  E("Persian", 53, ["Normal"], "shiny", "T1", 1, { fighting: "Sombrio", note: "Bate de Sombrio pelo moveset." }),
  E("Lopunny", 428, ["Normal"], "shiny", "T1", 4, { fighting: "Lutador", note: "Bate de Lutador pelo moveset." }),
  // Hunts SR+ de referência
  E("Mightyena", 262, ["Sombrio"], "shiny", "Ultra Rare", 3),
  E("Salamence", 373, ["Dragão", "Voador"], "shiny", "Ultra Rare", 3),
  E("Absol", 359, ["Sombrio"], "shiny", "Legendary", 3),
  E("Hariyama", 297, ["Lutador"], "shiny", "Super Rare", 3),
  E("Infernape", 392, ["Fogo", "Lutador"], "shiny", "Super Rare", 4, { fighting: "Fogo" }),
  E("Infernape", 392, ["Fogo", "Lutador"], "normal", "T1", 4, { fighting: "Fogo" }),
  E("Arcanine", 59, ["Fogo"], "shiny", "Super Rare", 1),
  E("Tangrowth", 465, ["Planta"], "shiny", "Super Rare", 4),
  E("Aggron", 306, ["Aço", "Pedra"], "shiny", "Super Rare", 3, { fighting: "Aço" }),
  E("Flygon", 330, ["Terra", "Dragão"], "shiny", "Legendary", 3, { fighting: "Terra" }),
  E("Dragonair", 148, ["Dragão"], "shiny", "Legendary", 1),
  E("Garchomp", 445, ["Dragão", "Terra"], "shiny", "Super Rare", 4, { fighting: "Dragão" }),
  E("Hydreigon", 635, ["Sombrio", "Dragão"], "shiny", "Super Rare", 5, { fighting: "Sombrio" }),
  E("Gengar", 94, ["Fantasma", "Veneno"], "shiny", "Legendary", 1, { fighting: "Fantasma" }),
  E("Dragonite", 149, ["Dragão", "Voador"], "shiny", "Mythic", 1),
  E("Charizard", 6, ["Fogo", "Voador"], "shiny", "T1", 1),
  E("Raichu", 26, ["Elétrico"], "shiny", "T1", 1),
  E("Tangela", 114, ["Planta"], "shiny", "T2", 1),
  // Megas (tier só onde confirmado; resto = sem dados, fora do ranking)
  ...["Venusaur|3|Planta,Veneno|1","Charizard X|6|Fogo,Dragão|1","Charizard Y|6|Fogo,Voador|1",
      "Blastoise|9|Água|1","Gengar|94|Fantasma,Veneno|1","Kangaskhan|115|Normal|1",
      "Pinsir|127|Inseto,Voador|1","Gyarados|130|Água,Sombrio|1","Aerodactyl|142|Pedra,Voador|1",
      "Mewtwo X|150|Psíquico,Lutador|1","Mewtwo Y|150|Psíquico|1","Ampharos|181|Elétrico,Dragão|2",
      "Scizor|212|Inseto,Aço|2","Heracross|214|Inseto,Lutador|2","Houndoom|229|Sombrio,Fogo|2",
      "Tyranitar|248|Pedra,Sombrio|2","Blaziken|257|Fogo,Lutador|3","Gardevoir|282|Psíquico,Fada|3",
      "Mawile|303|Aço,Fada|3","Aggron|306|Aço|3","Medicham|308|Lutador,Psíquico|3",
      "Manectric|310|Elétrico|3","Banette|354|Fantasma|3","Absol|359|Sombrio|3",
      "Garchomp|445|Dragão,Terra|4","Lucario|448|Lutador,Aço|4","Abomasnow|460|Planta,Gelo|4",
      "Salamence|373|Dragão,Voador|3","Metagross|376|Aço,Psíquico|3","Rayquaza|384|Dragão,Voador|3",
      "Latias|380|Dragão,Psíquico|3","Latios|381|Dragão,Psíquico|3","Swampert|260|Água,Terra|3",
      "Sceptile|254|Planta,Dragão|3","Altaria|334|Dragão,Fada|3","Gallade|475|Psíquico,Lutador|4",
      "Audino|531|Normal,Fada|5"].map((s) => {
        const [name, dex, types, gen] = s.split("|");
        return E(name.replace(/ [XY]$/, ""), +dex, types.split(","), "mega", null, +gen,
          { label: "Mega " + name, spriteId: MEGA_SPRITE["Mega " + name] });
      }),
  // Ultimate: separado, ainda não disponível no jogo
  E("Charizard", 6, ["Fogo", "Voador"], "ultimate", null, 1, { label: "Ultimate Charizard", note: "Ainda não disponível no jogo." }),
  E("Gengar", 94, ["Fantasma", "Veneno"], "ultimate", null, 1, { label: "Ultimate Gengar", note: "Ainda não disponível no jogo." }),
];

// Smeargles elementais shiny = T1 (um por elemento). Ataques da página do
// Smeargle elemental na wiki oficial (movesRoute em data/moves.json).
const SMEARGLE_ROUTE = { Fogo:"fire", "Água":"water", "Elétrico":"electric", Planta:"grass",
  Gelo:"ice", Lutador:"fighting", Veneno:"poison", Terra:"ground", Voador:"flying",
  "Psíquico":"psychic", Inseto:"bug", Pedra:"rock", Fantasma:"ghost", "Dragão":"dragon",
  Sombrio:"dark", "Aço":"steel", Fada:"fairy", Normal:"normal" };
for (const el of Object.keys(SMEARGLE_ROUTE)) {
  CURATED.push(E("Smeargle", 235, ["Normal"], "shiny", "T1", 2, {
    fighting: el, label: `★Smeargle ${el}`, fairyAura: el === "Fada",
    movesRoute: `gen/2/smeargle_${SMEARGLE_ROUTE[el]}`,
    movesSource: "wiki oficial (Smeargle elemental) · 29/12/2026",
    note: `Smeargle elemental de ${el}.`,
  }));
}

export const TIER_ORDER = ["Mythic", "Legendary", "Ultra Rare", "Super Rare", "T1", "T2", "T3", "T4", "T5", "T6", "T7"];
export const SR_PLUS = ["Mythic", "Legendary", "Ultra Rare", "Super Rare"];
// Referência da comunidade: max broke (balls) por tier do shiny — estimativa.
export const BALL_REF = { Mythic: 50000, Legendary: 22535, "Ultra Rare": 9400, "Super Rare": 3500, T1: 1280, T2: 900, T3: 700, T4: 600, T5: 400, T6: 200 };

// Rota de Pokélogs (normal + 1ª shiny = 12 pts/log). Paras primeiro: sem shard.
export const POKELOG_ROUTE = [
  { id: "paras", name: "Paras", dexes: [46], points: 12, shard: null, note: "Sem gastar shard — começa por ele." },
  { id: "eevee", name: "Eevee", dexes: [133], points: 12, shard: "Eevee", note: "Grupo de shard Eevee · Meowth · Rattata." },
  { id: "meowth", name: "Meowth", dexes: [52], points: 12, shard: "Eevee", note: "Grupo de shard Eevee · Meowth · Rattata." },
  { id: "rattata", name: "Rattata", dexes: [19], points: 12, shard: "Eevee", note: "Grupo de shard Eevee · Meowth · Rattata." },
  { id: "pidgey", name: "Pidgey", dexes: [16], points: 12, shard: "Pidgey", note: "Grupo de shard Pidgey · Spearow." },
  { id: "spearow", name: "Spearow", dexes: [21], points: 12, shard: "Pidgey", note: "Grupo de shard Pidgey · Spearow." },
  { id: "caterpie", name: "Caterpie", dexes: [10], points: 12, shard: "Pineco", note: "Grupo de shard Caterpie · Pineco · Weedle." },
  { id: "pineco", name: "Pineco", dexes: [204], points: 12, shard: "Pineco", note: "Grupo de shard Caterpie · Pineco · Weedle." },
  { id: "weedle", name: "Weedle", dexes: [13], points: 12, shard: "Pineco", note: "Grupo de shard Caterpie · Pineco · Weedle." },
  { id: "cleffa", name: "Cleffa", dexes: [173], points: 12, shard: "Flabébé", note: "Grupo de shard Cleffa · Flabébé · Igglybuff." },
  { id: "flabebe", name: "Flabébé", dexes: [669], points: 12, shard: "Flabébé", note: "Flabébé é log de 1.500, não 1.000." },
  { id: "igglybuff", name: "Igglybuff", dexes: [174], points: 12, shard: "Flabébé", note: "Grupo de shard Cleffa · Flabébé · Igglybuff." },
  { id: "oddish", name: "Oddish", dexes: [43], points: 12, shard: null },
  { id: "magnemite", name: "Magnemite", dexes: [81], points: 12, shard: null, note: "Log de 1.500." },
  { id: "mightyena", name: "Mightyena", dexes: [262], points: 12, shard: null, note: "Confira a 1ª medalha: etapa coletada não rende de novo." },
];

export const ROTATIONS = [
  { element: "Terra", rank: 1, score: 87 }, { element: "Gelo", rank: 2, score: 85 },
  { element: "Água", rank: 3 }, { element: "Fogo", rank: 4 }, { element: "Planta", rank: 5 },
  { element: "Elétrico", rank: 6 }, { element: "Sombrio", rank: 7 }, { element: "Fada", rank: 8, score: 64 },
  { element: "Fantasma", rank: 9 }, { element: "Lutador", rank: 10 }, { element: "Psíquico", rank: 11 },
  { element: "Inseto", rank: 12 }, { element: "Pedra", rank: 13 }, { element: "Voador", rank: 14 },
  { element: "Veneno", rank: 15 }, { element: "Aço", rank: 16 }, { element: "Dragão", rank: 17 },
];

// Hunts mapeadas (kill/h e mapa ficam na fonte da comunidade — sem inventar).
export const MAPPED_HUNTS = ["Mightyena","Salamence","Absol","Hariyama","Flygon","Garchomp","Hydreigon","Arcanine","Tangrowth","Aggron","Infernape","Gengar"];

// Papel na rotação, só onde a referência da comunidade publica
// (pkatools.com.br/rotacoes, conferido 02/01/2027 — exemplos de Fada e
// Fogo; papel deduzido do DPS alvo exibido no card). Fora daqui = sem
// selo de papel/DPS, não inventamos papel pra ninguém.
export const ROLE_OF = {
  "Mega Clefable": "Off Tanker", "Mimikyu": "Off Tanker", "★Wigglytuff": "Finalizador",
  "★Togetic": "Finalizador", "★Delcatty": "Hard CC",
  "★Granbull": "Off Tanker", "Sylveon": "Off Tanker", "Florges": "Off Tanker",
  "★Mimikyu": "Off Tanker", "★Florges": "Off Tanker", "★Gardevoir": "Hard CC",
  "★Sylveon": "Hard CC", "★Smeargle Fada": "Hard CC",
  "Arcanine": "Off Tanker", "Infernape": "Hard CC", "★Ninetales": "Hard CC",
  "★Rapidash": "Off Tanker", "★Typhlosion": "Off Tanker", "★Charizard": "Hard CC",
  "★Flareon": "Hard CC", "★Infernape": "Hard CC", "★Arcanine": "Off Tanker",
  "★Torkoal": "Hard CC", "★Magmar": "Hard CC", "★Smeargle Fogo": "Hard CC",
};

// "Onde usar" com kill/h e região só onde a referência publica
// (pkatools.com.br/rotacoes, conferido 02/01/2027; página de
// 29/10/2026). Drops não foram coletados = sem dados. Nas outras
// rotações o alvo vem da nossa base e kill/h fica "sem dados".
export const HUNT_REF = {
  Fogo: [
    { name: "Scizor", killsH: 3000, region: "Tubo" },
    { name: "Glaceon", killsH: 1550, region: "Tubo" },
    { name: "Sceptile", killsH: 1540, region: "Hoenn" },
  ],
  Fada: [
    { name: "Mightyena", killsH: 1480, region: "Hoenn" },
    { name: "Absol", killsH: 1360, region: "Hoenn" },
    { name: "Hariyama", killsH: 1100, region: "Hoenn" },
  ],
};

// Vantagem/desvantagem de cada rotação em uma frase, escrita da nossa
// base (pool, SR+, hunts 2× e ranking) — não é texto copiado.
export const ROTATION_NOTES = {
  Terra: { pros: "Rotação nº 1: pool grande de T1 e muita hunt 2×.", cons: "SR+ curto: só 4 opções de melhoria." },
  Gelo: { pros: "Caça Dragão a 2× e tem SR+ forte.", cons: "Pool inicial curto — depende de shiny pra fechar." },
  "Água": { pros: "Maior pool do jogo: opção de sobra em todo tier.", cons: "Pouca hunt SR+ apanhando 2×." },
  Fogo: { pros: "Hunts excelentes e muitas opções de time.", cons: "Costuma ser cara de montar." },
  Planta: { pros: "Pool grande e barato de começar.", cons: "Pouca hunt SR+ apanhando 2×." },
  "Elétrico": { pros: "Time inicial enxuto e direto.", cons: "Só 2 hunts SR+ apanham 2×." },
  Sombrio: { pros: "Bate 2× em Psíquico e Fantasma, com SR+ bom.", cons: "Pool de T1 pequeno." },
  Fada: { pros: "Muito T2 acessível e Fairy Aura 2× em Dragão.", cons: "Nenhuma desvantagem importante." },
  Fantasma: { pros: "T1 forte e bate 2× em Psíquico.", cons: "Pool curto e pouca hunt 2×." },
  Lutador: { pros: "Pool de T1 grande e muita hunt 2×.", cons: "Sofre contra Voador/Psíquico/Fada." },
  "Psíquico": { pros: "Pool grande em todo tier.", cons: "Apanha de Sombrio, Inseto e Fantasma." },
  Inseto: { pros: "Caça Planta, Psíquico e Sombrio a 2×.", cons: "Pool novo/curto de SR+." },
  Pedra: { pros: "Maior pool de T1 e Mythic na rotação.", cons: "Muitas fraquezas defensivas." },
  Voador: { pros: "Pool de T1 grande e caça Planta/Lutador/Inseto a 2×.", cons: "Apanha de Elétrico, Gelo e Pedra." },
  Veneno: { pros: "Caça Fada e Planta a 2×.", cons: "Pouca hunt SR+ apanhando 2×." },
  "Aço": { pros: "Defesa forte e SR+ de respeito.", cons: "Pool inicial curto, muito T2." },
  "Dragão": { pros: "Passiva 2× em Dragão e Mythic na rotação.", cons: "Pool mais curto de todos — montar custa." },
};

export let CATALOG = [...CURATED];
export let CATALOG_COUNT = 0; // registros da base (926)
// Alcance (Área/Alvo) e efeito por NOME do golpe (data/moves.json: meta).
// Alcance: PKA Smart, campo "Alcance" visto em print, coletado 29/12/2026
// — parcial (38 golpes); fora do dicionário = sem dados, sem selo.
// Efeito (atordoa/confunde/...): nenhuma fonte do PKA publica golpe->efeito
// (checado 29/12/2026: wiki oficial, PKA Smart/Tools/Helper, wiki ES);
// mainline/PokeXGames NÃO valem como evidência. O campo fx existe pra
// quando houver fonte/coletado no jogo: meta[Golpe] = { t, fx: ["atordoa"] }.
export let MOVE_META = {};
const GEN_MAX = [151, 251, 386, 493, 649, 721, 809];
const genOf = (dex) => GEN_MAX.findIndex((m) => dex <= m) + 1 || 7;
const NAME_FIX = { farfetch_d: "Farfetch'd", "flabébé": "Flabébé", ho_oh: "Ho-Oh",
  "mime_jr.": "Mime Jr.", "mr._mime": "Mr. Mime", mr_mime: "Mr. Mime",
  nidoran_female: "Nidoran♀", nidoran_male: "Nidoran♂" };
const DEX_NAME = { 534: "Conkeldurr", 568: "Trubbish", 569: "Garbodor", 672: "Skiddo", 673: "Gogoat" };
function nameFromRoute(route, dex) {
  const slug = String(route || "").split("/").pop().replace(/^\d+_shiny_/, "");
  if (!slug) return DEX_NAME[dex] || ("#" + dex);
  return NAME_FIX[slug] || slug.split(/[-_]/).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}
// Ataques por rota (data/moves.json, wiki oficial 29/12/2026):
// [slot, nome, cooldown, elemento]. Rota ausente = "sem dados" na ficha —
// nunca inventar ataque. Curado com moves próprio (★Delcatty, conferido no
// jogo) manda sobre a wiki.
export function mergeCatalog(entries, movesByRoute = {}, moveMeta = {}) {
  MOVE_META = moveMeta || {};
  const byDex = new Map();
  for (const e of entries) if (e.route && !byDex.has(e.dexId)) byDex.set(e.dexId, nameFromRoute(e.route, e.dexId));
  const curated = new Map(CURATED.filter((e) => e.variant !== "mega" && e.variant !== "ultimate" && !e.label?.startsWith("★Smeargle"))
    .map((e) => [e.dex + ":" + e.variant, e]));
  const base = entries.map((e) => {
    const ultimate = e.tier === "ULTIMATE";
    const c = curated.get(e.dexId + ":" + e.variant);
    const name = c?.name || byDex.get(e.dexId) || nameFromRoute(e.route, e.dexId);
    const wikiMoves = e.route ? movesByRoute[e.route] : null;
    return { name, dex: e.dexId, types: c?.types || typesOf(e.dexId), variant: ultimate ? "ultimate" : e.variant,
      shiny: e.variant === "shiny",
      tier: ultimate ? null : e.tier, gen: genOf(e.dexId),
      fighting: movesetOf(e.dexId, e.variant) || (c?.fightingExplicit ? c.fighting : (c?.types || typesOf(e.dexId))[0]) || null,
      fightingAssumed: !movesetOf(e.dexId, e.variant) && !c?.fightingExplicit,
      fairyAura: c?.fairyAura,
      moves: c?.moves || wikiMoves || null,
      movesSource: c?.moves ? c.movesSource : (wikiMoves ? "wiki oficial · 29/12/2026" : null),
      note: ultimate ? "Ultimate — ainda não disponível no jogo."
        : (e.dexId === 332 && e.variant === "shiny"
          ? "Ataques de Inseto na wiki oficial/PKA Helper; PKA Tools marca Sombrio — conferir no jogo."
          : c?.note),
      label: ultimate ? "Ultimate " + name + (e.variant === "shiny" ? " ★" : "") : undefined,
      hp: e.hp, level: e.level, source: e.source };
  });
  const extras = CURATED.filter((e) => e.variant === "mega" || e.label?.startsWith("★Smeargle"))
    .map((e) => ({ ...e, moves: e.movesRoute ? (movesByRoute[e.movesRoute] || null) : (e.moves || null) }));
  CATALOG = [...base, ...extras];
  CATALOG_COUNT = entries.length;
  return CATALOG;
}
export async function loadCatalog() {
  try {
    const [r, rm] = await Promise.all([
      fetch("data/catalog.json?v=20270102a"),
      fetch("data/moves.json?v=20270102a").catch(() => null),
    ]);
    if (r.ok) {
      const j = await r.json();
      const mj = rm?.ok ? await rm.json() : {};
      mergeCatalog(j.entries || j, mj.moves || {}, mj.meta || {});
    }
  } catch { /* fica o catálogo curado */ }
  return CATALOG;
}
