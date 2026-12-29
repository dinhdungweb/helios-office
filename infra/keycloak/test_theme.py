"""AU-05/AU-14/AU-15, offline integration test with the pinned image and Docker Desktop."""
import email
import email.policy
import html
import http.cookiejar
import json
import os
from pathlib import Path
import queue
import re
import secrets
import socketserver
import subprocess
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request

from build_theme import build
from build_provider import IMAGE, build_provider


class Inbox(socketserver.StreamRequestHandler):
    """Only accept local fixture mail, never relay or log links."""
    def handle(self):
        self.connection.settimeout(8)
        self.wfile.write(b'220 QA\r\n')
        while line := self.rfile.readline():
            if line.startswith(b'QUIT'):
                self.wfile.write(b'221 Bye\r\n')
                return
            if line.startswith(b'DATA'):
                self.wfile.write(b'354 Send\r\n')
                data = bytearray()
                while len(data) < 100000:
                    chunk = self.rfile.readline(4096)
                    if not chunk:
                        return
                    if chunk == b'.\r\n':
                        break
                    data.extend(chunk)
                self.server.mail.put(email.message_from_bytes(data, policy=email.policy.default))
            self.wfile.write(b'250 OK\r\n')


def form(**fields):
    return urllib.parse.urlencode(fields).encode()


