"""AU-14/AU-15, offline integration test with the pinned image and Docker Desktop."""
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
            'quay.io/keycloak/keycloak:26.6.2', 'start-dev',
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
            'clients': [{'clientId': 'hoffice-web', 'publicClient': True, 'enabled': True}],
            'users': [{'username': 'tester', 'firstName': 'QA', 'lastName': 'Test', 'enabled': True,
                       'email': 'qa@example.invalid', 'emailVerified': True}],
        })
        self.admin('/hoffice-qa', 'PUT', {'loginTheme': 'hoffice', 'emailTheme': 'hoffice'})
        self.user = self.admin('/hoffice-qa/users?username=tester')[0]['id']

    def admin(self, path, method='GET', data=None):
        req = urllib.request.Request(self.origin + '/admin/realms' + path,
            json.dumps(data).encode() if data is not None else None, self.auth, method=method)
        with urllib.request.urlopen(req, timeout=15) as response:
            return json.loads(response.read() or 'null')

    def issue(self, seconds):
        self.admin(f'/hoffice-qa/users/{self.user}/execute-actions-email?client_id=hoffice-web&lifespan={seconds}',
                   'PUT', ['UPDATE_PASSWORD'])
        mail = self.mail.get(timeout=5)
        self.assertEqual(mail['Subject'], 'HOffice – Đặt lại mật khẩu')
        text = mail.get_body(('plain',)).get_content()
        body = mail.get_body(('html',)).get_content()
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

    def test_email_confirmation_update_and_expiry(self):
        # Match Chrome on the disposable loopback server. No non-loopback host may receive cookies.
        policy = http.cookiejar.DefaultCookiePolicy(allowed_domains=['127.0.0.1'], secure_protocols=('https', 'http'))
        jar = http.cookiejar.CookieJar(policy=policy)
        self.browser = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(jar))
        expired = self.issue(2)
        time.sleep(3)
        error = self.visit(expired)
        self.assertTrue('hết hạn' in error and '/login/forgot-password' in error and 'http-equiv="refresh"' not in error)
        link = self.issue(900)
        info = self.visit(link)
        self.assertTrue('Tiếp tục' in info and 'http-equiv="refresh"' not in info)
        page = self.visit(html.unescape(re.search(r'href="([^"]+)">Tiếp tục', info)[1]))
        password = secrets.token_urlsafe(16)
        for new, confirm, expected in [(password, 'other', 'không khớp'), ('ab', 'ab', 'ít nhất 8'), (password, password, 'Cập nhật thành công')]:
            self.assertTrue('name="logout-sessions"' in page and 'name="password-confirm"' in page)
            post = html.unescape(re.search(r'<form [^>]*action="([^"]+)"', page)[1])
            page = self.visit(post, form(**{'password-new': new, 'password-confirm': confirm, 'login': ''}))
            self.assertTrue(expected in page, 'Expected Vietnamese response: ' + expected)
        self.assertTrue('content="3;url=/login"' in page and 'href="/login"' in page)
        self.assertFalse('name="password-new"' in self.visit(link))


if __name__ == '__main__':
    unittest.main()
