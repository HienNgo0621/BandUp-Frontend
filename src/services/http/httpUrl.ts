import { failure, type Result } from '../domain/contracts';

const relativeOrigin = 'https://relative.invalid';

export function createHttpUrlResolver(baseUrl: string): Result<(path: string) => Result<{ url: string; endpoint: string }>> {
  const relative = baseUrl.startsWith('/');
  let base: URL;
  try {
    if (baseUrl.startsWith('//') || /[\\\s?#]/.test(baseUrl)) throw new Error();
    base = relative ? new URL(baseUrl, relativeOrigin) : new URL(baseUrl);
    if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password) throw new Error();
    if (!base.pathname.endsWith('/')) base.pathname += '/';
  } catch {
    return failure('validation', 'A valid service address is required.');
  }

  const basePath = base.pathname.slice(0, -1);
  return { ok: true, value: (path) => {
    try {
      if (!path || path !== path.trim() || path.startsWith('//') || /[\\\t\r\n#]/.test(path) || /^[a-z][a-z0-9+.-]*:/i.test(path)) throw new Error();
      const resource = path.startsWith('/') ? path : `/${path}`;
      const prefixed = resource.startsWith(base.pathname) || resource.split('?', 1)[0] === basePath;
      const url = prefixed ? new URL(resource, base.origin) : new URL(resource.slice(1), base);
      if (url.origin !== base.origin || (url.pathname !== basePath && !url.pathname.startsWith(base.pathname))) throw new Error();
      const endpoint = `/${url.pathname.slice(base.pathname.length)}`;
      return { ok: true, value: { url: relative ? `${url.pathname}${url.search}` : url.href, endpoint } };
    } catch {
      return failure('validation', 'A valid service resource is required.');
    }
  } };
}
