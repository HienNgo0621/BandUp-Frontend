import { describe, expect, it } from 'vitest';
import { createDevelopmentAccounts, matchesRegisteredPassword, linkedRegistration } from '../developmentAccounts';
import { createDevelopmentFixture, findDevUser, sessionUser } from '../developmentData';
import { containsCredentials } from '../../services/storage/snapshotCodec';
import type { DomainSnapshot } from '../../services/domain/schema';
import { failure } from '../../services/domain/contracts';
function fixture() {
  let state = createDevelopmentFixture(); const keys = new Map<string,string>(); let fail = false; let guest = true;
  const credentials = { getItem: (k: string) => keys.get(k) ?? null, setItem: (k: string,v:string) => { keys.set(k,v); } };
  const service = createDevelopmentAccounts({ credentials, guestAllowed:()=>guest, readSnapshot:async()=>JSON.parse(JSON.stringify(state)) as DomainSnapshot,
    storage: { compareAndSwap:async (expected, snapshot)=> { if (fail || expected !== state.revision) return failure('conflict','Conflict'); state=JSON.parse(JSON.stringify({...snapshot,revision:state.revision+1}));return {ok:true,value:undefined}; } } });
  return { service, credentials, current:()=>state, keys, fail:()=>{fail=true;}, signIn:()=>{guest=false;} };
}
const input = { first:'Sample', last:'Learner', email:'Sample.Learner@example.test', password:'Sample123!' };
describe('development Student registration',()=>{
  it('creates pending linked account, rejects wrong password, explicitly activates and restores only the verified Student',async()=>{
    const f=fixture(); await f.service.register(input); const u=findDevUser(f.current(),input.email)!;
    expect(u.status).toBe('pending'); expect(linkedRegistration(f.current(),u)?.status).toBe('pending_verification');
    const session={userId:u.id,role:u.role,issuedAt:1}; expect(sessionUser(f.current(),session)).toBeNull();
    expect(containsCredentials(f.current())).toBe(false); expect(JSON.stringify(f.current())).not.toContain(input.password);
    expect(await matchesRegisteredPassword(u,input.password,f.credentials)).toBe(true); expect(await matchesRegisteredPassword(u,'wrong',f.credentials)).toBe(false);
    await expect(f.service.activate(input.email,'wrong')).rejects.toThrow(); expect(f.current().revision).toBe(1);
    await f.service.activate(input.email,input.password); expect(sessionUser(f.current(),session)?.id).toBe(u.id); expect(f.current().revision).toBe(2);
    await f.service.activate(input.email,input.password); expect(f.current().revision).toBe(2);
  });
  it('rejects duplicate email case-insensitively, invalid input and signed-in registrations',async()=>{
    const f=fixture(); await f.service.register(input); await expect(f.service.register({...input,email:input.email.toLowerCase()})).rejects.toThrow(/already uses/);
    await expect(f.service.register({...input,email:'bad'})).rejects.toThrow(); f.signIn(); await expect(f.service.register({...input,email:'other@example.test'})).rejects.toThrow(/Sign out/); expect(f.current().revision).toBe(1);
  });
  it('does not expose an account or login after a rejected domain commit',async()=>{
    const f=fixture(); f.fail(); await expect(f.service.register(input)).rejects.toThrow(); expect(findDevUser(f.current(),input.email)).toBeNull(); expect(f.current().revision).toBe(0);
  });
});