class PasswordTheme(unittest.TestCase):
    def setUp(self):
        output = tempfile.TemporaryDirectory()
        self.addCleanup(output.cleanup)
        build(Path(output.name))
        build_provider(Path(output.name))
        smtp = socketserver.ThreadingTCPServer(('127.0.0.1', 0), Inbox)
        self.mail = smtp.mail = queue.Queue()
        self.addCleanup(smtp.server_close)
        threading.Thread(target=smtp.serve_forever, daemon=True).start()
        self.addCleanup(smtp.shutdown)
        secret = secrets.token_urlsafe(24)
        container = subprocess.check_output([
            'docker', 'run', '--pull=never', '--rm', '-d', '-p', '127.0.0.1::8080',
            '-e', 'KC_BOOTSTRAP_ADMIN_USERNAME=qa', '-e', 'KC_BOOTSTRAP_ADMIN_PASSWORD',
            '-v', f'{output.name}/hoffice:/opt/keycloak/themes/hoffice:ro',
            '-v', f'{output.name}/hoffice-email.jar:/opt/keycloak/providers/hoffice-email.jar:ro',
            '-e', 'KC_SPI_EMAIL_TEMPLATE__PROVIDER=hoffice',
            '-e', 'HOFFICE_EMAIL_LOGIN_URL=https://app.example.invalid/login',
            IMAGE, 'start-dev',
        ], env={**os.environ, 'KC_BOOTSTRAP_ADMIN_PASSWORD': secret}, text=True).strip()
        self.addCleanup(subprocess.check_output, ['docker', 'stop', '-t', '5', container])
        self.origin = 'http://' + subprocess.check_output(
            ['docker', 'port', container, '8080/tcp'], text=True).strip()
        for _ in range(120):
            try:
                with urllib.request.urlopen(self.origin + '/realms/master', timeout=2):
                    break
            except (OSError, ConnectionError):
                time.sleep(1)
        else:
            self.fail('Keycloak QA did not start')
        with urllib.request.urlopen(self.origin + '/realms/master/protocol/openid-connect/token',
                form(client_id='admin-cli', grant_type='password', username='qa', password=secret), timeout=10) as res:
            self.auth = {'Authorization': 'Bearer ' + json.load(res)['access_token'], 'Content-Type': 'application/json'}
        self.admin('', 'POST', {
            'realm': 'hoffice-qa', 'enabled': True, 'sslRequired': 'none', 'passwordPolicy': 'length(8)',
            'smtpServer': {'host': 'host.docker.internal', 'port': str(smtp.server_address[1]), 'from': 'noreply@example.invalid'},
            'clients': [{'clientId': 'hoffice-web', 'publicClient': True, 'enabled': True, 'directAccessGrantsEnabled': True}],
            'users': [{'username': 'tester', 'firstName': 'QA', 'lastName': 'Test', 'enabled': True,
                       'email': 'qa@example.invalid', 'emailVerified': True}],
        })
        self.admin('/hoffice-qa', 'PUT', {'loginTheme': 'hoffice', 'emailTheme': 'hoffice'})
        self.user = self.admin('/hoffice-qa/users?username=tester')[0]['id']

    def admin(self, path, method='GET', data=None, activation=False):
        req = urllib.request.Request(self.origin + '/admin/realms' + path,
            json.dumps(data).encode() if data is not None else None, self.auth, method=method)
        if activation:
            req.add_header("X-Helios-Mail-Purpose", "activation")
        with urllib.request.urlopen(req, timeout=15) as response:
            return json.loads(response.read() or 'null')

    def issue(self, seconds, activation=False):
        self.admin(f'/hoffice-qa/users/{self.user}/execute-actions-email?client_id=hoffice-web&lifespan={seconds}',
                   'PUT', ['UPDATE_PASSWORD'], activation=activation)
        mail = self.mail.get(timeout=5)
        self.assertEqual(mail['To'], 'qa@example.invalid')
        self.assertEqual(mail['Subject'], 'HOffice – ' + ('Kích hoạt tài khoản' if activation else 'Đặt lại mật khẩu'))
        text = mail.get_body(('plain',)).get_content()
        body = mail.get_body(('html',)).get_content()
        for part in (text, body):
            if activation:
                for fragment in ['Chào mừng', 'Tên đăng nhập', 'tester', 'Thiết lập mật khẩu lần đầu',
                                 'https://app.example.invalid/login']:
                    self.assertTrue(fragment in part, 'Missing invitation field: ' + fragment)
                self.assertFalse('đặt lại mật khẩu' in part.lower() or self.temporary in part)
            else:
                self.assertTrue('Đặt lại mật khẩu' in part and 'Thiết lập mật khẩu lần đầu' not in part)
                self.assertFalse('app.example.invalid' in part)
        expected = '15 phút' if seconds == 900 else 'dưới một phút'
        self.assertTrue(expected in text and expected in body)
        url = html.unescape(re.search(r'href="([^"]+)"', body)[1])
        self.assertTrue(url in text and url.startswith(self.origin + '/realms/hoffice-qa/login-actions/action-token?'))
        return url

    def visit(self, url, data=None):
        self.assertTrue(url.startswith(self.origin + '/realms/hoffice-qa/'))
        try:
            result = self.browser.open(url, data, timeout=8)
        except urllib.error.HTTPError as error:
            if error.code != 400:
                raise
            result = error
        with result:
            page = result.read().decode()
        self.assertTrue('lang="vi"' in page and 'HOffice' in page and 'HELIOS-OFFICE' not in page)
        return page

    def browser_session(self):
        # Match Chrome on the disposable loopback server. No non-loopback host may receive cookies.
        policy = http.cookiejar.DefaultCookiePolicy(allowed_domains=['127.0.0.1'], secure_protocols=('https', 'http'))
        jar = http.cookiejar.CookieJar(policy=policy)
        self.browser = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(jar))

    def test_email_confirmation_update_and_expiry(self):
        self.temporary = secrets.token_urlsafe(18)
        self.admin(f'/hoffice-qa/users/{self.user}/reset-password', 'PUT',
                   {'type': 'password', 'temporary': True, 'value': self.temporary})
        expired_links = [self.issue(2, activation=value) for value in (True, False)]
        time.sleep(3)
        for expired in expired_links:
            self.browser_session()
            error = self.visit(expired)
            self.assertTrue('hết hạn' in error and '/login/forgot-password' in error and 'http-equiv="refresh"' not in error)
        for activation in (True, False):
            with self.subTest(activation=activation):
                self.browser_session()
                link = self.issue(900, activation=activation)
                password = self.complete(link)
                with urllib.request.urlopen(self.origin + '/realms/hoffice-qa/protocol/openid-connect/token',
                        form(client_id='hoffice-web', grant_type='password', username='tester', password=password),
                        timeout=10) as res:
                    self.assertTrue(bool(json.load(res).get('access_token')))
        self.assertTrue(self.mail.empty())

    def complete(self, link):
        info = self.visit(link)
        self.assertTrue('Thiết lập mật khẩu' in info and 'Tiếp tục' in info and 'http-equiv="refresh"' not in info)
        page = self.visit(html.unescape(re.search(r'href="([^"]+)">Tiếp tục', info)[1]))
        password = secrets.token_urlsafe(16)
        for new, confirm, expected in [(password, 'other', 'không khớp'), ('ab', 'ab', 'ít nhất 8'), (password, password, 'Cập nhật thành công')]:
            self.assertTrue('name="logout-sessions"' in page and 'name="password-confirm"' in page)
            post = html.unescape(re.search(r'<form [^>]*action="([^"]+)"', page)[1])
            page = self.visit(post, form(**{'password-new': new, 'password-confirm': confirm, 'login': ''}))
            self.assertTrue(expected in page, 'Expected Vietnamese response: ' + expected)
        self.assertTrue('content="3;url=/login"' in page and 'href="/login"' in page)
        self.browser_session()
        self.assertFalse('name="password-new"' in self.visit(link))
        return password


if __name__ == '__main__':
    unittest.main()
