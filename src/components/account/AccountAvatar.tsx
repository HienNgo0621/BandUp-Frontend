import {remote} from '../../services/adapters/common';
import { useState } from 'react';
import { isAvatarDataUrl } from '../../services/domain/avatar';

export function AccountAvatar({ name, photo, className }: { name: string; photo?: string | null; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase() || '?';
  const src=isAvatarDataUrl(photo)?photo:remote(photo);
  return <span className={`${className} account-avatar-image`} aria-hidden="true">{src && src!==failed ? <img src={src} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(src)}/> : initials}</span>;
}
