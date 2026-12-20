import { createContext, useContext } from 'react';
import type { DevelopmentAccounts } from './developmentAccounts';
export const DevelopmentAccountContext = createContext<DevelopmentAccounts | null>(null);
export const useDevelopmentAccounts = () => useContext(DevelopmentAccountContext);
