import { describe, expect, it } from 'vitest';
import { resolveApplicationRuntime } from '../developmentMode';
describe('application runtime selection', () => {
  it.each([true, false])('selects API explicitly for development and build (DEV=%s)', dev => {
    for (const origin of ['http://localhost:5190', 'http://localhost:5173', 'https://example.test']) {
      expect(resolveApplicationRuntime('api', dev, origin)).toBe('api');
    }
  });
  it.each([true, false])('uses mock for explicit local bandup mode (DEV=%s)', dev => {
    for (const origin of ['http://localhost:5190', 'http://localhost:3000']) expect(resolveApplicationRuntime('bandup', dev, origin)).toBe('mock');
  });
  it('blocks all remote, wrong-origin and unconfigured production compositions', () => {
    for (const origin of ['https://example.test', 'http://127.0.0.1:5190', 'http://localhost:5173']) expect(resolveApplicationRuntime('bandup', false, origin)).toBe('blocked');
    expect(resolveApplicationRuntime('production', false, 'http://localhost:5190')).toBe('blocked');
    expect(resolveApplicationRuntime('production', false, 'http://localhost:5173')).toBe('blocked');
    expect(resolveApplicationRuntime('development', false, 'http://localhost:5173')).toBe('blocked');
  });
  it('keeps legacy storage reachable only at the explicit old development origin', () => {
    expect(resolveApplicationRuntime('development', true, 'http://localhost:5173')).toBe('legacy');
    expect(resolveApplicationRuntime('development', true, 'http://localhost:5190')).toBe('blocked');
  });
});
