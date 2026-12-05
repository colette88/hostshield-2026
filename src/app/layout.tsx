import type { Metadata } from 'next';
import './globals.css';
import './pro.css';

const description =
  'A connected hospitality workspace for assessing property risks, strengthening procedures, managing incidents and protecting revenue.';
export const metadata: Metadata = {
  title: {
    default: 'HostShield Pro | Hospitality operations and property protection',
    template: '%s | HostShield Pro',
  },
  description,
  openGraph: { title: 'HostShield Pro', description, type: 'website' },
  twitter: { card: 'summary', title: 'HostShield Pro', description },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
