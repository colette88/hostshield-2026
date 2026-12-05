import {
  ClipboardList,
  FileText,
  ListChecks,
  MessagesSquare,
  ScanText,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { Module } from '../lib/workspace';

export const moduleIcons = {
  readiness: ShieldCheck,
  audit: ScanText,
  messages: MessagesSquare,
  incident: ClipboardList,
  documents: FileText,
  checklists: ListChecks,
  finance: Wallet,
} satisfies Record<Module, typeof ShieldCheck>;
