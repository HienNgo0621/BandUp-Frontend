import { createContext, useContext } from 'react';
import type { AccountSecurity } from './accountSecurity';
export const AccountSecurityContext=createContext<AccountSecurity|null>(null);
export const useAccountSecurity=()=>useContext(AccountSecurityContext);
