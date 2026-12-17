import { failure, type Result } from '../domain/contracts';
import type { HttpTransport } from '../http/httpTransport';
import { cancelled, waitForRequest } from '../http/requestAbort';

const mediaRules = {
  IMAGE: { types: ['image/jpeg', 'image/png', 'image/webp'], max: 5 * 1024 ** 2 },
  AUDIO: { types: ['audio/mpeg', 'audio/mp4'], max: 30 * 1024 ** 2 },
};
export type AdminMediaKind = keyof typeof mediaRules;

function httpsUrl(value: unknown) {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash ? value : undefined;
  } catch { return undefined; }
}

const invalid = () => failure('invalid-response', 'The upload authorization could not be verified.');
function decodeUpload(value: unknown) {
  if (!value || typeof value !== 'object' || !('method' in value) || value.method !== 'PUT' ||
      !('headers' in value) || !value.headers || typeof value.headers !== 'object' || Array.isArray(value.headers) ||
      !('expiresAt' in value) || typeof value.expiresAt !== 'string' || !('url' in value) || !('uploadUrl' in value)) return invalid();
  const uploadUrl = httpsUrl(value.uploadUrl);
  const publicUrl = httpsUrl(value.url);
  const expires = Date.parse(value.expiresAt);
  if (!uploadUrl || !publicUrl || new URL(publicUrl).search || publicUrl.length>2048 || !Number.isFinite(expires)) return invalid();
  const headers = new Headers();
  for (const [name, header] of Object.entries(value.headers)) {
    // Credentials and browser-controlled request headers must never cross the storage boundary.
    if (typeof header !== 'string' || /^(authorization|cookie2?|proxy-.*|sec-.*|x-bandup-.*|host|origin|referer|content-length|connection)$/i.test(name)) return invalid();
    try { headers.set(name, header); } catch { return invalid(); }
  }
  return { ok: true as const, value: { uploadUrl, publicUrl, expires, headers } };
}

export function createApiMediaUploads(
  transport: HttpTransport,
  authorize: (signal?: AbortSignal) => Promise<Result<unknown>>,
  isCurrent: () => boolean,
  storageFetch: (url:string, init:RequestInit)=>Promise<Response> = (url,init)=>globalThis.fetch(url,init),
) {
  return {
    async upload(kind: AdminMediaKind, file: File, signal?: AbortSignal): Promise<Result<string>> {
      const rule = mediaRules[kind];
      if (!rule.types.includes(file.type) || file.size < 1 || file.size > rule.max) {
        return failure('validation', kind === 'IMAGE' ? 'Choose a JPG, PNG or WebP image up to 5 MB.' : 'Choose an MP3 or M4A audio file up to 30 MB.');
      }
      const allowed = await authorize(signal);
      if (!allowed.ok) return allowed;
      if (signal?.aborted || !isCurrent()) return cancelled();
      const authorization = await transport.request({
        path: '/admin/uploads', method: 'POST', body: { kind, contentType: file.type, size: file.size },
        signal, decode: decodeUpload,
      });
      if (!authorization.ok) return authorization;
      if (signal?.aborted || !isCurrent()) return cancelled();
      const { uploadUrl, publicUrl, headers, expires } = authorization.value;
      if (expires <= Date.now()) return failure('request-timeout', 'The upload authorization expired. Choose the file again.', true);
      const controller = new AbortController();
      const stop = () => controller.abort();
      signal?.addEventListener('abort', stop, { once: true });
      const timer = setTimeout(stop, Math.min(expires - Date.now(), 5 * 60_000));
      try {
        return await waitForRequest(controller.signal, async () => {
          try {
            const response = await storageFetch(uploadUrl, { method: 'PUT', headers, body: file, signal: controller.signal,
              credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
            if (controller.signal.aborted || !isCurrent()) return cancelled();
            return response.ok ? { ok: true, value: publicUrl } : failure('http-failed', 'Storage did not confirm the upload. The file was not attached.');
          } catch {
            return failure('network-failed', 'The upload could not be confirmed. The file was not attached.', true);
          }
        }, () => signal?.aborted || !isCurrent() ? cancelled()
          : failure('request-timeout', 'The upload expired before storage confirmed it. The file was not attached.', true));
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
      }
    },
  };
}

export type ApiMediaUploads = ReturnType<typeof createApiMediaUploads>;
