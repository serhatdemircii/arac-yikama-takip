import { main } from './sifreSifirla';
main(process.argv[2] ?? '').then(
  (p) => { process.stdout.write(`${p}\n`); process.exit(0); },
  (e) => { console.error((e as Error).message); process.exit(1); },
);
