import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../ui/Card';

export function AuthLayout({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: ReactNode }) {
  return <section className="auth-page auth-centered"><div className="auth-centered-inner"><Card className="auth-card">
    <Link to="/" className="brand-lockup auth-brand"><span className="logo-mark">BU</span><span>BandUp IELTS</span></Link>
    <div className="auth-intro"><span className="public-eyebrow">{eyebrow}</span><h1 className="serif">{title}</h1><p>{description}</p></div>
    {children}
  </Card></div></section>;
}
