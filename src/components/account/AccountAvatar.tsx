import { useState } from 'react';
import { isAvatarDataUrl } from '../../services/domain/avatar';

export function AccountAvatar({ name, photo, className }: { name: string; photo?: string | null; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase() || '?';
  return <span className={`${className} account-avatar-image`} aria-hidden="true">{isAvatarDataUrl(photo) && photo!==failed ? <img src={photo} alt="" onError={()=>setFailed(photo)}/> : initials}</span>;
}
