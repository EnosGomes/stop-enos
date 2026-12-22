#!/usr/bin/env python3
"""Monta e assina o APK sem o Android Studio.

Precisa de: JDK 11+, Node, `pip install cryptography` e um jar com o dx do Android (variável DX_JAR).
Uso: DX_JAR=/caminho/dx.jar python3 android/ferramentas/montar_apk.py saida.apk
"""
import datetime, hashlib, os, pathlib, struct, subprocess, sys, tempfile, zipfile
import xml.etree.ElementTree as ET
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.x509.oid import NameOID

AQUI = pathlib.Path(__file__).resolve().parent
MAIN = AQUI.parent / 'app/src/main'
NS = 'http://schemas.android.com/apk/res/android'
# Números públicos e fixos dos atributos do Android.
ATTR = dict(theme=0x01010000, label=0x01010001, icon=0x01010002, name=0x01010003, exported=0x01010010, launchMode=0x0101001d,
            screenOrientation=0x0101001e, configChanges=0x0101001f, minSdkVersion=0x0101020c, versionCode=0x0101021b,
            versionName=0x0101021c, targetSdkVersion=0x01010270, allowBackup=0x01010280, required=0x0101028e,
            hardwareAccelerated=0x010102d3, banner=0x010103f2, isGame=0x010103f4, usesCleartextTraffic=0x010104ec)
ESTILO = {'@android:style/Theme.Black.NoTitleBar.Fullscreen': 0x0103000a}
ENUM = {'launchMode': {'singleTask': 2}, 'screenOrientation': {'landscape': 0}}
MUDANCAS = dict(keyboard=0x10, keyboardHidden=0x20, navigation=0x40, orientation=0x80, screenLayout=0x100, uiMode=0x200,
                screenSize=0x400, smallestScreenSize=0x800, density=0x1000)
NADA = 0xffffffff


