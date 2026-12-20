import type { AuthSession } from '../types/auth';
import type { User } from '../types/user';
import type { DomainSnapshot } from '../services/domain/schema';
import type { StorageAdapter } from '../services/storage/localStorageService';
import { hashPassword, verifyPassword } from '../services/auth/passwordService';
import { credentialKey, isRegisteredStudent, isRegisteredTeacher } from './developmentAccounts';
import { DEV_IDS, DEV_PASSWORD, sessionUser } from './developmentData';

type Credentials = Pick<StorageAdapter, 'getItem' | 'setItem'>;
export type SecurityTicket = { session: AuthSession; generation: number };
export interface AccountSecurity { changePassword(current: string, next: string): Promise<void> }
function storedCredential(user: User, credentials: Pick<Credentials,'getItem'>): string | null {
  return credentials.getItem(credentialKey(user.id));
}
function fixture(user: User): boolean { return DEV_IDS.some(id=>id===user.id); }
export async function verifyDevelopmentPassword(user: User, password: string, credentials: Pick<Credentials,'getItem'>): Promise<boolean> {
  try {
    if (!fixture(user) && !(isRegisteredStudent(user.id)&&user.role==='student') && !(isRegisteredTeacher(user.id)&&user.role==='teacher')) return false;
    const hash=storedCredential(user,credentials);
    const valid=hash===null ? fixture(user)&&password===DEV_PASSWORD : await verifyPassword(password,hash);
    return valid && storedCredential(user,credentials)===hash;
  } catch { return false; }
}
// Browser mock only; the server must enforce reauthentication and session revocation.
export function createAccountSecurity({ readSnapshot, credentials, ticket }: {
  readSnapshot:()=>Promise<DomainSnapshot>; credentials:Credentials; ticket:()=>SecurityTicket|null;
}): AccountSecurity {
  let busy=false;
  const unavailable=()=>new Error('Your account changed or could not be verified. Sign in again and retry.');
  const same=(a:SecurityTicket|null,b:SecurityTicket)=>a!==null&&a.generation===b.generation&&a.session.userId===b.session.userId&&a.session.role===b.session.role&&a.session.issuedAt===b.session.issuedAt;
  return { async changePassword(current,next) {
    const start=ticket();if(!start||busy)throw unavailable();busy=true;
    try {
      if(next.length<8||!/[A-Za-z]/.test(next)||!/\d/.test(next))throw new Error('Use at least 8 characters, including a letter and a number.');
      if(current===next)throw new Error('Choose a different new password.');
      const snapshot=await readSnapshot();const user=sessionUser(snapshot,start.session);
      if(!same(ticket(),start)||!user)throw unavailable();
      const previous=storedCredential(user,credentials);
      if(!await verifyDevelopmentPassword(user,current,credentials))throw new Error('Current password is incorrect.');
      const hash=await hashPassword(next);
      const latest=await readSnapshot();const active=sessionUser(latest,start.session);
      if(!same(ticket(),start)||!active||active.id!==user.id||active.role!==user.role||storedCredential(user,credentials)!==previous)throw unavailable();
      // Only the current account's credential is changed. No domain snapshot write.
      try { credentials.setItem(credentialKey(user.id),hash);
        if(storedCredential(user,credentials)!==hash)throw new Error();
      } catch { throw new Error('Password change could not be confirmed. Try signing in before retrying.'); }
    } finally {busy=false;}
  }};
}
