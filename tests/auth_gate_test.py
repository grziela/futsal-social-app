"""Browser test of the production authentication gate with Supabase unconfigured."""
import os, unittest
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class AuthGateTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.p=sync_playwright().start();cls.browser=cls.p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
 @classmethod
 def tearDownClass(cls): cls.browser.close();cls.p.stop()
 def test_unconfigured_site_shows_setup_gate_not_dashboard(self):
  page=self.browser.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  html=(ROOT/'index.html').read_text();css=(ROOT/'src/styles.css').read_text();css=css.replace("@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@500;600;700;800&display=swap');",'')
  html=html.replace('<link rel="stylesheet" href="./src/styles.css" />',f'<style>{css}</style>').replace('<script type="module" src="./src/app.js"></script>','')
  page.set_content(html)
  storage=(ROOT/'src/storage.js').read_text().replace('export function ','function ')
  app=(ROOT/'src/app.js').read_text().split('\n',2)[2]
  page.add_script_tag(content=storage+"\nfunction cloudConfigured(){return false;}\n"+app)
  self.assertTrue(page.locator('#authScreen').is_visible())
  self.assertTrue(page.locator('#authSetup').is_visible())
  self.assertFalse(page.locator('#appShell').is_visible())
  self.assertTrue(page.locator('#loginForm').is_hidden())
  self.assertEqual(errors,[])
  page.close()
if __name__=='__main__':unittest.main(verbosity=2)
