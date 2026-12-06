"""End-to-end smoke/regression tests for the Futsal Social static app."""
import os, subprocess, time, unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PORT = 4179

class FutsalSocialE2E(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.p = sync_playwright().start()
        cls.browser = cls.p.chromium.launch(headless=True, executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"), args=["--no-sandbox", "--disable-web-security", "--allow-file-access-from-files"])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close(); cls.p.stop()

    def setUp(self):
        self.context = self.browser.new_context(accept_downloads=True, viewport={"width": 1440, "height": 1000})
        self.page = self.context.new_page()
        self.errors = []
        self.page.set_default_timeout(3000)
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        css = (ROOT / "src/styles.css").read_text(encoding="utf-8")
        css = css.replace("@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@500;600;700;800&display=swap');", "")
        html = html.replace('<link rel="stylesheet" href="./src/styles.css" />', f'<style>{css}</style>')
        html = html.replace('<script type="module" src="./src/app.js"></script>', '')
        self.page.set_content(html, wait_until="load")
        self.page.evaluate("""() => { const values = new Map(); Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem:k=>values.has(k)?values.get(k):null, setItem:(k,v)=>values.set(k,String(v)), removeItem:k=>values.delete(k), clear:()=>values.clear() } }); }""")
        storage = (ROOT / "src/storage.js").read_text(encoding="utf-8").replace('export function ', 'function ')
        app = (ROOT / "src/app.js").read_text(encoding="utf-8").split('\n', 2)[2]
        app = app.replace('const TEST_MODE = false;', 'const TEST_MODE = true;')
        self.page.add_script_tag(content=storage + "\n" + app)

    def tearDown(self):
        self.assertEqual(self.errors, [], f"Browser JS errors: {self.errors}")
        self.context.close()

    def add_athlete(self, name="Ana Teste", gender="Feminino", category="Sub-10"):
        self.page.locator("#quickAdd").click()
        self.page.locator("#athleteName").fill(name)
        self.page.locator("#athleteGender").select_option(label=gender)
        self.page.locator("#athleteCategory").select_option(label=category)
        self.page.locator("#athleteGuardian").fill("Responsável Teste")
        self.page.locator("#athletePhone").fill("(33) 99999-0000")
        self.page.locator("#athleteForm button[type=submit]").click()
        self.page.locator("#athleteModal").wait_for(state="hidden")

    def test_dashboard_and_responsive_layout(self):
        self.assertEqual(self.page.locator("#pageTitle").inner_text(), "Visão geral")
        self.assertEqual(self.page.locator("#statAthletes").inner_text(), "0")
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.assertTrue(self.page.locator("#menuToggle").is_visible())
        self.page.locator("#menuToggle").click()
        self.assertTrue(self.page.locator("#sidebar").evaluate("e=>e.classList.contains('open')"))
        self.page.locator("#sidebarScrim").click(position={"x": 350, "y": 400})
        self.add_athlete("Atleta Mobile")
        self.page.locator("#menuToggle").click()
        self.page.locator('[data-view="atletas"]').click()
        self.assertTrue(self.page.locator("#mobileAthleteList").is_visible())
        self.assertFalse(self.page.locator("#athleteTableWrap").is_visible())
        self.page.locator("#mobileAthleteList [data-detail]").click()
        self.assertTrue(self.page.locator("#detailModal").is_visible())
        self.page.locator('[data-close="detailModal"]').first.click()
        self.assertLessEqual(self.page.evaluate("document.documentElement.scrollWidth"), 390)

    def test_athlete_crud_search_filter_and_safe_text(self):
        self.add_athlete('Ana <script>alert("x")</script>')
        self.assertEqual(self.page.locator("#statAthletes").inner_text(), "1")
        self.page.locator('[data-view="atletas"]').click()
        self.assertEqual(self.page.locator("#athleteTable tr").count(), 1)
        self.assertEqual(self.page.locator("#athleteTable script").count(), 0)
        self.page.locator("#athleteSearch").fill("não existe")
        self.assertEqual(self.page.locator("#athleteTable tr").count(), 0)
        self.page.locator("#athleteSearch").fill("Ana")
        self.page.locator("#athleteTable [data-detail]").click()
        self.assertTrue(self.page.locator("#detailModal").is_visible())
        self.page.locator("#editAthlete").click()
        self.page.locator("#athleteName").fill("Ana Atualizada")
        self.page.locator("#athleteForm button[type=submit]").click()
        self.assertEqual(self.page.locator("#athleteTable tr").count(), 1)
        self.assertIn("Ana Atualizada", self.page.locator("#athleteTable").inner_text())

    def test_form_validation_and_modal_close(self):
        self.page.locator("#quickAdd").click()
        self.page.locator("#athleteName").fill("AB")
        self.page.locator("#athleteForm button[type=submit]").click()
        self.assertIn("mínimo de 3", self.page.locator("#athleteFormError").inner_text())
        self.page.locator('[data-close="athleteModal"]').first.click()
        self.assertFalse(self.page.locator("#athleteModal").is_visible())

    def test_category_and_attendance_save_update_reports(self):
        self.add_athlete("Atleta Um", "Masculino", "Sub-10")
        self.add_athlete("Atleta Dois", "Masculino", "Sub-10")
        self.page.locator('[data-view="categorias"]').click()
        self.page.locator('[data-category="Sub-10"]').click()
        self.assertEqual(self.page.locator("#athleteTable tr").count(), 2)
        self.page.locator('[data-view="frequencia"]').click()
        self.page.locator("#attendanceCategory").select_option(label="Sub-10 Masculino")
        self.page.locator("#attendanceRoster .attendance-row").nth(0).locator("label").nth(1).click()
        self.page.locator("#attendanceRoster .attendance-row").nth(1).locator("label").nth(2).click()
        self.page.locator("#saveAttendance").click()
        self.assertIn("Frequência salva", self.page.locator("#toastRegion").inner_text())
        self.assertEqual(self.page.locator("#attendanceHistory .history-entry").count(), 1)
        self.page.locator('[data-view="relatorios"]').click()
        self.assertEqual(self.page.locator("#reportPresent").inner_text(), "0")
        self.assertEqual(self.page.locator("#reportAbsent").inner_text(), "2")
        self.page.locator('[data-view="frequencia"]').click()
        self.page.locator("#attendanceRoster .attendance-row").nth(0).locator("label").nth(0).click()
        self.page.locator("#saveAttendance").click()
        self.assertEqual(self.page.locator("#attendanceHistory .history-entry").count(), 1)
        self.page.locator('[data-view="relatorios"]').click()
        self.assertEqual(self.page.locator("#reportPresent").inner_text(), "1")

    def test_future_attendance_rejected_and_no_roster(self):
        self.page.locator('[data-view="frequencia"]').click()
        self.page.locator("#attendanceDate").fill("2099-01-01")
        self.page.locator("#saveAttendance").click()
        self.assertIn("não pode estar no futuro", self.page.locator("#toastRegion").inner_text())
        self.page.locator("#attendanceDate").fill("2026-01-01")
        self.page.locator("#saveAttendance").click()
        self.assertIn("Não há atletas ativos", self.page.locator("#toastRegion").inner_text())

    def test_backup_export_import_and_invalid_json(self):
        self.add_athlete("Backup Teste")
        self.page.locator('[data-view="configuracoes"]').click()
        with self.page.expect_download() as download_info:
            self.page.locator("#backupExport").click()
        download = download_info.value
        self.assertTrue(download.suggested_filename.endswith('.json'))
        import json
        backup = {"athletes": [{"id":"import-1","name":"Importado","gender":"Masculino","category":"Sub-12"}], "attendance": []}
        import tempfile
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
            json.dump(backup, f); path=f.name
        self.page.locator("#backupFile").set_input_files(path)
        self.page.locator("#confirmAction").click()
        self.assertEqual(self.page.locator("#statAthletes").inner_text(), "1")
        os.unlink(path)



    def test_delete_flow_removes_athlete_and_associated_attendance(self):
        self.add_athlete("Excluir Atleta", "Masculino", "Sub-10")
        self.page.locator('[data-view="frequencia"]').click()
        self.page.locator("#attendanceCategory").select_option(label="Sub-10 Masculino")
        self.page.locator("#saveAttendance").click()
        self.page.locator('[data-view="atletas"]').click()
        self.page.locator("#athleteTable [data-detail]").click()
        self.page.locator("#deleteAthlete").click()
        self.assertTrue(self.page.locator("#confirmModal").is_visible())
        self.page.locator("#confirmAction").click()
        self.assertEqual(self.page.locator("#statAthletes").inner_text(), "0")
        self.page.locator('[data-view="frequencia"]').click()
        self.assertEqual(self.page.locator("#attendanceHistory .history-entry").count(), 0)

    def test_bulk_attendance_and_csv_export(self):
        self.add_athlete("Atleta A", "Feminino", "Sub-12")
        self.add_athlete("Atleta B", "Feminino", "Sub-12")
        self.page.locator('[data-view="frequencia"]').click()
        self.page.locator("#attendanceCategory").select_option(label="Sub-12 Feminino")
        self.page.locator("#markAllAbsent").click()
        self.assertEqual(self.page.locator("#attendanceRoster input[value='Falta']:checked").count(), 2)
        self.page.locator("#markAllPresent").click()
        self.assertEqual(self.page.locator("#attendanceRoster input[value='Presente']:checked").count(), 2)
        self.page.locator("#saveAttendance").click()
        self.page.locator('[data-view="relatorios"]').click()
        self.assertEqual(self.page.locator("#reportPresent").inner_text(), "2")
        with self.page.expect_download() as download_info:
            self.page.locator("#exportCsv").click()
        self.assertTrue(download_info.value.suggested_filename.endswith('.csv'))

    def test_inactive_filter_and_edit_status(self):
        self.add_athlete("Atleta Inativo")
        self.page.locator('[data-view="atletas"]').click()
        self.page.locator("#athleteTable [data-edit]").click()
        self.page.locator("#athleteStatus").select_option(label="Inativo")
        self.page.locator("#athleteForm button[type=submit]").click()
        self.assertEqual(self.page.locator("#athleteTable tr").count(), 0)
        self.page.locator("#athleteStatusFilter").select_option(label="Inativos")
        self.assertEqual(self.page.locator("#athleteTable tr").count(), 1)

    def test_invalid_backup_json_rejected(self):
        import tempfile
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
            f.write("{not valid json")
            path=f.name
        self.page.locator('[data-view="configuracoes"]').click()
        self.page.locator("#backupFile").set_input_files(path)
        self.assertIn("JSON válido", self.page.locator("#toastRegion").inner_text())
        self.assertEqual(self.page.locator("#statAthletes").inner_text(), "0")
        os.unlink(path)

    def test_local_persistence_and_legacy_migration(self):
        self.add_athlete("Persistido")
        self.assertEqual(self.page.evaluate("loadDatabase().athletes.length"), 1)
        self.page.evaluate("localStorage.clear(); localStorage.setItem('futsal_social_v1', JSON.stringify({athletes:[{id:'old-1',name:'Legado',gender:'Feminino',category:'Sub-14'}],attendance:[]})); state.db=loadDatabase(); refreshAll();")
        self.assertEqual(self.page.locator("#statAthletes").inner_text(), "1")
        self.assertIn("futsal_social_app_v2", self.page.evaluate("localStorage.getItem('futsal_social_app_v2') !== null ? 'futsal_social_app_v2' : ''"))

if __name__ == '__main__':
    unittest.main(verbosity=2)
