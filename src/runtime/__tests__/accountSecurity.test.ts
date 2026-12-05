import { describe, expect, it } from 'vitest';
import { createAccountSecurity, verifyDevelopmentPassword, type SecurityTicket } from '../accountSecurity';
import { createDevelopmentFixture, DEV_PASSWORD } from '../developmentData';
import { credentialKey } from '../developmentAccounts';
import { hashPassword } from '../../services/auth/passwordService';
function fixture(role:'student'|'teacher'|'admin'='student') {
  const snapshot=createDevelopmentFixture();const user=snapshot.users.find(u=>u.role===role&&u.status==='active')!;
  let active:SecurityTicket|null={session:{userId:user.id,role:user.role,issuedAt:1},generation:1};
  const map=new Map<string,string>();let fail=false;
  const credentials={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{if(fail)throw new Error('quota');map.set(k,v);}};
  const security=createAccountSecurity({readSnapshot:async()=>snapshot,credentials,ticket:()=>active});
  return {snapshot,user,map,credentials,security,logout:()=>{active=null;},fail:()=>{fail=true;}};
}
describe('development account password changes',()=>{
  it.each(['student','teacher','admin'] as const)('changes only the %s credential and disables the original shared password',async role=>{
    const f=fixture(role); const other=f.snapshot.users.find(u=>u.id!==f.user.id&&u.status==='active')!;
    await f.security.changePassword(DEV_PASSWORD,'Updated123!');
    expect(f.map.size).toBe(1);expect(f.map.get(credentialKey(f.user.id))).not.toContain('Updated123!');
    expect(await verifyDevelopmentPassword(f.user,DEV_PASSWORD,f.credentials)).toBe(false);
    expect(await verifyDevelopmentPassword(f.user,'Updated123!',f.credentials)).toBe(true);
    expect(await verifyDevelopmentPassword(other,DEV_PASSWORD,f.credentials)).toBe(true);
  });
  it.each(['student','teacher'] as const)('changes a registered %s password without enabling the fixture password',async role=>{
    const f=fixture(role);const id='development:'+role+':12345678-1234-1234-1234-123456789abc';
    const user={...f.user,id,email:role+'@example.test'};f.snapshot.users.push(user);
    if(role==='student')f.snapshot.registrations.push({id,first:'Test',last:'User',email:user.email,status:'verified',createdAt:1});
    else f.snapshot.applications.push({id:'development:application:12345678-1234-1234-1234-123456789abc',ownerId:id,first:'Test',last:'User',email:user.email,qualification:'Sample',status:'approved',submittedAt:1});
    f.map.set(credentialKey(id),await hashPassword('Original123!'));
    const security=createAccountSecurity({readSnapshot:async()=>f.snapshot,credentials:f.credentials,ticket:()=>({session:{userId:id,role,issuedAt:1},generation:1})});
    await expect(security.changePassword(DEV_PASSWORD,'Updated123!')).rejects.toThrow();
    await security.changePassword('Original123!','Updated123!');expect(await verifyDevelopmentPassword(user,'Original123!',f.credentials)).toBe(false);expect(await verifyDevelopmentPassword(user,'Updated123!',f.credentials)).toBe(true);
  });
  it('rejects incorrect current password, weak password, blocked account and guest',async()=>{
    const f=fixture();await expect(f.security.changePassword('wrong','Updated123!')).rejects.toThrow(/incorrect/);
    await expect(f.security.changePassword(DEV_PASSWORD,'weak')).rejects.toThrow();f.user.status='blocked';await expect(f.security.changePassword(DEV_PASSWORD,'Updated123!')).rejects.toThrow();f.logout();await expect(f.security.changePassword(DEV_PASSWORD,'Updated123!')).rejects.toThrow();expect(f.map.size).toBe(0);
  });
  it('keeps existing password when write fails',async()=>{const f=fixture();f.fail();await expect(f.security.changePassword(DEV_PASSWORD,'Updated123!')).rejects.toThrow();expect(await verifyDevelopmentPassword(f.user,DEV_PASSWORD,f.credentials)).toBe(true);});
  it('rejects a credential changed during an in-flight operation',async()=>{const f=fixture();const other=await hashPassword('Different123!');const p=f.security.changePassword(DEV_PASSWORD,'Updated123!');f.map.set(credentialKey(f.user.id),other);await expect(p).rejects.toThrow();expect(f.map.get(credentialKey(f.user.id))).toBe(other);});
  it('denies a session revoked before writing',async()=>{const f=fixture();const p=f.security.changePassword(DEV_PASSWORD,'Updated123!');f.logout();await expect(p).rejects.toThrow();expect(f.map.size).toBe(0);});
});
