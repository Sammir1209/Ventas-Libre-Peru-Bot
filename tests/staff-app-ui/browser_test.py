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
        pending_announcements = {}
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
                elif path == 'announcement/preview':
                    assert set(body) == {'groupId', 'title', 'body'}
                    group = GROUP_A if body['groupId'] == GROUP_A['id'] else GROUP_B
                    assert body['groupId'] == group['id']
                    ann_nonce = 'fixture-ann-preview-' + str(len(calls))
                    pending_announcements[ann_nonce] = group['id']
                    payload = {'ok': True, 'group': group,
                               'preview': {'title': body['title'], 'body': body['body']},
                               'confirmNonce': ann_nonce, 'expiresIn': 60}
                elif path in ('announcement/confirm', 'announcement/cancel'):
                    assert set(body) == {'groupId', 'confirmNonce'}
                    assert pending_announcements.pop(body['confirmNonce'], None) == body['groupId']
                    payload = {'ok': True, 'state': 'published' if path.endswith('/confirm') else 'cancelled'}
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

    def test_signed_display_name_welcomes_after_authorization(self):
        page,calls,errors=self.make_page(route_handler=lambda path, body,c:
            (200, {'ok':True,'groups':[],'displayName':'Nombre Visible <demo>','reason':'PRIMARY_UNCONFIGURED','expiresIn':299}) if path=='groups' else None)
        expect(page.locator('#signed-greeting')).to_have_text('Bienvenido, Nombre Visible <demo>.')
        self.assertEqual(page.locator('#signed-greeting').locator('demo').count(),0)
        self.assertEqual(errors,[])

    def test_primary_unconfigured_explains_exact_registration_command(self):
        page, calls, errors = self.make_page(width=390, height=844, route_handler=lambda path, body, c:
            (200, {'ok': True, 'groups': [], 'reason':'PRIMARY_UNCONFIGURED', 'expiresIn':299}) if path == 'groups' else None)
        expect(page.locator('#access-title')).to_have_text('No hay grupos autorizados')
        self.assertIn('/registrargrupo',page.locator('#access-detail').inner_text())
        self.assertIn('Ventas Libres',page.locator('#access-detail').inner_text())
        self.assertTrue(page.locator('#workspace').is_hidden())
        self.assertEqual([call[0] for call in calls], ['groups'])

    def test_outside_telegram_never_calls_api(self):
        page, calls, errors = self.make_page(telegram=False)
        self.assertIn('Abre el panel desde Telegram', page.locator('#access-title').inner_text())
        self.assertTrue(page.locator('#workspace').is_hidden())
        self.assertEqual(calls, [])
        self.assertEqual(errors, [])
        self.assertEqual(page.evaluate('localStorage.length + sessionStorage.length'), 0)

    def test_empty_groups_show_original_logo_and_concrete_authorized_next_steps(self):
        page, calls, errors = self.make_page(width=390, height=844, route_handler=lambda path, body, c:
            (200, {'ok': True, 'groups': [], 'expiresIn': 299}) if path == 'groups' else None)
        expect(page.locator('#access-title')).to_have_text('No hay grupos autorizados')
        guidance = page.locator('#access-detail').inner_text()
        for item in ('staff', 'administradora actual', 'cambiar su información', 'bot también debe ser administrador',
                     'grupo debe estar registrado', '/panelapp', 'propietario'):
            self.assertIn(item, guidance)
        self.assertTrue(page.locator('#workspace').is_hidden())
        self.assertTrue(page.locator('#retry').is_visible())
        self.assertEqual(page.locator('#group-select option').count(), 1)
        self.assertEqual([call[0] for call in calls], ['groups'])
        for selector in ('.mobile-brand img.brand-mark', '#access img.brand-access'):
            image = page.locator(selector)
            expect(image).to_be_visible()
            self.assertEqual(image.get_attribute('alt'), 'Logo de Ventas Libre Perú, Año Nuevo 2027')
            self.assertTrue(image.evaluate('(el)=>el.complete && el.naturalWidth > 0'))
            self.assertEqual(image.get_attribute('src'), '/staff-app/brand.svg')
        self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
        shot_dir = os.environ.get('ANNOUNCEMENT_SCREENSHOTS')
        if shot_dir:
            Path(shot_dir).mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(Path(shot_dir) / 'empty-groups-logo-390.png'))
        self.assertEqual(errors, [])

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


    def fill_announcement(self, page, title='Comunicado de prueba', body='Respeta las normas de convivencia.'):
        page.fill('#announcement-title', title)
        page.fill('#announcement-body', body)

    def open_announcement_preview(self, page):
        self.fill_announcement(page)
        expect(page.locator('#announcement-preview')).to_be_enabled()
        page.click('#announcement-preview')
        expect(page.locator('#announcement-dialog')).to_be_visible()

    def test_announcement_uses_server_preview_single_group_and_one_confirmation(self):
        def handler(path, body, calls):
            if path == 'announcement/preview':
                return (200, {'ok': True, 'group': GROUP_A,
                              'preview': {'title': 'Título validado', 'body': 'Versión literal del servidor.'},
                              'confirmNonce': 'server-confirm-fixture', 'expiresIn': 60})
            if path == 'announcement/confirm':
                self.assertEqual(body, {'groupId': GROUP_A['id'], 'confirmNonce': 'server-confirm-fixture'})
                return (200, {'ok': True, 'state': 'published'})
        page, calls, errors = self.make_page(route_handler=handler)
        self.select_group(page)
        self.assertEqual(page.locator('#announcement-target').inner_text(), GROUP_A['title'])
        self.assertEqual(page.locator('#announcements select, #announcements input[type=file]').count(), 0)
        self.open_announcement_preview(page)
        self.assertEqual(page.locator('#announcement-review-group').inner_text(), GROUP_A['title'])
        self.assertEqual(page.locator('.announcement-post-header').inner_text(), '📣 ANUNCIO')
        self.assertEqual(page.locator('#announcement-review-text-title').inner_text(), 'Título validado')
        self.assertEqual(page.locator('#announcement-review-text-body').inner_text(), 'Versión literal del servidor.')
        self.assertEqual([c[0] for c in calls], ['groups', 'group', 'announcement/preview'])
        self.assertEqual(calls[-1][1], {'groupId': GROUP_A['id'], 'title': 'Comunicado de prueba',
                                       'body': 'Respeta las normas de convivencia.'})
        self.assertTrue(page.locator('#group-select').is_disabled())
        self.assertTrue(page.locator('#save').is_disabled())
        self.assertNotIn('server-confirm-fixture', page.content())
        # Two clicks in the same turn cannot produce two confirm requests.
        page.evaluate("""() => { const el = document.getElementById('announcement-confirm'); el.click(); el.click(); }""")
        expect(page.locator('#announcement-status')).to_contain_text('Anuncio publicado en el grupo indicado')
        self.assertTrue(page.locator('#announcement-dialog').is_hidden())
        self.assertEqual(page.locator('#announcement-title').input_value(), '')
        self.assertEqual(page.locator('#announcement-body').input_value(), '')
        self.assertEqual(sum(c[0] == 'announcement/confirm' for c in calls), 1)
        self.assertEqual(page.evaluate('localStorage.length + sessionStorage.length'), 0)
        self.assertEqual(errors, [])

    def test_announcement_cancel_and_group_change_discard(self):
        page, calls, errors = self.make_page(width=390, height=844)
        self.select_group(page)
        self.open_announcement_preview(page)
        page.click('#announcement-cancel')
        expect(page.locator('#announcement-status')).to_contain_text('Vista previa cancelada')
        self.assertEqual(sum(c[0] == 'announcement/cancel' for c in calls), 1)
        self.assertEqual(sum(c[0] == 'announcement/confirm' for c in calls), 0)
        self.assertEqual(page.locator('#announcement-title').input_value(), 'Comunicado de prueba')
        page.select_option('#group-select', GROUP_B['id'])
        expect(page.locator('#switch-dialog')).to_be_visible()
        page.click('#confirm-switch')
        expect(page.locator('#announcement-target')).to_have_text(GROUP_B['title'])
        self.assertEqual(page.locator('#announcement-title').input_value(), '')
        self.assertEqual(page.locator('#announcement-body').input_value(), '')
        self.assertEqual(errors, [])

    def test_announcement_blocks_non_plain_text_and_media(self):
        page, calls, errors = self.make_page()
        self.select_group(page)
        for body in ['Visita https://example.invalid', 'Hola @todos', 'Clave: ejemplo', '<b>Texto</b>', '#masivo']:
            self.fill_announcement(page, body=body)
            self.assertTrue(page.locator('#announcement-preview').is_disabled())
        self.assertEqual(sum(c[0].startswith('announcement/') for c in calls), 0)
        self.assertEqual(page.locator('#announcements input[type=file]').count(), 0)
        self.assertEqual(errors, [])

    def test_announcement_preview_mismatched_group_never_confirms(self):
        def handler(path, body, calls):
            if path == 'announcement/preview':
                return (200, {'ok': True, 'group': GROUP_B, 'preview': {'title': 'Ejemplo', 'body': 'Aviso de prueba'},
                              'confirmNonce': 'wrong-group-fixture', 'expiresIn': 60})
        page, calls, errors = self.make_page(route_handler=handler)
        self.select_group(page)
        self.fill_announcement(page)
        page.click('#announcement-preview')
        expect(page.locator('#announcement-status')).to_contain_text('No se pudo obtener una vista previa segura')
        expect(page.locator('#announcement-dialog')).to_be_hidden()
        self.assertEqual(sum(c[0] == 'announcement/confirm' for c in calls), 0)
        self.assertEqual(errors, [])

    def test_announcement_expiry_discards_preview_without_send(self):
        def handler(path, body, calls):
            if path == 'announcement/preview':
                return (200, {'ok': True, 'group': GROUP_A, 'preview': {'title': body['title'], 'body': body['body']},
                              'confirmNonce': 'short-preview-fixture', 'expiresIn': 1})
        page, calls, errors = self.make_page(route_handler=handler)
        self.select_group(page)
        self.open_announcement_preview(page)
        expect(page.locator('#announcement-dialog')).to_be_hidden(timeout=3500)
        expect(page.locator('#announcement-status')).to_contain_text('vista previa venció')
        self.assertEqual(sum(c[0] == 'announcement/confirm' for c in calls), 0)
        self.assertEqual(errors, [])

    def test_announcement_permission_denied_does_not_disable_other_settings(self):
        page, calls, errors = self.make_page(route_handler=lambda path, body, c:
            (403, {'ok': False, 'error': 'internal fixture'}) if path == 'announcement/preview' else None)
        self.select_group(page)
        self.fill_announcement(page)
        page.click('#announcement-preview')
        expect(page.locator('#announcement-status')).to_contain_text('No tienes autorización vigente')
        self.assertTrue(page.locator('#announcement-title').is_disabled())
        self.assertTrue(page.locator('#announcement-preview').is_disabled())
        self.assertTrue(page.locator('#rules-text').is_enabled())
        self.assertTrue(page.locator('#announcement-dialog').is_hidden())
        self.assertNotIn('internal fixture', page.content())
        self.assertEqual(sum(c[0] == 'announcement/confirm' for c in calls), 0)
        self.assertEqual(errors, [])

    def test_announcement_conflict_rate_limit_and_expired_session_never_retry(self):
        for status, code, message in [
            (409, 'STALE', 'vista previa venció'),
            (429, 'COOLDOWN', 'limitada temporalmente'),
            (401, 'EXPIRED', 'Sesión vencida'),
        ]:
            with self.subTest(status=status):
                page, calls, errors = self.make_page(route_handler=lambda path, body, c:
                    (status, {'ok': False, 'code': code, 'error': 'internal fixture'}) if path == 'announcement/confirm' else None)
                self.select_group(page)
                self.open_announcement_preview(page)
                page.click('#announcement-confirm')
                if status == 401:
                    expect(page.locator('#access-title')).to_have_text(message)
                    self.assertTrue(page.locator('#workspace').is_hidden())
                    self.assertEqual(page.locator('#announcement-body').input_value(), '')
                else:
                    expect(page.locator('#announcement-status')).to_contain_text(message)
                expect(page.locator('#announcement-dialog')).to_be_hidden()
                self.assertEqual(sum(c[0] == 'announcement/confirm' for c in calls), 1)
                self.assertEqual(sum(c[0] == 'announcement/preview' for c in calls), 1)
                self.assertNotIn('internal fixture', page.content())
                self.assertEqual(errors, [])

    def test_announcement_uncertain_blocks_redraft_until_manual_check(self):
        page, calls, errors = self.make_page(route_handler=lambda path, body, c:
            (503, {'ok': False, 'code': 'UNCERTAIN', 'error': 'internal fixture'}) if path == 'announcement/confirm' else None)
        self.select_group(page)
        self.open_announcement_preview(page)
        page.click('#announcement-confirm')
        expect(page.locator('#announcement-status')).to_contain_text('podría haberse publicado')
        self.assertEqual(page.locator('#announcement-body').input_value(), '')
        self.assertTrue(page.locator('#announcement-title').is_disabled())
        self.assertTrue(page.locator('#announcement-checked').is_visible())
        page.select_option('#group-select', GROUP_B['id'])
        expect(page.locator('#announcement-target')).to_have_text(GROUP_B['title'])
        self.assertTrue(page.locator('#announcement-title').is_enabled())
        page.select_option('#group-select', GROUP_A['id'])
        expect(page.locator('#announcement-status')).to_contain_text('podría haberse publicado')
        self.assertTrue(page.locator('#announcement-title').is_disabled())
        page.click('#announcement-checked')
        expect(page.locator('#announcement-status')).to_contain_text('Comprobación reconocida')
        self.assertTrue(page.locator('#announcement-title').is_enabled())
        self.assertTrue(page.locator('#announcement-preview').is_disabled())
        self.assertEqual(sum(c[0] == 'announcement/confirm' for c in calls), 1)
        self.assertEqual(sum(c[0] == 'announcement/preview' for c in calls), 1)
        self.assertNotIn('internal fixture', page.content())
        self.assertEqual(errors, [])

    def test_announcement_mobile_preview_and_navigation_no_overflow(self):
        for width in (320, 390, 1280):
            with self.subTest(width=width):
                page, calls, errors = self.make_page(width=width, height=844)
                self.select_group(page)
                nav = '.mobile-nav' if width < 760 else '#desktop-nav'
                page.locator(nav + ' a[data-section=announcements]').click()
                self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
                shot_dir = os.environ.get('ANNOUNCEMENT_SCREENSHOTS')
                if shot_dir:
                    Path(shot_dir).mkdir(parents=True, exist_ok=True)
                    page.wait_for_timeout(350)
                    page.screenshot(path=str(Path(shot_dir) / f'announcement-viewport-{width}.png'))
                self.open_announcement_preview(page)
                self.assertTrue(page.locator('#announcement-dialog').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1'))
                self.assertTrue(page.locator('#announcement-confirm').is_enabled())
                shot_dir = os.environ.get('ANNOUNCEMENT_SCREENSHOTS')
                if shot_dir:
                    Path(shot_dir).mkdir(parents=True, exist_ok=True)
                    page.screenshot(path=str(Path(shot_dir) / f'announcement-confirm-{width}.png'))
                page.click('#announcement-cancel')
                expect(page.locator('#announcement-dialog')).to_be_hidden()
                if shot_dir:
                    page.locator('#announcements').screenshot(path=str(Path(shot_dir) / f'announcement-panel-{width}.png'))
                self.assertEqual(sum(c[0] == 'announcement/confirm' for c in calls), 0)
                self.assertEqual(errors, [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
