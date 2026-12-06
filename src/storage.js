const STORAGE_KEY = 'futsal_social_app_v2';
const LEGACY_KEY = 'futsal_social_v1';
const emptyDB = () => ({ schemaVersion: 2, athletes: [], attendance: [], updatedAt: null });
const createId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

function normalizeAthlete(a) {
  return {
    id: String(a.id || createId()), name: String(a.name || '').trim(), birth: String(a.birth || ''),
    gender: a.gender === 'Feminino' ? 'Feminino' : 'Masculino', category: String(a.category || 'Sub-10'),
    guardian: String(a.guardian || ''), phone: String(a.phone || ''), position: String(a.position || ''),
    strengths: String(a.strengths || ''), difficulties: String(a.difficulties || ''), support: String(a.support || ''),
    notes: String(a.notes || ''), status: a.status === 'Inativo' ? 'Inativo' : 'Ativo', created: Number(a.created) || Date.now(), updated: Number(a.updated) || Date.now()
  };
}
function normalizeAttendance(r) {
  const valid = new Set(['Presente', 'Falta', 'Justificada']);
  return { id: String(r.id || createId()), date: String(r.date || ''), category: String(r.category || ''),
    marks: Array.isArray(r.marks) ? r.marks.filter(m => m && m.id).map(m => ({ id: String(m.id), status: valid.has(m.status) ? m.status : 'Presente' })) : [], created: Number(r.created) || Date.now() };
}
export function validateBackup(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('O arquivo não contém um objeto de backup válido.');
  if (!Array.isArray(data.athletes) || !Array.isArray(data.attendance)) throw new Error('O backup precisa conter as listas de atletas e frequências.');
  if (data.athletes.length > 10000 || data.attendance.length > 50000) throw new Error('O backup excede o limite de registros aceito.');
  const ids = new Set();
  const validCategories = new Set(['Sub-10','Sub-12','Sub-14','Sub-16','Sub-18','Adulto']);
  for (const a of data.athletes) {
    if (!a || typeof a !== 'object' || !String(a.name || '').trim() || !['Masculino','Feminino'].includes(a.gender) || !validCategories.has(a.category)) throw new Error('Há um cadastro de atleta inválido no backup.');
    const id = String(a.id || ''); if (!id || ids.has(id)) throw new Error('O backup contém identificadores de atletas ausentes ou duplicados.'); ids.add(id);
  }
  const attendanceKeys = new Set();
  for (const r of data.attendance) {
    const parsedDate = typeof r?.date === 'string' ? new Date(`${r.date}T12:00:00`) : new Date(NaN);
    if (!r || typeof r !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0,10) !== r.date || !Array.isArray(r.marks)) throw new Error('Há um registro de frequência inválido no backup.');
    if (typeof r.category !== 'string' || !/^(Sub-(?:10|12|14|16|18)|Adulto) (Masculino|Feminino)$/.test(r.category)) throw new Error('O backup contém uma categoria de frequência inválida.');
    const recordKey = `${r.date}|${r.category}`;
    if (attendanceKeys.has(recordKey)) throw new Error('O backup contém registros duplicados para a mesma data e categoria.');
    attendanceKeys.add(recordKey);
    const markedIds = new Set();
    for (const mark of r.marks) {
      const athlete = data.athletes.find(a => String(a.id) === String(mark?.id));
      if (!athlete || !['Presente','Falta','Justificada'].includes(mark.status) || markedIds.has(String(mark.id))) throw new Error('A frequência contém atletas inexistentes, duplicados ou marcações inválidas.');
      markedIds.add(String(mark.id));
    }
  }
  return true;
}
export function loadDatabase() {
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    if (current) {
      const parsed = JSON.parse(current);
      if (!parsed || !Array.isArray(parsed.athletes) || !Array.isArray(parsed.attendance)) throw new Error('Dados locais inválidos.');
      return { schemaVersion: 2, athletes: parsed.athletes.map(normalizeAthlete), attendance: parsed.attendance.map(normalizeAttendance), updatedAt: parsed.updatedAt || null };
    }
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (Array.isArray(parsed.athletes) && Array.isArray(parsed.attendance)) {
        const migrated = { schemaVersion: 2, athletes: parsed.athletes.map(normalizeAthlete), attendance: parsed.attendance.map(normalizeAttendance), updatedAt: new Date().toISOString() };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated)); return migrated;
      }
    }
  } catch (error) { console.error('Falha ao carregar dados:', error); }
  return emptyDB();
}
export function saveDatabase(db) {
  const next = { ...db, schemaVersion: 2, updatedAt: new Date().toISOString() };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); return next; }
  catch (error) { if (error?.name === 'QuotaExceededError') throw new Error('O armazenamento deste navegador está cheio. Exporte um backup e libere espaço.'); throw new Error('Não foi possível salvar os dados neste navegador.'); }
}
export function importDatabase(data) {
  validateBackup(data);
  const next = { schemaVersion: 2, athletes: data.athletes.map(normalizeAthlete), attendance: data.attendance.map(normalizeAttendance), updatedAt: new Date().toISOString() };
  return saveDatabase(next);
}
export function exportDatabase(db) {
  return { app: 'Futsal Social - Gestão Esportiva', schemaVersion: 2, exportedAt: new Date().toISOString(), athletes: db.athletes, attendance: db.attendance };
}

export function clearLocalDatabase() { try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(LEGACY_KEY); } catch (error) { console.warn('Não foi possível limpar o cache local:', error); } }
