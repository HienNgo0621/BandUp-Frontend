import type { AccountStatus, AppRole, BaseEntity, JsonValue } from './common';

export interface UserProfile {
  shortName?: string;
  label?: string;
  joinedAt?: number;
  /** Bounded local mock raster; production media uses a server contract. */
  avatarDataUrl?: string;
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
