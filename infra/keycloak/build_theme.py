"""Package only the HOFF sign-in styles, fonts and Keycloak templates for a read-only mount."""
import argparse
from pathlib import Path
import re
import shutil

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def build(destination):
    source = (ROOT / 'apps/web/app/globals.css').read_text(encoding='utf-8')
    # Fail a build if the shared login selectors change rather than shipping a broken layout.
    def section(start, end):
        first = source.index('\n.' + start + ' {')
        return source[first:source.index('\n.' + end + ' {', first)]

    styles = (section('login-page', 'login-language') + section('login-field', 'login-options')
              + section('login-notice', 'login-install'))
    variables = dict(re.findall(r'^  (--[\w-]+): ([^;]+);', source.split('}', 1)[0], re.M))
    names = sorted(set(re.findall(r'var\((--[\w-]+)\)', styles)))
    tokens = ':root {\n' + ''.join(f'  {name}: {variables[name]};\n' for name in names) + '}\n'
    fonts = ROOT / 'node_modules/@fontsource-variable/inter-tight'
    blocks = [block for block in (fonts / 'wght.css').read_text().split('\n\n')
              if re.search(r'inter-tight-(?:vietnamese|latin|latin-ext)-wght-normal', block)]
    if len(blocks) != 3:
        raise ValueError('Thiếu phông chữ Inter Tight cho tiếng Việt')
    output = destination / 'hoffice'
    shutil.copytree(HERE / 'hoffice', output)
    resources = output / 'login/resources'
    (resources / 'files').mkdir()
    for block in blocks:
        filename = re.search(r'files/([\w.-]+\.woff2)', block).group(1)
        shutil.copyfile(fonts / 'files' / filename, resources / 'files' / filename)
    shutil.copyfile(fonts / 'LICENSE', resources / 'files/LICENSE')
    (resources / 'login.css').write_text('\n'.join(blocks) + '\n' + tokens + styles, encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path, help='New output directory for this version')
    build(parser.parse_args().destination)
