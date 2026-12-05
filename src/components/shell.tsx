import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
export const support = 'hello.provisionstudio@gmail.com';
export function Header() {
  return (
    <header className="hs-header">
      <a className="hs-skip" href="#main-content">
        Skip to content
      </a>
      <div className="hs-header-inner">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <ShieldCheck size={19} aria-hidden="true" />
          </span>
          HostShield <span>Pro</span>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/demo">Demo</Link>
          <Link href="/workspace">Workspace</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="hs-footer">
      <strong>Provision Studio</strong>
      <Link href="/privacy">Privacy &amp; product terms</Link>
      <a href={'mailto:' + support}>{support}</a>
    </footer>
  );
}
