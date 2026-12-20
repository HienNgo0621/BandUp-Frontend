import type { ReactNode } from 'react';
import { Card } from '../ui/Card';

export function AuthLayout({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: ReactNode }) {
  return <section className="auth-page auth-centered bu-auth-soft"><div className="auth-centered-inner"><Card className="auth-card">
    <div className="auth-intro"><span className="sr-only">{eyebrow}</span><h1 className="serif">{title}</h1><p>{description}</p></div>
    {children}
  </Card></div></section>;
}
