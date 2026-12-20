import { isAvatarDataUrl } from '../domain/avatar';

export const AVATAR_MAX_FILE_SIZE = 5 * 1024 * 1024;
export const AVATAR_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export function matchesImageHeader(type: string, bytes: Uint8Array): boolean {
  if (type === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === 'image/png') return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  if (type === 'image/webp') return String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP';
  return false;
}
/** Decode, center crop and re-encode a local raster file; do not retain metadata or the original. */
export async function prepareAvatar(file: File): Promise<string> {
  if (!AVATAR_FILE_TYPES.some(type=>type===file.type) || !file.size || file.size > AVATAR_MAX_FILE_SIZE)
    throw new Error('Choose a JPG, PNG or WebP image up to 5 MB.');
  if (!matchesImageHeader(file.type, new Uint8Array(await file.slice(0,12).arrayBuffer()))) throw new Error('This file is not a supported image.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url;
    try { await image.decode(); } catch { throw new Error('This image could not be opened.'); }
    const w=image.naturalWidth,h=image.naturalHeight;
    if (!w || !h || w>8192 || h>8192 || w*h>32_000_000) throw new Error('Choose an image with smaller dimensions.');
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
    const context=canvas.getContext('2d');if(!context)throw new Error('Image processing is unavailable in this browser.');
    const size=Math.min(w,h);context.fillStyle='#ffffff';context.fillRect(0,0,256,256);
    context.drawImage(image,(w-size)/2,(h-size)/2,size,size,0,0,256,256);
    const result=canvas.toDataURL('image/jpeg',0.8);
    if(!isAvatarDataUrl(result))throw new Error('This photo could not be prepared. Try another image.');
    return result;
  } finally { URL.revokeObjectURL(url); }
}
