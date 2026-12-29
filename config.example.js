// Alternativa local ao /api/config (ex.: testar sem Cloudflare).
// Copie para config.js e inclua antes do app.js no index.html.
// Só URL + anon key pública. NUNCA a service_role.
window.PKA_CONFIG = {
  supabaseUrl: "https://SEU-PROJETO.supabase.co",
  supabaseAnonKey: "cole-a-anon-public-key-aqui",
};
