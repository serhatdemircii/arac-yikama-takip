import { main } from './gunSonu';
main().then(() => process.exit(0), (e) => { console.error((e as Error).message); process.exit(1); });
