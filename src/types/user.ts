import type { AccountStatus, AppRole, BaseEntity, JsonValue } from './common';

export interface UserProfile {
  shortName?: string;
  label?: string;
  joinedAt?: number;
  /** Legacy UI photo field: local raster in mock mode, persisted HTTPS URL in API mode. */
  avatarDataUrl?: string;
  /** Backend avatar URL, null when no photo is set. */
  avatarUrl?: string | null;
  details?: Record<string, JsonValue>;
  [key: string]: JsonValue | undefined;
}

export interface User extends BaseEntity {
  id: string;
  name: string;
  email?: string;
  role: AppRole;
  status: AccountStatus;
  teacherStatus?: 'NONE'|'PENDING'|'APPROVED'|'REJECTED'|null;
  verified?: boolean;
  label: string;
  profile?: UserProfile;
}
