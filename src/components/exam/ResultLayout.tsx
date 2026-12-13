import type {ReactNode} from 'react';
import {WorkspaceShell} from '../layout/WorkspaceShell';
export function ResultLayout({children}:{children:ReactNode}){return <WorkspaceShell role="student" result>{children}</WorkspaceShell>;}
