import { z } from 'zod';
export const properties = [
  'Entire Home / Villa',
  'Private Room',
  'Condo / Apartment',
  'Licensed Boutique Hotel / Multi-Unit',
] as const;
export const categories = [
  'Indoor Smoking / Vape Odor Remediation',
  'Furniture / Surface Damage',
  'Stained Linens / Mattress',
  'Broken Glass / Appliance',
  'Unauthorized Party / Excess Cleaning',
] as const;
export const auditInput = z.object({
  propertyType: z.enum(properties),
  rules: z.string().trim().min(30).max(20000),
});
export const claimInput = z.object({
  category: z.enum(categories),
  checkout: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(
      (v) =>
        !Number.isNaN(Date.parse(v)) &&
        new Date(v).toISOString().slice(0, 10) === v &&
        v <= new Date().toISOString().slice(0, 10),
      'Enter a valid checkout date, today or earlier.',
    ),
  cost: z.number().positive().max(1000000),
  notes: z.string().trim().min(30).max(15000),
});
const text = z.string().min(1).max(18000);
export const auditOutput = z.object({
  score: z.number().int().min(0).max(100),
  risk: z.enum(['Critical Risk', 'Moderate Risk', 'Compliant']),
  summary: text,
  violations: z.array(z.object({ quote: text, rule: text, consequence: text, fix: text })).max(30),
  rewrittenRules: text,
  checkoutMessage: text,
  cleanerChecklist: z.array(text).max(40),
});
export const claimOutput = z.object({
  summary: text,
  evidenceChecklist: z.array(text).min(3).max(30),
  guestMessage: text,
  claimNarrative: text,
});
export type Audit = z.infer<typeof auditOutput>;
export type Claim = z.infer<typeof claimOutput>;
export function deadline(checkout: string, days: number, today = new Date().toISOString().slice(0, 10)) {
  const time = Date.parse(checkout + 'T00:00:00Z') + days * 86400000;
  return {
    date: new Date(time).toISOString().slice(0, 10),
    remaining: Math.round((time - Date.parse(today + 'T00:00:00Z')) / 86400000),
  };
}
