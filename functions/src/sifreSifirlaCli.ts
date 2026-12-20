import { main } from './sifreSifirla';
main(process.argv[2] ?? '', process.argv[3] === 'true').then(
  () => { console.log('Şifre değiştirildi. Kişi YENI_SIFRE gizlisine yazdığınız şifreyle giriş yapabilir.'); process.exit(0); },
  (e) => { console.error((e as Error).message); process.exit(1); },
);