def pool(textos):
    dados, pos = b'', []
    for t in textos:
        pos.append(len(dados))
        u = t.encode('utf-16le')
        dados += struct.pack('<H', len(u) // 2) + u + b'\0\0'
    dados += b'\0' * (-len(dados) % 4)
    ini = 28 + 4 * len(textos)
    return struct.pack('<HHIIIIII', 1, 28, ini + len(dados), len(textos), 0, 0, ini, 0) + struct.pack(f'<{len(pos)}I', *pos) + dados


def manifesto(recursos):
    ET.register_namespace('android', NS)
    raiz = ET.parse(MAIN / 'AndroidManifest.xml').getroot()
    # Nomes de atributos vêm primeiro no pool, na ordem dos números deles.
    usados = sorted({a.split('}')[1] for e in raiz.iter() for a in e.attrib if a.startswith('{')}, key=ATTR.__getitem__)
    textos = list(usados)

    def s(t):
        # Textos comuns nunca reaproveitam a parte dos atributos.
        if t not in textos[len(usados):]:
            textos.append(t)
        return textos.index(t, len(usados))

    def valor(n, v):
        if v.startswith('@android:'): return 1, ESTILO[v]
        if v.startswith('@drawable/'): return 1, recursos[v[10:]]
        if n == 'configChanges': return 0x11, sum(MUDANCAS[x] for x in v.split('|'))
        if n in ENUM: return 0x10, ENUM[n][v]
        if v in ('true', 'false'): return 0x12, NADA if v == 'true' else 0
        if v.isdigit() and n != 'versionName': return 0x10, int(v)
        return 3, s(v)

    corpo = b''
    prefixo, uri = s('android'), s(NS)

    def no(tipo, dados):
        return struct.pack('<HHIII', tipo, 16, 16 + len(dados), 1, NADA) + dados

    def andar(e):
        nonlocal corpo
        lista = []
        for a, v in e.attrib.items():
            if a.startswith('{'):
                n = a.split('}')[1]
                t, d = valor(n, v)
                lista.append((ATTR[n], uri, usados.index(n), t, d))
            else:
                lista.append((NADA, NADA, s(a), 3, s(v)))
        lista.sort()
        b = struct.pack('<IIHHHHHH', NADA, s(e.tag), 20, 20, len(lista), 0, 0, 0)
        for _, u, n, t, d in lista:
            b += struct.pack('<IIIHBBI', u, n, d if t == 3 else NADA, 8, 0, t, d)
        corpo += no(0x102, b)
        for f in e: andar(f)
        corpo += no(0x103, struct.pack('<II', NADA, s(e.tag)))

    corpo += no(0x100, struct.pack('<II', prefixo, uri))
    andar(raiz)
    corpo += no(0x101, struct.pack('<II', prefixo, uri))
    mapa = struct.pack(f'<HHI{len(usados)}I', 0x180, 8, 8 + 4 * len(usados), *[ATTR[n] for n in usados])
    tudo = pool(textos) + mapa + corpo
    return struct.pack('<HHI', 3, 8, 8 + len(tudo)) + tudo, raiz.get('package')


def tabela(pacote, nomes, arquivos):
    config = bytearray(64)
    struct.pack_into('<I', config, 0, 64)
    struct.pack_into('<H', config, 14, 640)  # xxxhdpi
    struct.pack_into('<H', config, 24, 4)
    n = len(nomes)
    spec = struct.pack(f'<HHIBBHI{n}I', 0x202, 16, 16 + 4 * n, 1, 0, 0, n, *[0x100] * n)
    entradas = b''.join(struct.pack('<HHIHBBI', 8, 0, i, 8, 0, 3, i) for i in range(n))
    ini = 84 + 4 * n
    tipo = struct.pack('<HHIBBHII', 0x201, 84, ini + len(entradas), 1, 0, 0, n, ini) + bytes(config) + struct.pack(f'<{n}I', *[16 * i for i in range(n)]) + entradas
    tipos, chaves = pool(['drawable']), pool(nomes)
    nome = pacote.encode('utf-16le').ljust(256, b'\0')
    dentro = tipos + chaves + spec + tipo
    pac = struct.pack('<HHII', 0x200, 288, 288 + len(dentro), 0x7f) + nome + struct.pack('<IIIII', 288, 1, 288 + len(tipos), n, 0) + dentro
    tudo = pool(arquivos) + pac
    return struct.pack('<HHII', 2, 12, 12 + len(tudo), 1) + tudo


def bytecode(tmp):
    stubs, sc, cl = tmp / 'stubs', tmp / 'sc', tmp / 'cl'
    subprocess.run([sys.executable, AQUI / 'stubs.py', stubs], check=True)
    javac = ['javac', '--release', '8', '-Xlint:-options', '-encoding', 'UTF-8', '-d']
    subprocess.run([*javac, sc, *stubs.rglob('*.java')], check=True)
    subprocess.run([*javac, cl, '-cp', sc, *(MAIN / 'java').rglob('*.java')], check=True)
    # O dx lê até o formato do Java 7. O código não usa nada do 8, então basta trocar o número da versão.
    for c in cl.rglob('*.class'):
        b = bytearray(c.read_bytes())
        assert b'java/lang/invoke' not in b, f'{c.name} usa lambda ou outro recurso do Java 8'
        b[6:8] = (51).to_bytes(2, 'big')
        c.write_bytes(b)
    subprocess.run(['java', '-cp', os.environ['DX_JAR'], 'com.android.dx.command.Main', '--dex', f'--output={tmp}/classes.dex', cl], check=True)
    return (tmp / 'classes.dex').read_bytes()


def empacotar(destino, itens):
    with zipfile.ZipFile(destino, 'w') as z:
        for nome, dados, comprime in itens:
            i = zipfile.ZipInfo(nome, (2026, 1, 1, 0, 0, 0))
            i.compress_type = zipfile.ZIP_DEFLATED if comprime else zipfile.ZIP_STORED
            i.external_attr = 0o644 << 16
            if not comprime:  # o Android lê direto do arquivo: alinha em 4 bytes
                falta = -(z.fp.tell() + 30 + len(nome.encode())) % 4
                i.extra = b'\0' * falta
            z.writestr(i, dados)


def chave():
    pasta = AQUI.parent / 'chave'
    fk, fc = pasta / 'chave.pem', pasta / 'certificado.der'
    if not fk.exists():
        pasta.mkdir(exist_ok=True)
        k = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        nome = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'Stop TV')])
        ini = datetime.datetime(2026, 1, 1)
        c = (x509.CertificateBuilder().subject_name(nome).issuer_name(nome).public_key(k.public_key()).serial_number(x509.random_serial_number())
             .not_valid_before(ini).not_valid_after(ini + datetime.timedelta(days=365 * 30)).sign(k, hashes.SHA256()))
        fk.write_bytes(k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        fk.chmod(0o600)
        fc.write_bytes(c.public_bytes(serialization.Encoding.DER))
    return serialization.load_pem_private_key(fk.read_bytes(), None), fc.read_bytes()


def assinar(arquivo):
    """Assinatura do APK, esquema v2."""
    k, cert = chave()
    apk = arquivo.read_bytes()
    fim = apk.rindex(b'PK\5\6')
    cd = struct.unpack_from('<I', apk, fim + 16)[0]
    pedacos = [parte[i:i + 2**20] for parte in (apk[:cd], apk[cd:fim], apk[fim:]) for i in range(0, len(parte), 2**20)]
    resumos = b''.join(hashlib.sha256(b'\xa5' + struct.pack('<I', len(p)) + p).digest() for p in pedacos)
    resumo = hashlib.sha256(b'\x5a' + struct.pack('<I', len(pedacos)) + resumos).digest()
    lp = lambda b: struct.pack('<I', len(b)) + b
    ALG = 0x0103  # RSA PKCS#1 v1.5 com SHA-256
    dados = lp(lp(struct.pack('<I', ALG) + lp(resumo))) + lp(lp(cert)) + lp(b'')
    firma = k.sign(dados, padding.PKCS1v15(), hashes.SHA256())
    publica = k.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    v2 = lp(lp(lp(dados) + lp(lp(struct.pack('<I', ALG) + lp(firma))) + lp(publica)))
    par = struct.pack('<QI', len(v2) + 4, 0x7109871a) + v2
    tam = len(par) + 24
    bloco = struct.pack('<Q', tam) + par + struct.pack('<Q', tam) + b'APK Sig Block 42'
    novo_fim = bytearray(apk[fim:])
    struct.pack_into('<I', novo_fim, 16, cd + len(bloco))
    arquivo.write_bytes(apk[:cd] + bloco + apk[cd:fim] + novo_fim)


def main():
    destino = pathlib.Path(sys.argv[1]).resolve()
    subprocess.run(['node', AQUI / 'montar_www.mjs'], check=True)
    imagens = sorted((MAIN / 'res/drawable-xxxhdpi').glob('*.png'))
    nomes = [i.stem for i in imagens]
    caminhos = [f'res/drawable-xxxhdpi-v4/{i.name}' for i in imagens]
    xml, pacote = manifesto({n: 0x7f010000 + i for i, n in enumerate(nomes)})
    with tempfile.TemporaryDirectory() as t:
        dex = bytecode(pathlib.Path(t))
    itens = [('AndroidManifest.xml', xml, True), ('classes.dex', dex, True), ('resources.arsc', tabela(pacote, nomes, caminhos), False)]
    itens += [(c, i.read_bytes(), False) for c, i in zip(caminhos, imagens)]
    assets = MAIN / 'assets'
    itens += [(f'assets/{f.relative_to(assets).as_posix()}', f.read_bytes(), f.suffix != '.woff2') for f in sorted(assets.rglob('*')) if f.is_file()]
    empacotar(destino, itens)
    assinar(destino)
    print(destino, destino.stat().st_size, 'bytes')


main()
