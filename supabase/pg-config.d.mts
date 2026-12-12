import type { PoolConfig } from 'pg';
export function pgConfig(url: string | undefined, extra?: PoolConfig): PoolConfig;
