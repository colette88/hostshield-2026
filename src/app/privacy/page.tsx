import type { Metadata } from 'next';
import { Footer, Header, support } from '../../components/shell';
export const metadata: Metadata = { title: 'Privacy and product terms' };
export default function Privacy() {
  return (
    <>
      <Header />
      <main id="main-content" className="hs-main hs-section hs-prose">
        <h1>Privacy and product terms</h1>
        <h2>Property workspace</h2>
        <p>
          Profiles, saved documents and checklists stay in this browser. They are visible to
          anyone with access to your browser profile and may be lost when browser data is cleared.
          Back up your workspace with Export. To remove it from this browser, use Delete local
          workspace. Protect downloaded files separately.
        </p>
        <h2>Purchases and accounts</h2>
        <p>
          Whop handles checkout and sign-in. HostShield stores a Whop user identifier, purchase
          references, session records and AI allowance transactions to verify access and prevent
          duplicate spending. Sign out on shared devices. Contact support for account data
          requests.
        </p>
        <h2>Optional AI processing</h2>
        <p>
          When you select AI assistance, the displayed source text and selected drafting context
          are sent to OpenAI. Omit guest identifiers, access codes, passports, card details and
          confidential evidence. Encrypted results are temporarily available for replay, and usage
          records are retained to prevent repeated charges.
        </p>
        <h2>Appropriate use</h2>
        <p>
          HostShield provides planning and drafting tools. Review all outputs, verify property
          details and check relevant laws, platform terms and professional requirements. The
          assessment cannot certify safety. Claim drafts do not establish eligibility, cover or
          recovery. The one-time payment provides 12 months of access from successful purchase,
          subject to refund or dispute status. It never renews automatically. Restoring access
          keeps the original expiry and credit balance.
        </p>
        <p>
          <a href={'mailto:' + support}>{support}</a>
        </p>
      </main>
      <Footer />
    </>
  );
}
