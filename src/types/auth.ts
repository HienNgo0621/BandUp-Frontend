import type { AppRole } from './common';
import type { User } from './user';
import type { DomainError, Result } from '../services/domain/contracts';

export interface AuthSession { userId: string; role: AppRole; issuedAt: number }
export type AuthResult = { ok: true; user: User; session: AuthSession } | {
  ok: false; reason: 'not-found' | 'invalid-credentials' | 'blocked' | 'pending' | 'unavailable'; error?: DomainError;
};
export type RegistrationResult = { ok: true; user: User } | { ok: false; created: boolean; error: DomainError };
export interface AuthContextValue {
  user: User | null;
  role: AppRole | 'guest';
  isAuthenticated: boolean;
  login: (userIdOrEmail: string, password: string) => Promise<AuthResult>;
  logout: () => void | Promise<Result<void>>;
  logoutPending?: boolean;
  register?: (email: string, password: string, displayName?: string) => Promise<RegistrationResult>;
  registerTeacher?: (email:string,password:string,displayName:string)=>Promise<RegistrationResult>;
  refreshProfile?:()=>Promise<Result<User>>;
  updateDisplayName?: (name: string, signal?: AbortSignal) => Promise<Result<User>>;
  /** @deprecated Kept optional solely for older test and integration fixtures. */
  switchDemoAccount?: (userId: string) => Promise<AuthResult>;
}
