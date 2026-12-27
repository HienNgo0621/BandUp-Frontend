import type { ReactNode } from 'react';
import { Card } from '../ui/Card';
import { BrandMark } from './BrandMark';

export function AuthLayout({ eyebrow, title, description, children, showLogo = false }: { eyebrow: string; title: string; description: string; children: ReactNode; showLogo?: boolean }) {
  return <section className="auth-page auth-centered bu-auth-soft"><div className="auth-centered-inner"><Card className="auth-card">
    <div className="auth-intro"><span className="sr-only">{eyebrow}</span>{showLogo && <div className="bu-login-brand"><BrandMark/></div>}<h1 className="serif">{title}</h1><p>{description}</p></div>
    {children}
  </Card></div></section>;
}
