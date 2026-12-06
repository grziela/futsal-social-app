import { SUPABASE_URL, SUPABASE_ANON_KEY, CLOUD_ENABLED } from './config.js';
let client = null;
let clientPromise = null;
async function ensureClient(){
  if(!CLOUD_ENABLED) throw new Error('Supabase não configurado.');
  if(client) return client;
  if(!clientPromise) clientPromise=import('https://esm.sh/@supabase/supabase-js@2.49.1').then(({createClient})=>{client=createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});client.auth.onAuthStateChange(event=>{if(event==='PASSWORD_RECOVERY'){window.__FUTSAL_RECOVERY_FLOW__=true;window.dispatchEvent(new Event('futsal-password-recovery'));}});return client;}).catch(error=>{clientPromise=null;throw new Error(`Não foi possível carregar o cliente Supabase: ${error.message}`);});
  return clientPromise;
}
let profile = null;
let channel = null;
let lastRemote = { athletes: [], attendance: [] };
let onRemoteChange = null;
const clone = value => JSON.parse(JSON.stringify(value));
const mapAthlete = a => ({ id:a.id, name:a.name, birth:a.birth||'', gender:a.gender, category:a.category, guardian:a.guardian||'', phone:a.phone||'', position:a.position||'', strengths:a.strengths||'', difficulties:a.difficulties||'', support:a.support||'', notes:a.notes||'', status:a.status||'Ativo', created:Number(a.created_at_ms)||Date.now(), updated:Number(a.updated_at_ms)||Date.now() });
const mapSession = r => ({ id:r.id, date:r.training_date, category:r.category, marks:r.marks||[], created:Number(r.created_at_ms)||Date.now() });

async function fetchAllRows(c,table,orderColumn){
  const rows=[];let start=0;const pageSize=1000;
  while(true){const {data,error}=await c.from(table).select('*').order(orderColumn,{ascending:table==='athletes'}).range(start,start+pageSize-1);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<pageSize)break;start+=pageSize;}
  return rows;
}

export function cloudConfigured(){return CLOUD_ENABLED;}
export function getCloudClient(){return client;}
export function getProfile(){return profile;}
export async function getSession(){const c=await ensureClient();const {data,error}=await c.auth.getSession();if(error)throw error;return data.session;}
export async function signIn(email,password){const c=await ensureClient();if(!c)throw new Error('Configure a URL e a chave pública do Supabase em src/config.js.');const {data,error}=await c.auth.signInWithPassword({email,password});if(error)throw error;return data.session;}
export async function signOut(){const c=await ensureClient();if(channel){await c.removeChannel(channel);channel=null;}const {error}=await c.auth.signOut();if(error)throw error;profile=null;lastRemote={athletes:[],attendance:[]};}
export async function updatePassword(password){const c=await ensureClient();const {error}=await c.auth.updateUser({password});if(error)throw error;}
export async function sendPasswordReset(email){const c=await ensureClient();if(!c)throw new Error('Configure o Supabase primeiro.');const {error}=await c.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw error;}
export async function loadCloudDatabase(user,onChange){const c=await ensureClient();if(!c)throw new Error('Supabase não configurado.');
  const {data:p,error:pe}=await c.from('profiles').select('id,org_id,full_name,role,active').eq('id',user.id).single();
  if(pe)throw new Error(pe.code==='PGRST116'?'Seu usuário ainda não foi vinculado a uma organização. Peça ao administrador para concluir a configuração.':pe.message);
  if(!p.active)throw new Error('Este usuário está desativado. Procure o administrador.');profile=p;
  const [ar,sr]=await Promise.all([fetchAllRows(c,'athletes','name'),fetchAllRows(c,'attendance_sessions','training_date')]);
  const db={schemaVersion:2,athletes:ar.map(mapAthlete),attendance:sr.map(mapSession),updatedAt:new Date().toISOString()};
  lastRemote=clone(db);onRemoteChange=onChange;
  if(channel)await c.removeChannel(channel);
  channel=c.channel(`org-${p.org_id}-live`).on('postgres_changes',{event:'*',schema:'public',table:'athletes',filter:`org_id=eq.${p.org_id}`},()=>scheduleReload())
    .on('postgres_changes',{event:'*',schema:'public',table:'attendance_sessions',filter:`org_id=eq.${p.org_id}`},()=>scheduleReload()).subscribe();
  return db;
}
let reloadTimer=null;
function scheduleReload(){clearTimeout(reloadTimer);reloadTimer=setTimeout(async()=>{try{const c=await ensureClient();const [ar,sr]=await Promise.all([fetchAllRows(c,'athletes','name'),fetchAllRows(c,'attendance_sessions','training_date')]);const db={schemaVersion:2,athletes:ar.map(mapAthlete),attendance:sr.map(mapSession),updatedAt:new Date().toISOString()};lastRemote=clone(db);onRemoteChange?.(db);}catch(e){console.error('Falha na atualização em tempo real:',e);}},250);}
export async function syncCloudDatabase(nextDb){const c=await ensureClient();if(!c||!profile)throw new Error('Sessão não autenticada.');const org_id=profile.org_id;const prev=lastRemote;
  const oldA=new Map(prev.athletes.map(x=>[x.id,x]));const newA=new Map(nextDb.athletes.map(x=>[x.id,x]));
  const changedA=[...newA.values()].filter(x=>JSON.stringify(x)!==JSON.stringify(oldA.get(x.id))).map(a=>({id:a.id,org_id,name:a.name,birth:a.birth||null,gender:a.gender,category:a.category,guardian:a.guardian,phone:a.phone,position:a.position,strengths:a.strengths,difficulties:a.difficulties,support:a.support,notes:a.notes,status:a.status,created_at_ms:a.created,updated_at_ms:a.updated}));
  if(changedA.length){const {error}=await c.from('athletes').upsert(changedA,{onConflict:'id'});if(error)throw error;}
  const removedA=[...oldA.keys()].filter(id=>!newA.has(id));
  if(removedA.length){const {error}=await c.from('athletes').delete().in('id',removedA);if(error)throw error;}
  const oldS=new Map(prev.attendance.map(x=>[x.id,x]));const newS=new Map(nextDb.attendance.map(x=>[x.id,x]));
  const changedS=[...newS.values()].filter(x=>JSON.stringify(x)!==JSON.stringify(oldS.get(x.id))).map(r=>({id:r.id,org_id,training_date:r.date,category:r.category,marks:r.marks,created_at_ms:r.created}));
  if(changedS.length){const {error}=await c.from('attendance_sessions').upsert(changedS,{onConflict:'id'});if(error)throw error;}
  const removedS=[...oldS.keys()].filter(id=>!newS.has(id));if(removedS.length){const {error}=await c.from('attendance_sessions').delete().in('id',removedS);if(error)throw error;}
  lastRemote=clone(nextDb);
}
