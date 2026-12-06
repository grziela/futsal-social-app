from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sql=(ROOT/'supabase/schema.sql').read_text()
cloud=(ROOT/'src/cloud.js').read_text()
app=(ROOT/'src/app.js').read_text()
checks={
 'RLS enabled for profiles, athletes and attendance':'alter table public.profiles enable row level security' in sql and 'alter table public.athletes enable row level security' in sql and 'alter table public.attendance_sessions enable row level security' in sql,
 'organization membership helper':'is_org_member' in sql and 'is_org_admin' in sql,
 'coach cannot delete athletes':'athletes delete admin' in sql,
 'coach cannot delete attendance':'attendance delete admin' in sql,
 'Realtime publication enabled':'supabase_realtime' in sql,
 'Realtime listeners for both data tables':"table:'athletes'" in cloud and "table:'attendance_sessions'" in cloud,
 'No service role key in frontend':'SUPABASE_SERVICE_ROLE_KEY' not in (ROOT/'src/config.js').read_text() and 'eyJ' not in (ROOT/'src/config.js').read_text(),
 'Admin-only delete and backup UI':"profile.role==='admin'" in app and "backupImport').classList.toggle('hidden',!admin)" in app,
 'Production authentication gate':'if(!cloudConfigured())' in app and "authScreen').classList.add('hidden')" in app,
}
for label,ok in checks.items(): print(('PASS' if ok else 'FAIL')+' '+label)
if not all(checks.values()): raise SystemExit(1)
