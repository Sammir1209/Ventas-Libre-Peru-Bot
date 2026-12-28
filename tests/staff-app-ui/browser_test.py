"""Real Mini App UI, browser-tested with synthetic Telegram data and mocked endpoints.
No real Telegram SDK, authority, backend, secrets or production services are used."""
import json
import os
import threading
import unittest
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2] / 'src/web/public'
TEST_INITDATA = 'synthetic-signed-session-fixture'
GROUP_A = {'id': '-100111', 'title': 'Grupo de prueba Ámbar'}
GROUP_B = {'id': '-100222', 'title': 'Grupo de prueba Arena'}
CONFIG = {
    'welcomeMode': 'verified', 'farewell': True, 'welcomeText': 'Hola, comunidad.',
    'farewellText': 'Hasta pronto.', 'rulesText': 'Respeta a todos.', 'challenge': True, 'autoDelete': 60,
}


class LocalStatic(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *args):
        pass


class StaffApp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), LocalStatic)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.url = f'http://127.0.0.1:{cls.server.server_port}/staff-app/'
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE', '/usr/bin/chromium'),
            headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def make_page(self, *, telegram=True, width=1280, height=900, route_handler=None):
        context = self.browser.new_context(viewport={'width': width, 'height': height})
        self.addCleanup(context.close)
        if telegram:
            context.add_init_script(f"""window.Telegram = {{WebApp: {{
                initData: {json.dumps(TEST_INITDATA)}, ready() {{}}, expand() {{}}
            }}}};""")
        calls = []
        config = dict(CONFIG)
        nonce = 'fixture-nonce-1'
        # All requests other than local static files and mocked API are aborted.
        def route_all(route):
            nonlocal nonce
            request = route.request
            if request.url.startswith(self.url.rsplit('/staff-app/', 1)[0] + '/api/staff-app/'):
                body = request.post_data_json
                path = request.url.split('/api/staff-app/')[-1]
                calls.append((path, body, request.headers.get('authorization')))
                assert request.method == 'POST'
                assert request.headers['authorization'] == 'tma ' + TEST_INITDATA
                assert request.headers['content-type'] == 'application/json'
                assert 'cookie' not in request.headers
                if route_handler:
                    custom = route_handler(path, body, calls)
                    if custom is not None:
                        status, payload = custom
                        return route.fulfill(status=status, json=payload)
                if path == 'groups':
                    assert body == {}
                    payload = {'ok': True, 'groups': [GROUP_A, GROUP_B], 'expiresIn': 299}
                elif path == 'group':
                    assert body['groupId'] in (GROUP_A['id'], GROUP_B['id'])
                    group = GROUP_A if body['groupId'] == GROUP_A['id'] else GROUP_B
                    payload = {'ok': True, 'group': group, 'settings': config,
                               'writeNonce': nonce, 'expiresIn': 298,
                               'assistant': {'geminiConfigured': True, 'groqConfigured': False, 'available': False}}
                elif path == 'settings':
                    assert body['writeNonce'] == nonce
                    assert set(body['settings']) <= {'welcomeMode', 'farewell', 'welcomeText', 'farewellText', 'rulesText'}
                    config.update(body['settings'])
                    nonce = 'fixture-nonce-2'
                    payload = {'ok': True, 'settings': config, 'writeNonce': nonce, 'expiresIn': 297}
                else:
                    raise AssertionError('Unexpected API')
                return route.fulfill(status=200, json=payload)
            if request.url.startswith(self.url):
                return route.continue_()
            if request.url.startswith('https://telegram.org/js/telegram-web-app.js'):
                return route.fulfill(status=200, content_type='application/javascript', body='/* fixture */')
            route.abort()
        context.route('**/*', route_all)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(self.url)
        return page, calls, errors

    def select_group(self, page, group=GROUP_A):
        page.wait_for_selector('#workspace:not([hidden])')
        page.select_option('#group-select', group['id'])
        page.wait_for_selector('#group-panel:not([hidden])')

    def test_outside_telegram_never_calls_api(self):
        page, calls, errors = self.make_page(telegram=False)
        self.assertIn('Abre el panel desde Telegram', page.locator('#access-title').inner_text())
        self.assertTrue(page.locator('#workspace').is_hidden())
        self.assertEqual(calls, [])
        self.assertEqual(errors, [])
        self.assertEqual(page.evaluate('localStorage.length + sessionStorage.length'), 0)

    def test_authenticated_desktop_edits_only_changed_fields(self):
        page, calls, errors = self.make_page()
        self.select_group(page)
        self.assertIn('ACCESO VALIDADO', page.locator('#auth-badge').inner_text())
        self.assertEqual(page.locator('#group-name').inner_text(), GROUP_A['title'])
        self.assertIn('Activado', page.locator('#challenge-status').inner_text())
        self.assertIn('Revisión manual', page.locator('#operations').inner_text())
        self.assertEqual(page.locator('#gemini-status').inner_text(), 'Configuración detectada')
        self.assertEqual(page.locator('#groq-status').inner_text(), 'No configurado')
        self.assertIn('no hace llamadas a modelos', page.locator('#assistant-title').locator('..').locator('..').locator('..').inner_text())
        self.assertTrue(page.locator('#save').is_disabled())
        page.fill('#welcome-text', 'Bienvenidos & bienvenidas <prueba>.')
        page.locator('#farewell').uncheck()
        self.assertTrue(page.locator('#save').is_enabled())
        page.click('#save')
        expect(page.locator("#notice")).to_contain_text("Cambios guardados")
        self.assertEqual(calls[-1], ('settings', {'groupId': GROUP_A['id'], 'writeNonce': 'fixture-nonce-1',
            'settings': {'welcomeText': 'Bienvenidos & bienvenidas <prueba>.', 'farewell': False}},
            'tma ' + TEST_INITDATA))
        self.assertTrue(page.locator('#save').is_disabled())
        self.assertIn('Desactivada', page.locator('#summary-farewell').inner_text())
        self.assertEqual(page.evaluate('localStorage.length + sessionStorage.length'), 0)
        self.assertNotIn(TEST_INITDATA, page.url)
        self.assertNotIn(TEST_INITDATA, page.content())
        self.assertEqual(errors, [])

    def test_mobile_layout_and_unsaved_group_switch(self):
        page, calls, errors = self.make_page(width=390, height=844)
        self.select_group(page)
        self.assertTrue(page.locator('.mobile-nav').is_visible())
        self.assertTrue(page.locator('.sidebar').is_hidden())
        self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
        page.fill('#rules-text', 'Borrador que no se guardó.')
        page.select_option('#group-select', GROUP_B['id'])
        self.assertTrue(page.locator('#switch-dialog').is_visible())
        page.click('#cancel-switch')
        self.assertEqual(page.locator('#rules-text').input_value(), 'Borrador que no se guardó.')
        page.select_option('#group-select', GROUP_B['id'])
        page.click('#confirm-switch')
        expect(page.locator("#group-name")).to_have_text("Grupo de prueba Arena")
        self.assertEqual(page.locator('#rules-text').input_value(), CONFIG['rulesText'])
        self.assertEqual(len([c for c in calls if c[0] == 'settings']), 0)
        self.assertEqual(errors, [])

    def test_small_mobile_no_horizontal_overflow(self):
        page, _, errors = self.make_page(width=320, height=640)
        self.select_group(page)
        self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
        self.assertEqual(errors, [])

    def test_expired_or_unauthorized_session_hides_workspace(self):
        for code, title in [(401, 'Sesión vencida'), (403, 'Acceso no autorizado')]:
            page, calls, errors = self.make_page(route_handler=lambda path, body, c:
                (code, {'ok': False, 'error': 'internal fixture', 'code': 'denied'}))
            expect(page.locator("#access-title")).to_have_text(title)
            self.assertTrue(page.locator('#workspace').is_hidden())
            self.assertEqual(len(calls), 1)
            self.assertNotIn('internal fixture', page.content())
            self.assertEqual(errors, [])

    def test_group_access_removed_on_403(self):
        page, calls, errors = self.make_page(route_handler=lambda path, body, c:
            (403, {'ok': False}) if path == 'group' else None)
        page.wait_for_selector('#workspace:not([hidden])')
        page.select_option('#group-select', GROUP_A['id'])
        expect(page.locator("#notice")).to_contain_text("Ya no tienes acceso")
        self.assertTrue(page.locator('#group-panel').is_hidden())
        self.assertEqual(page.locator('#group-select option').count(), 2)
        self.assertEqual(errors, [])

    def test_stale_nonce_reload_without_repeating_mutation(self):
        page, calls, errors = self.make_page(route_handler=lambda path, body, c:
            (409, {'ok': False, 'error': 'nonce fixture'}) if path == 'settings' else None)
        self.select_group(page)
        page.fill('#rules-text', 'Edición conflictiva')
        page.click('#save')
        expect(page.locator("#notice")).to_contain_text("La configuración cambió")
        self.assertEqual(page.locator('#rules-text').input_value(), CONFIG['rulesText'])
        self.assertEqual(sum(c[0] == 'settings' for c in calls), 1)
        self.assertEqual(sum(c[0] == 'group' for c in calls), 2)
        self.assertEqual(errors, [])

    def test_missing_assistant_status_does_not_infer_configuration(self):
        page, calls, errors = self.make_page(route_handler=lambda path, body, c:
            (200, {'ok': True, 'group': GROUP_A, 'settings': CONFIG, 'writeNonce': 'fixture',
                   'expiresIn': 299}) if path == 'group' else None)
        self.select_group(page)
        self.assertEqual(page.locator('#gemini-status').inner_text(), 'No disponible')
        self.assertEqual(page.locator('#groq-status').inner_text(), 'No disponible')
        self.assertEqual([call[0] for call in calls], ['groups', 'group'])
        self.assertEqual(errors, [])

    def test_rate_limit_does_not_retry_or_keep_nonce(self):
        page, calls, errors = self.make_page(route_handler=lambda path, body, c:
            (429, {'ok': False}) if path == 'settings' else None)
        self.select_group(page)
        page.fill('#farewell-text', 'Cambio')
        page.click('#save')
        expect(page.locator("#notice")).to_contain_text("Demasiadas solicitudes")
        self.assertTrue(page.locator('#group-panel').is_hidden())
        self.assertEqual(sum(c[0] == 'settings' for c in calls), 1)
        self.assertEqual(sum(c[0] == 'group' for c in calls), 1)
        self.assertEqual(errors, [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
