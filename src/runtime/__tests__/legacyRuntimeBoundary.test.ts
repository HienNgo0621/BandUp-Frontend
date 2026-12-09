import { afterEach, describe, expect, it, vi } from 'vitest';
import { appDataService } from '../../services/appDataService';
import { developmentOrigin, resolveApplicationRuntime } from '../developmentMode';
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe('legacy and mock storage boundaries', () => {
  it('uses an explicit legacy origin for the DOM regression suites', () => {
    expect(window.location.origin).toBe('http://localhost:5173');
    expect(developmentOrigin()).toBe(false);
  });
  it('handles a partial window without a location without throwing', () => {
    vi.stubGlobal('window', {});
    expect(developmentOrigin()).toBe(false);
  });
  it.each(['http://localhost:3000', 'http://localhost:5190'])('does not open legacy storage at %s', origin => {
    const getItem = vi.fn(), setItem = vi.fn();
    vi.stubGlobal('window', { location: { origin }, localStorage: { getItem, setItem } });
    expect(developmentOrigin()).toBe(true);
    expect(() => appDataService.load()).toThrow('Legacy data is unavailable');
    expect(appDataService.update(current => current)).toBeNull();
    expect(getItem).not.toHaveBeenCalled(); expect(setItem).not.toHaveBeenCalled();
    expect(resolveApplicationRuntime('bandup', false, origin)).toBe('mock');
  });
  it('also refuses legacy reads in bandup mode at the old origin', () => {
    vi.stubEnv('MODE', 'bandup');
    const getItem = vi.fn(); vi.stubGlobal('window', { location: { origin: 'http://localhost:5173' }, localStorage: { getItem } });
    expect(() => appDataService.load()).toThrow('Legacy data is unavailable');
    expect(getItem).not.toHaveBeenCalled();
  });
});
