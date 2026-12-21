import { useState } from 'react';
import { remote } from '../../services/adapters/common';

export function ForumAvatar({
  name,
  url,
  className,
}: {
  name?: string;
  url?: unknown;
  className: string;
}) {
  const safe = remote(url);

  return (
    <AvatarImage
      key={safe ?? ''}
      name={name}
      url={safe}
      className={className}
    />
  );
}

function AvatarImage({
  name,
  url,
  className,
}: {
  name?: string;
  url?: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <span
      className={className + ' bu-forum-avatar'}
      aria-hidden="true"
    >
      {url && !failed ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        name?.trim().slice(0, 2).toUpperCase() || '?'
      )}
    </span>
  );
}
