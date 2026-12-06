// Configure no painel do Supabase. A chave anon/publishable pode ficar no frontend;
// NUNCA coloque service_role, senha de banco ou secrets neste arquivo.
export const SUPABASE_URL = 'https://vbhpaoenxzrandzxsozs.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_K_YfdDSXW8bO9aAc5eLn4A_yrh8yluo';
export const CLOUD_ENABLED = SUPABASE_URL.startsWith('https://') && !SUPABASE_URL.includes('COLE_AQUI') && SUPABASE_ANON_KEY.length > 20 && !SUPABASE_ANON_KEY.includes('COLE_AQUI');
