// Mock avatar payload only. Production upload validation belongs to the server.
export const AVATAR_MAX_DATA_LENGTH = 100_000;
export function isAvatarDataUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > AVATAR_MAX_DATA_LENGTH || !value.startsWith('data:image/jpeg;base64,')) return false;
  const data = value.slice('data:image/jpeg;base64,'.length);
  if (!data || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  try {
    const bytes = atob(data);
    return btoa(bytes) === data && bytes.length > 4 && bytes.charCodeAt(0) === 255 && bytes.charCodeAt(1) === 216 && bytes.charCodeAt(2) === 255 && bytes.charCodeAt(bytes.length - 2) === 255 && bytes.charCodeAt(bytes.length - 1) === 217;
  } catch { return false; }
}
