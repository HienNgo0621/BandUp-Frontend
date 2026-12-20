import { createContext, useContext } from 'react';
import type { DevelopmentApplications } from './developmentApplications';
export const DevelopmentApplicationContext = createContext<DevelopmentApplications | null>(null);
export const useDevelopmentApplications = () => useContext(DevelopmentApplicationContext);
