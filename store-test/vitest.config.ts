import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { name: 'store', include: ['*.test.ts'], testTimeout: 30000, fileParallelism: false } });
