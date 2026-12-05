import type { Metadata } from 'next';
import { Footer, Header } from '../../components/shell';
import { WorkspaceApp } from '../../components/workspace';
import { offer } from '../../lib/offer';

export const metadata: Metadata = {
  title: 'Property workspace',
  robots: { index: false, follow: false },
};
export default async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{ access?: string }>;
}) {
  const access = (await searchParams).access;
  return (
    <>
      <Header />
      <WorkspaceApp accessError={access} pricing={offer()} />
      <Footer />
    </>
  );
}
