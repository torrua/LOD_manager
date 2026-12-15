import type { DataAdapter } from './types';
import { TauriAdapter } from './tauriAdapter';
import { HttpAdapter } from './httpAdapter';

export * from './types';
export * from './cache';

export const isTauri: boolean =
  typeof window !== 'undefined' &&
  ('__TAURI_INTERNALS__' in window || ('isTauri' in window && Boolean(window.isTauri)));

export const isTelegram: boolean =
  !isTauri &&
  typeof window !== 'undefined' &&
  Boolean(window.Telegram?.WebApp?.initData && window.Telegram.WebApp.initData.length > 0);

export const isWeb: boolean = !isTauri && !isTelegram;

export function isRemoteApiMode(): boolean {
  if (!isTauri) return true;
  return typeof window !== 'undefined' && localStorage.getItem('lod_use_remote_api') === '1';
}

export function setRemoteApiMode(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    if (enabled) {
      localStorage.setItem('lod_use_remote_api', '1');
    } else {
      localStorage.removeItem('lod_use_remote_api');
    }
  }
}

const tauriAdapter = new TauriAdapter();
const httpAdapter = new HttpAdapter();

function activeAdapter(): DataAdapter {
  return isRemoteApiMode() ? httpAdapter : tauriAdapter;
}

export const adapter: DataAdapter = new Proxy({} as DataAdapter, {
  get(_target, prop) {
    const target = activeAdapter();
    const value = Reflect.get(target, prop, target);
    return typeof value === 'function' ? value.bind(target) : value;
  },
  set(_target, prop, value) {
    return Reflect.set(activeAdapter(), prop, value);
  },
});
