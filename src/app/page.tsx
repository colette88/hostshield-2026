import Link from 'next/link';
import {
  ArrowRight,
  ClipboardCheck,
  FileText,
  ListChecks,
  MessagesSquare,
  ScanText,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Footer, Header } from '../components/shell';
import { modules } from '../lib/workspace';
import { offer } from '../lib/offer';

export const dynamic = 'force-dynamic';

export default function Home() {
  const pricing = offer();
  const icons = [
    ShieldCheck,
    ScanText,
    MessagesSquare,
    ClipboardCheck,
    FileText,
    ListChecks,
    Wallet,
  ];
  return (
    <>
      <Header />
      <main className="hs-main">
        <section className="hs-hero">
          <div>
            <p className="hs-kicker">Hospitality operations workspace</p>
            <h1>
              Protect your property.
              <br />
              <em>Strengthen your operations.</em>
            </h1>
            <p className="hs-lede">
              Prevent avoidable disputes, strengthen day-to-day procedures, and respond to
              incidents with clear records and practical next steps.
            </p>
            <div className="hs-actions">
              <Link className="hs-button solid" href="/demo">
                Explore the free demo <ArrowRight size={18} />
              </Link>
              <a className="hs-button" href="#pricing">
                See what’s included
              </a>
            </div>
            <p className="hs-muted">
              For independent hosts, accommodation teams and property managers across booking
              channels.
            </p>
          </div>
          <div className="hs-hero-card">
            <ShieldCheck size={34} />
            <p className="hs-kicker">Property operations</p>
            <h2>Before, during and after every stay.</h2>
            <ul>
              <li>Identify risks and assign corrective actions</li>
              <li>Keep guest information and staff procedures consistent</li>
              <li>Document incidents and calculate financial exposure</li>
            </ul>
            <Link href="/demo">
              Open the sample property <ArrowRight size={16} />
            </Link>
          </div>
        </section>
        <section className="hs-section" aria-labelledby="tools">
          <h2 id="tools">Seven tools. One property workspace.</h2>
          <p>Reuse property details across assessments, documents, messages and reports.</p>
          <div className="hs-module-grid">
            {modules.map(([id, title, description], index) => {
              const Icon = icons[index];
              return (
                <Link href={'/demo?tool=' + id} key={id} className="hs-card">
                  <Icon size={22} />
                  <h3>{title}</h3>
                  <p>{description}</p>
                </Link>
              );
            })}
          </div>
        </section>
        <section id="pricing" className="hs-pricing">
          <div>
            <h2>HostShield Pro</h2>
            <p>
              Manage multiple properties, save reusable documents and checklists, and print or
              export reports. Your workspace is stored in this browser.
            </p>
          </div>
          <div>
            <strong>{pricing.display}</strong>
            <p>USD one-time payment through Whop · 12 months of access</p>
            <p>
              {pricing.credits} successful AI drafts per purchase period when AI is enabled, plus
              unlimited standard tools during your pass. No automatic renewal. Buy again after
              your pass ends.
            </p>
            <div className="hs-actions">
              {pricing.checkout ? (
                <a href={pricing.checkout} className="hs-button solid">
                  Buy through Whop
                </a>
              ) : (
                <span className="hs-muted">Purchase is currently unavailable.</span>
              )}
              <Link href="/workspace" className="hs-button">
                Restore access
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
