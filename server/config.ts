import { resolve } from 'node:path';
export const databaseFile = resolve(process.env.DATABASE_PATH || 'data/doorlist.sqlite');
