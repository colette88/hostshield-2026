import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUpRight, Building2, Check, LockKeyhole } from 'lucide-react';
import { moduleIcons } from '../components/module-icons';
import { Footer, Header } from '../components/shell';
import { modules, type Module } from '../lib/workspace';
import { offer } from '../lib/offer';

export const dynamic = 'force-dynamic';

const sampleActions: { tool: Module; title: string; detail: string }[] = [
  {
    tool: 'readiness',
    title: 'Assess property readiness',
    detail: 'Review safeguards and priorities',
  },
  {
    tool: 'documents',
    title: 'Prepare a guest guide',
    detail: 'Turn property details into a usable document',
  },
  {
    tool: 'incident',
    title: 'Document an incident',
    detail: 'Record evidence, costs and next steps',
  },
];

export default function Home() {
  const pricing = offer();
  return (
    <>
      <Header />
      <main id="main-content" className="hs-main hs-landing">
        <section className="hs-hero" aria-labelledby="product-title">
          <div>
            <p className="hs-kicker">Hospitality operations</p>
            <h1 id="product-title">
              Protect your property. <span>Run better stays.</span>
            </h1>
            <p className="hs-lede">
              Find operational gaps, standardise guest and staff procedures, and document
              incidents with practical next steps.
            </p>
            <div className="hs-actions">
              <Link className="hs-button solid" href="/demo">
                Explore the free demo <ArrowRight size={17} />
              </Link>
              <a className="hs-button" href="#pricing">
                See pricing <ArrowDown size={15} />
              </a>
            </div>
            <p className="hs-audience">
              For property owners, private rentals, independent hosts and professional property
              managers, including direct bookings and any booking platform.
            </p>
          </div>
          <aside className="hs-hero-card" aria-label="Sample workspace">
            <div className="hs-preview-head">
              <span className="hs-icon-tile">
                <Building2 size={19} aria-hidden="true" />
              </span>
              <div>
                <h2>Juniper House</h2>
                <p>Boutique guesthouse</p>
              </div>
              <span className="hs-pill demo">Sample property</span>
            </div>
            <ul className="hs-preview-list">
              {sampleActions.map(({ tool, title, detail }) => {
                const Icon = moduleIcons[tool];
                return (
                  <li key={tool}>
                    <Link href={'/demo?tool=' + tool}>
                      <Icon size={18} aria-hidden="true" />
                      <span>
                        <strong>{title}</strong>
                        <small>{detail}</small>
                      </span>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="hs-preview-foot">
              <LockKeyhole size={14} aria-hidden="true" /> Try with fictional data. No sign-in
              required.
            </p>
          </aside>
        </section>
        <section className="hs-section hs-tools" aria-labelledby="tools">
          <h2 id="tools">Seven tools. One property workspace.</h2>
          <p>Reuse property details across assessments, documents, messages and reports.</p>
          <div className="hs-module-grid">
            {modules.map(([id, title, description]) => {
              const Icon = moduleIcons[id];
              return (
                <Link href={'/demo?tool=' + id} key={id} className="hs-card">
                  <span className="hs-icon-tile">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                  <ArrowUpRight className="hs-card-arrow" size={15} aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </section>
        <section id="pricing" className="hs-pricing" aria-labelledby="offer-title">
          <div>
            <p className="hs-kicker">Pro access</p>
            <h2 id="offer-title">HostShield Pro</h2>
            <p>
              Manage multiple properties, save reusable work, and print or export reports. Your
              workspace is stored in this browser.
            </p>
            <ul className="hs-offer-list">
              <li>
                <Check size={16} aria-hidden="true" /> Unlimited standard tools during your pass
              </li>
              <li>
                <Check size={16} aria-hidden="true" /> {pricing.credits} successful AI drafts per
                pass when AI is enabled
              </li>
              <li>
                <Check size={16} aria-hidden="true" /> No automatic renewal. Buy again after your
                pass ends.
              </li>
            </ul>
          </div>
          <div className="hs-offer">
            <p className="hs-price">
              <strong>{pricing.display}</strong> <span>USD one-time</span>
            </p>
            <p>12 months of access · Checkout through Whop</p>
            <div className="hs-actions">
              {pricing.checkout ? (
                <a href={pricing.checkout} className="hs-button solid">
                  Buy through Whop <ArrowUpRight size={16} />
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
