import {ApiPasswordRecovery} from './ApiAccountFlows';
import {useOptionalRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useState,type FormEvent} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {AuthLayout} from '../components/layout/AuthLayout';
import {PasswordField} from '../components/ui/PasswordField';
import {Button} from '../components/ui/Button';
import {developmentRequested} from '../runtime/developmentMode';

/** No recovery-token verification or account mutation exists in this FE-only flow. */
export function ResetPasswordPreview(){const access=useOptionalRepositoryAccess();return access?.apiTransport?<ApiPasswordRecovery reset/>:<LocalResetPasswordPreview/>;}
function LocalResetPasswordPreview(){
 const {search}=useLocation();
 const demo=developmentRequested()&&new URLSearchParams(search).get('preview')==='1';
 const [password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setError('');setNotice('');
  if(!demo)return;
  if(password.length<8||!/[A-Za-z]/.test(password)||!/\d/.test(password)){setError('Use at least 8 characters, including a letter and a number.');return;}
  if(password!==confirmation){setError('Passwords do not match.');return;}
  setPassword('');setConfirmation('');setNotice('The form is valid. No password was changed.');
 }
 return <AuthLayout eyebrow="Account recovery" title="Set a new password" description={demo?'Enter a new password. A verified reset link is required to save it.':'A verified password reset link is required.'}>
  {demo?<form className="auth-form" onSubmit={submit}>
   <div className="auth-notice">Frontend preview only. Password recovery is not connected.</div>
   <PasswordField placeholder="Create a new password" label="New password" autoComplete="new-password" required value={password} onChange={e=>{setPassword(e.target.value);setNotice('');}} helperText="At least 8 characters, including a letter and a number."/>
   <PasswordField placeholder="Re-enter your new password" label="Confirm new password" autoComplete="new-password" required value={confirmation} onChange={e=>{setConfirmation(e.target.value);setNotice('');}}/>
   {error&&<p className="auth-error" role="alert">{error}</p>}
   <Button type="submit">Validate form</Button>
   {notice&&<p role="status" className="auth-notice">{notice}</p>}
  </form>:<div className="auth-notice" role="status">Password reset links cannot be verified until the account recovery service is connected. No password can be changed here.</div>}
  <Link className="text-link" to="/forgot-password">Back to password recovery</Link><Link className="text-link" to="/login">Back to log in</Link>
 </AuthLayout>;
}
