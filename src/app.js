import { loadDatabase, saveDatabase, importDatabase, exportDatabase, clearLocalDatabase } from './storage.js';
import { cloudConfigured, getCloudClient, getSession, getProfile, signIn, signOut, sendPasswordReset, updatePassword, loadCloudDatabase, syncCloudDatabase } from './cloud.js';

const CATEGORIES = ['Sub-10','Sub-12','Sub-14','Sub-16','Sub-18','Adulto'];
const TEST_MODE = false; // Ativado somente por substituição temporária no harness automatizado.
const $ = (id) => document.getElementById(id);
const state = { db: loadDatabase(), persistedDb: null, attendanceDraft: new Map(), currentAthleteId: null, confirmCallback: null, syncing:false, realtimeReady:false };
const createAppId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
const fields = ['name','birth','gender','category','guardian','phone','position','strengths','difficulties','support','notes','status'];
const fieldIds = { name:'athleteName', birth:'athleteBirth', gender:'athleteGender', category:'athleteCategory', guardian:'athleteGuardian', phone:'athletePhone', position:'athletePosition', strengths:'athleteStrengths', difficulties:'athleteDifficulties', support:'athleteSupport', notes:'athleteNotes', status:'athleteStatus' };
const esc = (value='') => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const categoryKey = (category, gender) => `${category} ${gender}`;
const dateBR = (value) => { if (!value) return '—'; const [y,m,d] = value.split('-'); return `${d}/${m}/${y}`; };
const initials = (name='') => name.trim().split(/\s+/).slice(0,2).map(p=>p[0]||'').join('').toUpperCase() || 'FS';
const todayISO = () => { const d = new Date(); const local = new Date(d.getTime()-d.getTimezoneOffset()*60000); return local.toISOString().slice(0,10); };
function toast(message, type='success') { const el=document.createElement('div'); el.className=`toast ${type==='error'?'error':''}`; el.textContent=message; $('toastRegion').append(el); setTimeout(()=>el.remove(),3600); }
async function persist() { const next={...state.db,updatedAt:new Date().toISOString()}; if(TEST_MODE){state.db=saveDatabase(state.db);refreshAll();return;} await syncCloudDatabase(next); state.db=next; state.persistedDb=JSON.parse(JSON.stringify(next)); refreshAll(); $('syncStatus').textContent='Sincronizado em tempo real'; $('storageMode').textContent='Banco de dados online'; }
function setView(name) {
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${name}`));
  document.querySelectorAll('.nav-link[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
  const titles={inicio:'Visão geral',atletas:'Atletas',categorias:'Categorias',frequencia:'Frequência',relatorios:'Relatórios',configuracoes:'Dados e configurações'};
  $('pageTitle').textContent=titles[name]||'Visão geral'; $('breadcrumb').textContent=name==='inicio'?'PAINEL DE CONTROLE':titles[name].toUpperCase();
  closeSidebar(); if(name==='atletas') renderAthletes(); if(name==='frequencia') renderAttendance(); if(name==='relatorios') renderReports();
}
function openSidebar(){ $('sidebar').classList.add('open'); $('sidebarScrim').classList.add('show'); }
function closeSidebar(){ $('sidebar').classList.remove('open'); $('sidebarScrim').classList.remove('show'); }
function fillCategorySelects() {
  const opts=CATEGORIES.map(c=>`<option value="${c}">${c}</option>`).join('');
  $('athleteCategory').innerHTML=opts; $('attendanceCategory').innerHTML=CATEGORIES.flatMap(c=>['Masculino','Feminino'].map(g=>`<option value="${esc(categoryKey(c,g))}">${c} ${g}</option>`)).join('');
  $('athleteCategoryFilter').innerHTML='<option value="">Todas as categorias</option>'+CATEGORIES.map(c=>`<option>${c}</option>`).join('');
}
function categoryCounts() { return CATEGORIES.flatMap(c=>['Masculino','Feminino'].map(g=>({category:c,gender:g,count:state.db.athletes.filter(a=>a.category===c&&a.gender===g&&a.status==='Ativo').length}))); }
function renderDashboard() {
  const athletes=state.db.athletes; const active=athletes.filter(a=>a.status==='Ativo'); const groups=new Set(active.map(a=>categoryKey(a.category,a.gender)));
  $('statAthletes').textContent=athletes.length; $('statAthletesHint').textContent=athletes.length===1?'1 cadastro realizado':`${athletes.length} cadastros realizados`;
  $('statCategories').textContent=groups.size; $('statTrainings').textContent=state.db.attendance.length; $('statActive').textContent=active.length;
  const counts=categoryCounts(); const max=Math.max(1,...counts.map(x=>x.count));
  $('categoryOverview').innerHTML=counts.map(x=>`<div class="bar-row"><span class="bar-label">${x.category} ${x.gender==='Feminino'?'Fem.':'Masc.'}</span><div class="bar-track"><div class="bar-fill" style="width:${x.count/max*100}%"></div></div><span class="bar-value">${x.count}</span></div>`).join('');
  const recent=[...athletes].sort((a,b)=>b.created-a.created).slice(0,5);
  $('recentAthletes').innerHTML=recent.length?recent.map(a=>`<div class="recent-item"><span class="avatar">${esc(initials(a.name))}</span><div><strong>${esc(a.name)}</strong><small>${esc(categoryKey(a.category,a.gender))}</small></div><span class="recent-date">${dateBR(todayISO())===dateBR(new Date(a.created).toISOString().slice(0,10))?'Hoje':dateBR(new Date(a.created).toISOString().slice(0,10))}</span></div>`).join(''):'<div class="empty-state">Os atletas cadastrados aparecerão aqui.</div>';
}
function filteredAthletes() {
  const q=$('athleteSearch').value.trim().toLocaleLowerCase('pt-BR'),cat=$('athleteCategoryFilter').value,gender=$('athleteGenderFilter').value,status=$('athleteStatusFilter').value;
  return state.db.athletes.filter(a=>a.name.toLocaleLowerCase('pt-BR').includes(q)&&(!cat||a.category===cat)&&(!gender||a.gender===gender)&&(!status||a.status===status)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
function renderAthletes() {
  const list=filteredAthletes();
  $('athleteTable').innerHTML=list.map(a=>`<tr><td><div class="athlete-cell"><span class="mini-avatar">${esc(initials(a.name))}</span><span><strong>${esc(a.name)}</strong><small>${a.birth?`Nasc. ${dateBR(a.birth)}`:'Nascimento não informado'}</small></span></div></td><td>${esc(categoryKey(a.category,a.gender))}</td><td>${esc(a.position||'—')}</td><td><span class="pill ${a.status==='Ativo'?'active':'inactive'}">${esc(a.status)}</span></td><td><div class="row-actions"><button class="small-action" data-detail="${esc(a.id)}">Ver ficha</button><button class="small-action" data-edit="${esc(a.id)}" aria-label="Editar ${esc(a.name)}">Editar</button></div></td></tr>`).join('');
  $('mobileAthleteList').innerHTML=list.map(a=>`<div class="mobile-athlete-card"><span class="mini-avatar">${esc(initials(a.name))}</span><div><strong>${esc(a.name)}</strong><small>${esc(categoryKey(a.category,a.gender))} · ${esc(a.position||'Posição não informada')}</small><small><span class="pill ${a.status==='Ativo'?'active':'inactive'}">${esc(a.status)}</span></small></div><button class="small-action" data-detail="${esc(a.id)}">Abrir</button></div>`).join('');
  $('athleteCount').textContent=`Exibindo ${list.length} de ${state.db.athletes.length} atletas`;
  document.querySelectorAll('[data-detail]').forEach(b=>b.addEventListener('click',()=>showDetail(b.dataset.detail)));
  document.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>openAthleteForm(b.dataset.edit)));
}
function renderCategories() {
  $('categoryGrid').innerHTML=CATEGORIES.map(c=>{const m=state.db.athletes.filter(a=>a.category===c&&a.gender==='Masculino'&&a.status==='Ativo').length;const f=state.db.athletes.filter(a=>a.category===c&&a.gender==='Feminino'&&a.status==='Ativo').length;return `<button class="category-card" data-category="${c}"><div class="category-card-top"><h3>${c}</h3><span class="category-symbol">⚑</span></div><div class="category-count">${m+f}</div><small>atletas ativos nesta categoria</small><div class="category-split"><span>${m} masculino(s)</span><span>${f} feminino(s)</span></div></button>`;}).join('');
  document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{setView('atletas');$('athleteCategoryFilter').value=b.dataset.category;renderAthletes();}));
}
function rosterForSelected() { const [category,gender]= $('attendanceCategory').value.split(/ (?=Masculino|Feminino$)/); return state.db.athletes.filter(a=>a.category===category&&a.gender===gender&&a.status==='Ativo').sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')); }
function findAttendanceRecord() { return state.db.attendance.find(r=>r.date===$('attendanceDate').value&&r.category===$('attendanceCategory').value); }
function renderAttendance(preserveDraft=false) {
  const roster=rosterForSelected(); const existing=findAttendanceRecord(); if(!preserveDraft) state.attendanceDraft=new Map((existing?.marks||[]).map(m=>[m.id,m.status]));
  $('attendanceRosterCount').textContent=`${roster.length} atleta(s)`;
  $('attendanceRoster').innerHTML=roster.length?roster.map(a=>{const value=state.attendanceDraft.get(a.id)||'Presente';return `<div class="attendance-row"><div class="attendance-person"><span class="mini-avatar">${esc(initials(a.name))}</span><span><strong>${esc(a.name)}</strong><small>${esc(a.position||'Atleta')}</small></span></div><div class="attendance-options" role="group" aria-label="Frequência de ${esc(a.name)}"><label><input type="radio" name="mark-${esc(a.id)}" value="Presente" data-mark="${esc(a.id)}" ${value==='Presente'?'checked':''}><span class="present">Presente</span></label><label><input type="radio" name="mark-${esc(a.id)}" value="Falta" data-mark="${esc(a.id)}" ${value==='Falta'?'checked':''}><span class="absent">Falta</span></label><label><input type="radio" name="mark-${esc(a.id)}" value="Justificada" data-mark="${esc(a.id)}" ${value==='Justificada'?'checked':''}><span class="justified">Justificada</span></label></div></div>`;}).join(''):'<div class="empty-state">Nenhum atleta ativo nesta categoria. Cadastre ou reative atletas para registrar a frequência.</div>';
  document.querySelectorAll('[data-mark]').forEach(input=>input.addEventListener('change',()=>state.attendanceDraft.set(input.dataset.mark,input.value)));
  $('attendanceFeedback').textContent=existing?'Já existe um registro para esta data. Ao salvar, ele será atualizado.':'';
  renderAttendanceHistory();
}
function renderAttendanceHistory() {
  const records=[...state.db.attendance].sort((a,b)=>b.date.localeCompare(a.date)||b.created-a.created).slice(0,10);
  $('attendanceHistory').innerHTML=records.length?records.map(r=>{const p=r.marks.filter(m=>m.status==='Presente').length;const f=r.marks.filter(m=>m.status==='Falta').length;const j=r.marks.filter(m=>m.status==='Justificada').length;return `<div class="history-entry"><div class="history-top"><strong>${esc(r.category)}</strong><time>${dateBR(r.date)}</time></div><div class="history-meta">${r.marks.length} atleta(s) registrados</div><div class="history-counts"><span>✓ ${p} presentes</span><span>× ${f} faltas</span><span>! ${j} justificadas</span></div></div>`;}).join(''):'<div class="empty-state">Os registros salvos aparecerão aqui.</div>';
}
function renderReports() {
  const marks=state.db.attendance.flatMap(r=>r.marks); const present=marks.filter(m=>m.status==='Presente').length; const absent=marks.filter(m=>m.status!=='Presente').length;
  $('reportPresent').textContent=present; $('reportAbsent').textContent=absent; $('reportRate').textContent=marks.length?`${Math.round(present/marks.length*100)}%`:'—';
  $('reportTable').innerHTML=CATEGORIES.flatMap(c=>['Masculino','Feminino'].map(g=>{const key=categoryKey(c,g);const athletes=state.db.athletes.filter(a=>a.category===c&&a.gender===g&&a.status==='Ativo').length;const recs=state.db.attendance.filter(r=>r.category===key);const all=recs.flatMap(r=>r.marks);const p=all.filter(m=>m.status==='Presente').length;const f=all.filter(m=>m.status!=='Presente').length;const rate=all.length?`${Math.round(p/all.length*100)}%`:'—';return `<tr><td>${esc(key)}</td><td>${athletes}</td><td>${recs.length}</td><td>${p}</td><td>${f}</td><td>${rate}</td></tr>`;})).join('');
}
function refreshAll() { renderDashboard(); renderAthletes(); renderCategories(); renderAttendance(); renderReports(); $('lastSaved').textContent=state.db.updatedAt?new Date(state.db.updatedAt).toLocaleString('pt-BR'):'Ainda não registrado'; }
function openAthleteForm(id=null) {
  const form=$('athleteForm'); form.reset(); $('athleteFormError').textContent=''; $('athleteId').value=id||''; $('athleteModalTitle').textContent=id?'Editar atleta':'Cadastrar atleta';
  const athlete=id?state.db.athletes.find(a=>a.id===id):null;
  if(id&&!athlete){toast('Atleta não encontrado.','error');return;}
  if(athlete) fields.forEach(k=>{if(fieldIds[k])$(fieldIds[k]).value=athlete[k]??'';});
  $('athleteModal').showModal(); setTimeout(()=>$('athleteName').focus(),50);
}
function getFormAthlete() { const data={}; fields.forEach(k=>{data[k]=fieldIds[k]?$(fieldIds[k]).value.trim():'';});return data; }
async function submitAthlete(event) {
  event.preventDefault(); const data=getFormAthlete(); const error=$('athleteFormError');
  if(data.name.length<3){error.textContent='Informe o nome completo do atleta (mínimo de 3 caracteres).';$('athleteName').focus();return;}
  if(!['Masculino','Feminino'].includes(data.gender)||!CATEGORIES.includes(data.category)){error.textContent='Selecione a equipe e a categoria do atleta.';return;}
  if(data.birth){const birth=new Date(`${data.birth}T12:00:00`);if(Number.isNaN(birth.getTime())||birth>new Date()){error.textContent='A data de nascimento não pode ser futura.';$('athleteBirth').focus();return;}}
  const id=$('athleteId').value;const old=id?state.db.athletes.find(a=>a.id===id):null;
  const athlete={...data,id:id||createAppId(),created:old?.created||Date.now(),updated:Date.now()};
  if(old)state.db.athletes=state.db.athletes.map(a=>a.id===id?athlete:a);else state.db.athletes.push(athlete);
  try{await persist();$('athleteModal').close();toast(old?'Cadastro atualizado com sucesso.':'Atleta cadastrado com sucesso.');}catch(e){error.textContent=`Não foi possível sincronizar: ${e.message}`;toast('Falha ao salvar no servidor. Confira sua conexão.','error');}
}
function showDetail(id) {
  const a=state.db.athletes.find(x=>x.id===id);if(!a)return;state.currentAthleteId=id;
  const item=(label,value,full=false)=>`<div class="detail-field ${full?'full':''}"><small>${label}</small><p>${value?esc(value):'Não informado'}</p></div>`;
  $('detailName').textContent=a.name;
  $('detailBody').innerHTML=`<div class="detail-hero"><span class="detail-avatar">${esc(initials(a.name))}</span><div><h3>${esc(a.name)}</h3><p>${esc(categoryKey(a.category,a.gender))} · <span class="pill ${a.status==='Ativo'?'active':'inactive'}">${esc(a.status)}</span></p></div></div><div class="detail-grid">${item('Data de nascimento',dateBR(a.birth))}${item('Posição',a.position)}${item('Responsável',a.guardian)}${item('Telefone',a.phone)}${item('Habilidades observadas',a.strengths,true)}${item('Dificuldades observadas',a.difficulties,true)}${item('Estratégias de apoio',a.support,true)}${item('Observações gerais',a.notes,true)}</div>`;
  $('detailModal').showModal();
}
function askConfirm(title,message,callback,button='Confirmar') { $('confirmTitle').textContent=title;$('confirmMessage').textContent=message;$('confirmAction').textContent=button;state.confirmCallback=callback;$('confirmModal').showModal(); }
function deleteCurrentAthlete() {
  const id=state.currentAthleteId,a=state.db.athletes.find(x=>x.id===id);if(!a)return;
  askConfirm('Excluir atleta?',`Deseja realmente excluir ${a.name}? As marcações de frequência desse atleta também serão removidas.`,async()=>{
    state.db.athletes=state.db.athletes.filter(x=>x.id!==id);
    state.db.attendance=state.db.attendance.map(r=>({...r,marks:r.marks.filter(m=>m.id!==id)})).filter(r=>r.marks.length);
    try{await persist();$('detailModal').close();toast('Cadastro excluído.');}catch(e){toast(`Não foi possível excluir: ${e.message}`,'error');}
  },'Excluir atleta');
}
async function saveAttendance() {
  const date=$('attendanceDate').value,category=$('attendanceCategory').value,roster=rosterForSelected();
  if(!date){toast('Selecione a data do treinamento.','error');return;}
  if(date>todayISO()){toast('A data do treinamento não pode estar no futuro.','error');return;}
  if(!roster.length){toast('Não há atletas ativos nesta categoria.','error');return;}
  const marks=roster.map(a=>({id:a.id,status:state.attendanceDraft.get(a.id)||'Presente'}));
  const existing=state.db.attendance.find(r=>r.date===date&&r.category===category);
  if(existing){existing.marks=marks;existing.created=Date.now();}else state.db.attendance.push({id:createAppId(),date,category,marks,created:Date.now()});
  try{await persist();$('attendanceFeedback').textContent='Frequência salva e sincronizada.';toast('Frequência salva com sucesso.');}catch(e){toast(`Falha ao sincronizar: ${e.message}`,'error');}
}
function downloadFile(filename,content,type) { const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000); }
function exportBackup() { downloadFile(`backup-futsal-social-${todayISO()}.json`,JSON.stringify(exportDatabase(state.db),null,2),'application/json');toast('Backup exportado. Guarde o arquivo em local seguro.'); }
async function importBackup(file) {
  if(!file)return;try{if(file.size>15*1024*1024)throw new Error('O arquivo é muito grande (limite de 15 MB).');const parsed=JSON.parse(await file.text());askConfirm('Restaurar backup?',`O backup contém ${parsed.athletes?.length??0} atleta(s) e ${parsed.attendance?.length??0} registro(s). Os dados atuais serão substituídos na organização.`,async()=>{try{const previous=state.db;state.db=importDatabase(parsed);state.persistedDb=previous;await persist();toast('Backup importado e sincronizado.');}catch(e){toast(e.message,'error');}},'Restaurar dados');}catch(e){toast(e instanceof SyntaxError?'O arquivo não contém um JSON válido.':e.message,'error');}}
function exportCSV() { const rows=[['Nome','Nascimento','Equipe','Categoria','Posição','Situação','Responsável','Telefone'],...state.db.athletes.map(a=>[a.name,a.birth,a.gender,a.category,a.position,a.status,a.guardian,a.phone])];const csv='\uFEFF'+rows.map(row=>row.map(v=>{let value=String(v??'');if(/^[=+@\-\t\r]/.test(value))value="'"+value;return `"${value.replace(/"/g,'""')}"`;}).join(';')).join('\r\n');downloadFile(`atletas-futsal-social-${todayISO()}.csv`,csv,'text/csv;charset=utf-8');toast('Planilha CSV exportada.');}
function setAuthenticatedUI(user,profile){
  $('authScreen').classList.add('hidden');$('appShell').classList.remove('hidden');
  $('userRole').textContent=profile.role==='admin'?'ADMINISTRADOR':'TREINADOR';
  $('syncStatus').textContent='Conectado · sincronização ativa';
  const admin=profile.role==='admin';
  $('deleteAthlete').classList.toggle('hidden',!admin);
  $('backupImport').classList.toggle('hidden',!admin);
  $('backupExport').classList.toggle('hidden',!admin);
  $('storageMode').textContent='Banco de dados online';
  $('sidebar').querySelector('.sidebar-note small').textContent='Sincronização em tempo real';
}
function showAuthError(message){$('loginError').textContent=message;}
async function startAuthenticatedSession(session){
  $('loginError').textContent='';$('loginSubmit').disabled=true;$('loginSubmit').textContent='Carregando dados…';
  try{
    const localBeforeLogin=JSON.parse(JSON.stringify(state.db));
    const remote=await loadCloudDatabase(session.user,(db)=>{state.db=db;state.persistedDb=JSON.parse(JSON.stringify(db));refreshAll();$('syncStatus').textContent='Atualizado em tempo real';});
    if(remote.athletes.length===0&&remote.attendance.length===0&&(localBeforeLogin.athletes.length||localBeforeLogin.attendance.length)){
      const migrate=confirm(`Encontramos ${localBeforeLogin.athletes.length} atleta(s) e ${localBeforeLogin.attendance.length} frequência(s) salvos neste navegador. Deseja importar esses dados para a organização online agora?`);
      if(migrate){state.db=localBeforeLogin;await syncCloudDatabase(localBeforeLogin);clearLocalDatabase();}
      else state.db=remote;
    }else state.db=remote;
    state.persistedDb=JSON.parse(JSON.stringify(state.db));refreshAll();setAuthenticatedUI(session.user,getProfile());
    if(getProfile().role!=='admin'){$('deleteAthlete').classList.add('hidden');$('backupImport').classList.add('hidden');$('backupExport').classList.add('hidden');}
  }catch(error){await getCloudClient().auth.signOut();showAuthError(error.message||'Não foi possível carregar a organização.');$('authScreen').classList.remove('hidden');$('appShell').classList.add('hidden');}
  finally{$('loginSubmit').disabled=false;$('loginSubmit').textContent='Entrar';}
}
async function initAuth(){
  if(TEST_MODE){$('authScreen').classList.add('hidden');$('appShell').classList.remove('hidden');$('userRole').textContent='ADMINISTRADOR (TESTE)';$('syncStatus').textContent='Ambiente de testes local';$('storageMode').textContent='Armazenamento de teste';return;}
  if(!cloudConfigured()){$('authSetup').classList.remove('hidden');$('loginForm').classList.add('hidden');$('resetPassword').classList.add('hidden');$('authMessage').textContent='Conecte o projeto ao Supabase para habilitar contas, permissões e sincronização.';return;}
  window.addEventListener('futsal-password-recovery',()=>{$('appShell').classList.add('hidden');$('authScreen').classList.remove('hidden');$('loginForm').classList.add('hidden');$('resetPassword').classList.add('hidden');$('recoveryForm').classList.remove('hidden');$('authTitle').textContent='Defina uma nova senha';$('authMessage').textContent='Escolha uma senha nova para sua conta.';});
  $('recoveryForm').addEventListener('submit',async e=>{e.preventDefault();const password=$('newPassword').value;if(password.length<8){$('recoveryError').textContent='A senha precisa ter pelo menos 8 caracteres.';return;}if(password!==$('confirmPassword').value){$('recoveryError').textContent='As senhas não coincidem.';return;}$('recoverySubmit').disabled=true;try{await updatePassword(password);await signOut();$('recoveryForm').classList.add('hidden');$('loginForm').classList.remove('hidden');$('resetPassword').classList.remove('hidden');$('authTitle').textContent='Senha atualizada';$('authMessage').textContent='Entre novamente usando sua nova senha.';$('recoveryError').textContent='Senha alterada com sucesso.';}catch(error){$('recoveryError').textContent=error.message;}finally{$('recoverySubmit').disabled=false;}});
  $('loginForm').addEventListener('submit',async e=>{e.preventDefault();showAuthError('');$('loginSubmit').disabled=true;$('loginSubmit').textContent='Verificando…';try{const session=await signIn($('loginEmail').value.trim(),$('loginPassword').value);await startAuthenticatedSession(session);}catch(error){showAuthError(error.message==='Invalid login credentials'?'E-mail ou senha incorretos.':error.message);$('loginSubmit').disabled=false;$('loginSubmit').textContent='Entrar';}});
  $('resetPassword').addEventListener('click',async()=>{const email=$('loginEmail').value.trim();if(!email){showAuthError('Informe seu e-mail para receber o link de redefinição.');return;}try{await sendPasswordReset(email);showAuthError('Enviamos um link de redefinição para seu e-mail.');}catch(e){showAuthError(e.message);}});
  $('logoutButton').addEventListener('click',async()=>{try{await signOut();$('appShell').classList.add('hidden');$('authScreen').classList.remove('hidden');$('loginPassword').value='';$('loginError').textContent='Você saiu da sua conta.';}catch(e){toast(e.message,'error');}});
  try{const session=await getSession();if(session&&!window.__FUTSAL_RECOVERY_FLOW__)await startAuthenticatedSession(session);}catch(e){showAuthError(e.message);}
}
function init() {
  fillCategorySelects(); $('todayLabel').textContent=new Date().toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'long'}); $('attendanceDate').value=todayISO();
  document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
  document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.go)));
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
  $('menuToggle').addEventListener('click',openSidebar);$('sidebarScrim').addEventListener('click',closeSidebar);
  ['quickAdd','quickAddCard','addAthlete'].forEach(id=>$(id).addEventListener('click',()=>openAthleteForm()));
  $('athleteForm').addEventListener('submit',submitAthlete);$('editAthlete').addEventListener('click',()=>{$('detailModal').close();openAthleteForm(state.currentAthleteId);});$('deleteAthlete').addEventListener('click',deleteCurrentAthlete);
  ['athleteSearch','athleteCategoryFilter','athleteGenderFilter','athleteStatusFilter'].forEach(id=>$(id).addEventListener(id==='athleteSearch'?'input':'change',renderAthletes));
  $('attendanceCategory').value='Sub-10 Masculino';$('attendanceCategory').addEventListener('change',renderAttendance);$('attendanceDate').addEventListener('change',renderAttendance);$('saveAttendance').addEventListener('click',saveAttendance);
  $('markAllPresent').addEventListener('click',()=>{rosterForSelected().forEach(a=>state.attendanceDraft.set(a.id,'Presente'));renderAttendanceKeepDraft();});
  $('markAllAbsent').addEventListener('click',()=>{rosterForSelected().forEach(a=>state.attendanceDraft.set(a.id,'Falta'));renderAttendanceKeepDraft();});
  $('confirmAction').addEventListener('click',()=>{const callback=state.confirmCallback;state.confirmCallback=null;$('confirmModal').close();if(callback)callback();});
  $('backupExport').addEventListener('click',exportBackup);$('exportCsv').addEventListener('click',exportCSV);$('backupImport').addEventListener('click',()=>$('backupFile').click());$('backupFile').addEventListener('change',async e=>{await importBackup(e.target.files[0]);e.target.value='';});
  refreshAll();
  initAuth();
  if('serviceWorker' in navigator && location.protocol!=='file:') navigator.serviceWorker.register('./sw.js').catch(err=>console.warn('Service worker indisponível:',err));
}
function renderAttendanceKeepDraft(){renderAttendance(true);}
init();
