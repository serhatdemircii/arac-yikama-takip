"""Android imza anahtarını bir paroladan (ANDROID_SIGNING_SEED) her seferinde AYNI olacak şekilde üretir.

Neden: güncellemelerin tabletteki verinin üzerine kurulabilmesi için her APK aynı sertifikayla imzalanmalı.
Anahtar dosyası depoda tutulmaz; yalnızca GitHub gizlisi olan parola tutulur.
RSA anahtarı paroladan türetilen bir sayı üretecinden; sertifika imzası (RSA PKCS#1 v1.5) belirlenimcidir,
bu yüzden aynı parola her zaman bayt bayt aynı sertifikayı verir.

Kullanım: ANDROID_SIGNING_SEED=... python3 scripts/android-keystore.py <cikti.p12>
Çıktı: anahtar deposu parolası ve sertifika SHA-256 parmak izi (stdout, KEY=DEĞER satırları).
"""
import datetime
import hashlib
import hmac
import os
import sys

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

E = 65537
SMALL_PRIMES = [p for p in range(3, 2000) if all(p % d for d in range(2, int(p ** 0.5) + 1))]


class Drbg:
    def __init__(self, seed: bytes):
        self.key = hashlib.sha256(b'yikama-takip-android-v1|' + seed).digest()
        self.ctr = 0

    def take(self, n: int) -> bytes:
        out = b''
        while len(out) < n:
            self.ctr += 1
            out += hmac.new(self.key, self.ctr.to_bytes(8, 'big'), hashlib.sha256).digest()
        return out[:n]

    def number(self, bits: int) -> int:
        return int.from_bytes(self.take(bits // 8), 'big')


def probably_prime(n: int, rng: Drbg, rounds: int = 40) -> bool:
    if any(n % p == 0 for p in SMALL_PRIMES):
        return False
    d, s = n - 1, 0
    while d % 2 == 0:
        d, s = d // 2, s + 1
    for _ in range(rounds):
        a = 2 + rng.number(1024) % (n - 3)
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def prime(rng: Drbg, bits: int) -> int:
    while True:
        c = rng.number(bits) | (1 << (bits - 1)) | (1 << (bits - 2)) | 1
        if (c - 1) % E != 0 and probably_prime(c, rng):
            return c


def build(seed: str):
    rng = Drbg(seed.encode())
    while True:
        p, q = prime(rng, 1024), prime(rng, 1024)
        if p != q and (p * q).bit_length() == 2048:
            break
    if p < q:
        p, q = q, p
    n = p * q
    d = pow(E, -1, (p - 1) * (q - 1))
    key = rsa.RSAPrivateNumbers(p, q, d, d % (p - 1), d % (q - 1), pow(q, -1, p), rsa.RSAPublicNumbers(E, n)).private_key()
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'Yikama Takip'), x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'Yikama Takip')])
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(1)
            .not_valid_before(datetime.datetime(2026, 1, 1, tzinfo=datetime.timezone.utc))
            .not_valid_after(datetime.datetime(2076, 1, 1, tzinfo=datetime.timezone.utc))
            .sign(key, hashes.SHA256()))
    password = hashlib.sha256(b'store|' + seed.encode()).hexdigest()[:32]
    return key, cert, password


def main():
    seed = os.environ.get('ANDROID_SIGNING_SEED', '')
    if len(seed) < 12:
        sys.exit(f'ANDROID_SIGNING_SEED en az 12 karakter olmalı (şu an {len(seed)} karakter).')
    key, cert, password = build(seed)
    data = pkcs12.serialize_key_and_certificates(b'yikama', key, cert, None, serialization.BestAvailableEncryption(password.encode()))
    with open(sys.argv[1], 'wb') as f:
        f.write(data)
    print(f'KEYSTORE_PASSWORD={password}')
    print(f'CERT_SHA256={cert.fingerprint(hashes.SHA256()).hex()}')


if __name__ == '__main__':
    main()
