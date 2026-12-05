import type { Metadata } from 'next';
import { Footer, Header } from '../../components/shell';
import { WorkspaceApp } from '../../components/workspace';
import { offer } from '../../lib/offer';
import { modules } from '../../lib/workspace';

export const metadata: Metadata = { title: 'Interactive demo' };
export default async function Demo({ searchParams }: { searchParams: Promise<{ tool?: string }> }) {
  const tool = (await searchParams).tool;
  const initial = modules.find(([key]) => key === tool)?.[0];
  return (
    <>
      <Header />
      <WorkspaceApp demo initial={initial} pricing={offer()} />
      <Footer />
    </>
  );
}
