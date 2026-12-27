import type {HttpTransport} from '../http/httpTransport';
import {failure} from '../domain/contracts';
import {decode,noContent,obj,str} from './common';
export function recoveryAdapter(t:HttpTransport){
 return {
  request(email:string){if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())||email.trim().length>255)return Promise.resolve(failure('validation','Enter a valid email address.'));return t.request({path:'/auth/password-reset',method:'POST',omitCredentials:true,refreshSession:false,body:{email:email.trim()},decode:decode(v=>str(obj(v).message))});},
  confirm(token:string,newPassword:string){if(!token||token.length>200||newPassword.length<8||newPassword.length>128)return Promise.resolve(failure('validation','A valid token and a password of 8–128 characters are required.'));return t.request({path:'/auth/password-reset/confirm',method:'POST',omitCredentials:true,refreshSession:false,body:{token,newPassword},decode:noContent});}
 };
}
