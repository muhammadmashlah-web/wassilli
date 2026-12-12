import { isDemoMode } from '@/config/env';
import type { DataProvider } from './types';
import { createDemoProvider } from './demo';

let instance: Promise<DataProvider> | null = null;

/** Returns the active backend: Supabase if configured, otherwise the demo backend. */
export function getProvider(): Promise<DataProvider> {
  if (!instance) {
    instance = isDemoMode ? Promise.resolve(createDemoProvider()) : import('./supabase').then((m) => m.createSupabaseProvider());
  }
  return instance;
}

export * from './types';
