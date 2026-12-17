import { useState } from 'react';
import { isAvatarDataUrl } from '../../services/domain/avatar';

export function AccountAvatar({ name, photo, avatarUrl, className }: { name: string; photo?: string | null; avatarUrl?: string | null; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase() || '?';
  const source = isAvatarDataUrl(photo) ? photo : avatarUrl && /^https:\/\//i.test(avatarUrl) ? avatarUrl : null;
  return <span className={`${className} account-avatar-image`} aria-hidden="true">{source && source!==failed ? <img src={source} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(source)}/> : initials}</span>;
}
