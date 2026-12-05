import { z } from 'zod';

export const modules = [
  ['readiness', 'Risk & readiness', 'Assess safeguards and prioritise operating improvements.'],
  ['audit', 'Policy & listing audit', 'Review guest-facing language and prepare clearer instructions.'],
  ['messages', 'Guest communications', 'Draft messages for routine stays and difficult situations.'],
  ['incident', 'Incidents & disputes', 'Record facts, evidence, expenses and recovery.'],
  ['documents', 'Document studio', 'Create guest guides and staff procedures.'],
  ['checklists', 'Operational checklists', 'Assign, track and reuse property tasks.'],
  ['finance', 'Financial protection', 'Understand exposure and per-stay economics.'],
] as const;
export type Module = (typeof modules)[number][0];
export const profileFields = {
  name: 'Property name',
  type: 'Property type',
  country: 'Country',
  region: 'Region',
  currency: 'Currency code',
  language: 'Preferred language',
  channels: 'Booking channels',
  units: 'Accommodation units',
  capacity: 'Guest capacity',
  amenities: 'Facilities and amenities',
  arrival: 'Check-in and checkout arrangements',
  staffing: 'Housekeeping and staffing',
  policies: 'Existing property policies',
  requirements: 'Operational requirements',
  emergency: 'Verified emergency contacts and procedures',
} as const;
export const profileSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(120),
  type: z.string().max(120),
  country: z.string().max(120),
  region: z.string().max(120),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .refine((v) => Intl.supportedValuesOf('currency').includes(v)),
  language: z.string().max(50),
  channels: z.string().max(500),
  units: z.number().int().min(1).max(10000),
  capacity: z.number().int().min(1).max(100000),
  amenities: z.string().max(3000),
  arrival: z.string().max(3000),
  staffing: z.string().max(3000),
  policies: z.string().max(10000),
  requirements: z.string().max(3000),
  emergency: z.string().max(3000),
});
export type Profile = z.infer<typeof profileSchema>;
export const responses = ['Confirmed', 'Partial', 'Missing', 'Unknown', 'Not applicable'] as const;
const recordSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('readiness'),
    answers: z.record(z.string(), z.enum(responses)).refine((value) => Object.keys(value).length <= 14),
  }),
  z.object({
    kind: z.literal('incident'),
    classification: z.string().max(120),
    observedAt: z.string().max(80),
    channel: z.string().max(120),
    currency: z
      .string()
      .refine((value) => Intl.supportedValuesOf('currency').includes(value))
      .optional(),
    facts: z.string().max(7000),
    reference: z.string().max(120),
    evidence: z.array(z.string().max(120)).max(5),
    losses: z
      .array(
        z.object({
          label: z.string().max(150),
          amount: z.string().max(30),
          status: z.enum(['Estimate', 'Confirmed expense']),
        }),
      )
      .max(40),
    recovered: z.string().max(30),
    followUp: z.string().max(3000),
    checkout: z.union([z.literal(''), z.iso.date()]),
    filing: z.union([z.literal(''), z.iso.date()]),
    timeZone: z.string().max(80),
  }),
]);
export const reportSchema = z.object({
  id: z.uuid(),
  propertyId: z.uuid(),
  title: z.string().min(1).max(120),
  date: z.iso.datetime(),
  module: z.enum(modules.map(([id]) => id)),
  text: z.string().max(35000),
  record: recordSchema.optional(),
});
export const checklistSchema = z.object({
  id: z.uuid(),
  propertyId: z.uuid(),
  title: z.string().min(1).max(120),
  tasks: z
    .array(
      z.object({
        id: z.uuid(),
        text: z.string().max(500),
        category: z.string().max(120),
        owner: z.string().max(120),
        done: z.boolean(),
      }),
    )
    .max(100),
});
export type Checklist = z.infer<typeof checklistSchema>;
export type Report = z.infer<typeof reportSchema>;
export const workspaceSchema = z
  .object({
    version: z.literal(1),
    profiles: z.array(profileSchema).max(100),
    reports: z.array(reportSchema).max(250),
    checklists: z.array(checklistSchema).max(100),
  })
  .refine((data) => {
    const ids = new Set(data.profiles.map((item) => item.id));
    return (
      ids.size === data.profiles.length &&
      new Set(data.reports.map((item) => item.id)).size === data.reports.length &&
      new Set(data.checklists.map((item) => item.id)).size === data.checklists.length &&
      [...data.reports, ...data.checklists].every((item) => ids.has(item.propertyId)) &&
      data.checklists.every(
        (list) => new Set(list.tasks.map((task) => task.id)).size === list.tasks.length,
      )
    );
  }, 'Workspace contains duplicate or disconnected records.');
export type Workspace = z.infer<typeof workspaceSchema>;
export const emptyWorkspace: Workspace = { version: 1, profiles: [], reports: [], checklists: [] };
export function newProfile(): Profile {
  return {
    id: crypto.randomUUID(),
    name: '',
    type: 'Vacation rental',
    currency: 'USD',
    language: 'English',
    units: 1,
    capacity: 2,
    country: '',
    region: '',
    channels: '',
    amenities: '',
    arrival: '',
    staffing: '',
    policies: '',
    requirements: '',
    emergency: '',
  };
}

export const questions = [
  [
    'safety',
    'Guest safety',
    'Have guest-accessible hazards and applicable safety equipment been checked?',
    'critical',
    'Inspect hazards and safety equipment before accepting guests.',
    'checklists',
    'Safety checks',
  ],
  [
    'security',
    'Property security',
    'Are guest access codes or keys controlled and changed when needed?',
    'high',
    'Document and test your access handover and reset process.',
    'documents',
    'Check-in instructions',
  ],
  [
    'emergency',
    'Emergency preparedness',
    'Are verified emergency contacts, evacuation instructions and the property address available to guests?',
    'critical',
    'Verify and publish an emergency information sheet before the next arrival.',
    'documents',
    'Emergency information sheet',
  ],
  [
    'booking',
    'Booking transparency',
    'Are total charges, restrictions and essential property details available before booking?',
    'high',
    'Check the listing against the actual booking terms and costs.',
    'audit',
    'Booking conditions',
  ],
  [
    'policy',
    'Policy clarity',
    'Are rules and checkout instructions consistent across channels?',
    'moderate',
    'Review the booking rules and post a single approved version.',
    'audit',
    'House rules',
  ],
  [
    'communications',
    'Guest communication',
    'Do guests receive accurate arrival, support and departure information?',
    'moderate',
    'Prepare a standard pre-arrival message with verified details.',
    'messages',
    'Pre-arrival',
  ],
  [
    'damage',
    'Damage prevention',
    'Do you inspect condition and maintain a dated inventory?',
    'high',
    'Add a documented inventory inspection to the turnover.',
    'checklists',
    'Inventory inspection',
  ],
  [
    'financial',
    'Financial exposure',
    'Do you track booking margin and the cost of cancellations or damage?',
    'high',
    'Calculate operating margin and the amount at risk on each booking.',
    'finance',
    'Booking profitability',
  ],
  [
    'cleaning',
    'Housekeeping',
    'Are cleaning tasks assigned and verified before guest arrival?',
    'high',
    'Create a reusable turnover checklist for your team.',
    'checklists',
    'Housekeeping and turnover',
  ],
  [
    'maintenance',
    'Maintenance',
    'Are hazards and maintenance requests recorded and escalated promptly?',
    'high',
    'Document who responds to maintenance requests and how to escalate hazards.',
    'documents',
    'Maintenance reporting instructions',
  ],
  [
    'documentation',
    'Operational documentation',
    'Are the latest procedures stored somewhere the team can find them?',
    'moderate',
    'Create and review a staff operating procedure.',
    'documents',
    'Staff operating procedures',
  ],
  [
    'staff',
    'Staff preparedness',
    'Can all assigned staff follow emergency and escalation procedures?',
    'critical',
    'Brief staff and check emergency contact details and handover procedures.',
    'checklists',
    'Emergency readiness',
  ],
  [
    'disputes',
    'Dispute prevention',
    'Are instructions, promises and guest messages retained with the booking?',
    'low',
    'Save booking communications and use consistent message templates.',
    'messages',
    'Booking confirmation',
  ],
  [
    'incident',
    'Incident readiness',
    'Can staff record facts, preserve originals and itemise losses after incidents?',
    'high',
    'Prepare an incident template and a follow-up checklist.',
    'documents',
    'Incident reporting template',
  ],
] as const;
export type Answer = (typeof responses)[number];
const weights = { critical: 5, high: 3, moderate: 2, low: 1 };
export function assessment(answers: Record<string, Answer>) {
  const applicable = questions.filter(([id]) => answers[id] !== 'Not applicable');
  const possible = applicable.reduce((total, q) => total + weights[q[3]], 0);
  const verified = applicable.reduce(
    (total, q) =>
      total +
      weights[q[3]] * (answers[q[0]] === 'Confirmed' ? 1 : answers[q[0]] === 'Partial' ? 0.5 : 0),
    0,
  );
  const findings = applicable.filter(([id]) => answers[id] !== 'Confirmed');
  return {
    score: possible ? Math.round((100 * verified) / possible) : null,
    verified,
    possible,
    findings,
    unknown: applicable.filter(([id]) => !answers[id] || answers[id] === 'Unknown').length,
  };
}

export const auditTopics = [
  'House rules',
  'Checkout instructions',
  'Booking conditions',
  'Cancellation policy',
  'Additional charges',
  'Security deposits',
  'Visitor restrictions',
  'Noise policy',
  'Pet policy',
  'Smoking policy',
  'Damage policy',
  'Guest disclosures',
  'Accessibility description',
  'Listing description',
  'Direct-booking information',
] as const;
const auditRules = [
  [
    /\b(?:fine|penalty|fee|surcharge|deposit|charge)\b/i,
    'High',
    'Verify the amount, conditions, disclosure and applicable terms.',
    'State the confirmed amount, currency, trigger and when it is disclosed. Review any disputed expense against actual evidence.',
  ],
  [
    /\b(?:as needed|reasonable|excessive|soon|at our discretion|as appropriate|quiet hours)\b/i,
    'Moderate',
    'The timing or standard may be interpreted differently.',
    'Replace the subjective phrase with the exact hours, steps or limits that apply.',
  ],
  [
    /\b(?:strip (?:all |the )?beds|laundry|mop|vacuum|sweep|wash (?:the )?dishes)\b/i,
    'Moderate',
    'A substantial departure task can cause misunderstandings and affect turnover.',
    'List essential departure steps separately and assign substantial cleaning to housekeeping.',
  ],
  [
    /\b(?:guaranteed|fully accessible|always safe|legally required|automatically charged|Airbnb requires)\b/i,
    'High',
    'This broad assertion needs supporting facts or an applicable source.',
    'Describe specific verified features or conditions and identify the source before claiming a requirement.',
  ],
  [
    /\b(?:after arrival|after booking|upon arrival|passport|identity document)\b/i,
    'High',
    'Review late disclosure and any need to handle sensitive information.',
    'Disclose material terms before booking and confirm necessity and secure handling of any required registration.',
  ],
] as const;
const auditCoverage: Partial<Record<(typeof auditTopics)[number], readonly [RegExp, string, string]>> = {
  'House rules': [
    /\b(?:guest|visitor|occupancy|quiet|smok|pet)/i,
    'The conduct expectations are unclear.',
    'State the verified occupancy, visitor and shared-space arrangements that apply.',
  ],
  'Booking conditions': [
    /\b(?:total|price|tax|payment|deposit)\b/i,
    'The payment arrangements are unclear.',
    'Specify the full price, included items, payment schedule and verified charges.',
  ],
  'Cancellation policy': [
    /\b(?:day|hour|deadline|before|local time)s?\b/i,
    'The timing and refund basis are unclear.',
    'Specify the applicable cutoff, local time zone, refund calculation and contact route.',
  ],
  'Additional charges': [
    /\b(?:USD|EUR|GBP|CAD|PEN|AUD|included|no additional)\b|[$€£]/i,
    'The amount or currency is unclear.',
    'State every verified mandatory charge, its currency and the total price before booking.',
  ],
  'Security deposits': [
    /\b(?:return|releas|refund|hold)/i,
    'The release or review process is unclear.',
    'Explain the verified hold, release timing and process for documented deductions.',
  ],
  'Visitor restrictions': [
    /\b(?:limit|hour|register|approval|prior|none)\b/i,
    'Visitor boundaries are unclear.',
    'Specify visitor limits, permitted hours and any verified advance approval process.',
  ],
  'Noise policy': [
    /\d{1,2}:\d{2}|\d\s*[ap]m|\b(?:noon|midnight)\b/i,
    'Quiet hours are not expressed as clear times.',
    'State the verified local quiet hours and what guests should do if a problem occurs.',
  ],
  'Pet policy': [
    /\b(?:allow|accept|welcome|prohibit|no pets)\w*/i,
    'Pet permissions are unclear.',
    'State the confirmed pet policy and separately verify any relevant assistance-animal obligations.',
  ],
  'Smoking policy': [
    /\b(?:indoors|outdoors|balcon|designated|anywhere|throughout)/i,
    'The location scope of the rule is unclear.',
    'Identify the indoor and outdoor areas where the confirmed policy applies.',
  ],
  'Damage policy': [
    /\b(?:report|document|contact|evidence|receipt)\w*/i,
    'The reporting or documentation process is unclear.',
    'Explain how to report damage promptly and how documented losses are reviewed.',
  ],
  'Guest disclosures': [
    /\b(?:stairs|noise|shared|access|parking|construction|contact)\b/i,
    'Material conditions are not described.',
    'Review real access, shared spaces, noise, parking and temporary restrictions before publishing.',
  ],
  'Accessibility description': [
    /\b(?:step|width|ramp|lift|elevator|door|floor)\w*/i,
    'The description lacks measurable access details.',
    'Describe verified routes, steps, widths, lifts and available assistance using actual measurements.',
  ],
  'Listing description': [
    /\b(?:room|unit|bed|bath|shared|private)\w*/i,
    'The accommodation and shared-space details are unclear.',
    'Describe confirmed accommodation type, sleeping arrangements, bathrooms and shared areas.',
  ],
  'Direct-booking information': [
    /\b(?:contact|email|confirmation|receipt|payment)\b/i,
    'The booking and contact process is unclear.',
    'Explain how to receive confirmation, pay via a secure channel and contact the property.',
  ],
};
export function auditText(text: string, topic: string) {
  const lines = text
    .split(/\n|(?<=[.!?])\s+(?=[A-Z])/)
    .map((line) => line.trim())
    .filter(Boolean);
  const findings: { line: string; priority: string; reason: string; replacement: string }[] = lines
    .flatMap((line) =>
      auditRules
        .filter(([rule]) => rule.test(line))
        .map(([, priority, reason, replacement]) => ({ line, priority, reason, replacement })),
    )
    .slice(0, 30);
  for (const subject of ['pets', 'smoking', 'visitors']) {
    const statements = lines.filter((line) => line.toLowerCase().includes(subject));
    const prohibits = (line: string) =>
      new RegExp(
        '(?:no|not allowed|prohibited|forbidden|never)[^.!?]*' +
          subject +
          '|' +
          subject +
          '[^.!?]*(?:not allowed|prohibited|forbidden)',
        'i',
      ).test(line);
    if (
      statements.some(prohibits) &&
      statements.some((line) => !prohibits(line) && /\b(?:allowed|welcome|permitted)\b/i.test(line))
    ) {
      findings.push({
        line: statements.join(' / '),
        priority: 'High',
        reason: 'These statements may communicate inconsistent permissions.',
        replacement: 'Confirm the applicable rule and use the same wording in every channel.',
      });
    }
  }
  if (
    topic === 'Checkout instructions' &&
    !/\b(?:\d{1,2}:\d{2}|\d{1,2}\s*[ap]m|noon|midnight)\b/i.test(text)
  ) {
    findings.push({
      line: '',
      priority: 'Moderate',
      reason: 'The checkout time is unclear or missing.',
      replacement:
        'Checkout is at [confirm local time]. Contact us in advance if you need to discuss a different departure time.',
    });
  }
  const coverage = auditCoverage[topic as keyof typeof auditCoverage];
  if (coverage && !coverage[0].test(text))
    findings.push({ line: '', priority: 'Moderate', reason: coverage[1], replacement: coverage[2] });
  return findings;
}

export const messages = {
  'Booking enquiry':
    'Thank you for contacting us. Please share your proposed dates, party size and any requirements so we can confirm availability and suitable arrangements.',
  'Booking confirmation':
    'Thank you for booking. Please review the dates and terms in your booking confirmation and let us know if anything needs clarification.',
  'Pre-arrival':
    'We look forward to welcoming you. Please share your expected arrival time so we can coordinate the handover.',
  'Check-in instructions':
    'Please review the arrival information below before travelling. Contact us if you need help locating or accessing the property.',
  'Arrival delay':
    'Thank you for letting us know. Please share your updated arrival time when available so we can confirm the next steps.',
  'Checkout reminder':
    'We hope you enjoyed your stay. Please follow the agreed departure arrangements and let us know if you have questions.',
  'Guest complaint':
    'Thank you for bringing this to our attention. We will review the details and confirm what we can do to help.',
  'Refund request':
    'We received your refund request. We will check the booking terms and facts and respond once we have reviewed them.',
  'Cancellation request':
    'We received your request to cancel. Please confirm your booking dates so we can check the terms and applicable process.',
  'Noise complaint':
    'We received a report of noise and are checking the details. Please keep noise at a considerate level while we follow up.',
  'Unauthorised visitors':
    'We would like to clarify the number of people at the property. Please confirm whether any visitors are present so we can review the agreed arrangements.',
  'Rule violation':
    'We would like to clarify a concern about the booking arrangements. Please share any information that may help us resolve it.',
  'Property damage':
    'We identified an issue that needs review. Please share any relevant information. We will provide verified details and documentation as available.',
  'Maintenance disruption':
    'Thank you for your patience while we review the maintenance issue. We will provide an update when the next steps are confirmed.',
  'Service interruption':
    'We are checking the reported service interruption and will share confirmed information as soon as possible.',
  'Difficult review':
    'Thank you for sharing your experience. We appreciate the chance to review the concerns you raised.',
  'Post-stay':
    'Thank you for staying with us. Please let us know if there is anything from your stay you would like us to follow up on.',
};
export type MessageKind = keyof typeof messages;
const spanish: Record<MessageKind, string> = {
  'Booking enquiry':
    'Gracias por su consulta. Indíquenos las fechas, el número de huéspedes y sus necesidades para que podamos revisar la disponibilidad.',
  'Booking confirmation':
    'Gracias por su reserva. Revise las fechas y condiciones de la confirmación y avísenos si tiene alguna pregunta.',
  'Pre-arrival':
    'Nos alegra recibirle. Indíquenos su hora prevista de llegada para coordinar la entrega.',
  'Check-in instructions':
    'Revise la información de llegada antes de viajar. Contáctenos si necesita ayuda para localizar el alojamiento o acceder.',
  'Arrival delay':
    'Gracias por avisarnos. Indíquenos su nueva hora de llegada cuando la conozca para coordinar los próximos pasos.',
  'Checkout reminder':
    'Esperamos que haya disfrutado su estancia. Siga las indicaciones de salida acordadas y escríbanos si necesita ayuda.',
  'Guest complaint':
    'Gracias por informarnos. Revisaremos los detalles y le comunicaremos qué podemos hacer para ayudar.',
  'Refund request':
    'Hemos recibido su solicitud de reembolso. Revisaremos las condiciones y los hechos antes de responder.',
  'Cancellation request':
    'Hemos recibido su solicitud de cancelación. Confirme las fechas de la reserva para que podamos revisar el proceso aplicable.',
  'Noise complaint':
    'Hemos recibido un aviso de ruido y revisamos los detalles. Le agradecemos mantener un nivel de ruido moderado mientras hacemos el seguimiento.',
  'Unauthorised visitors':
    'Quisiéramos aclarar cuántas personas están en el alojamiento. Confirme si hay visitas para que podamos revisar las condiciones acordadas.',
  'Rule violation':
    'Quisiéramos aclarar una cuestión sobre las condiciones de la reserva. Comparta cualquier información que pueda ayudar a resolverla.',
  'Property damage':
    'Hemos identificado un asunto que debemos revisar. Comparta cualquier información relevante. Le facilitaremos los detalles y documentos verificados cuando estén disponibles.',
  'Maintenance disruption':
    'Gracias por su paciencia mientras revisamos el problema de mantenimiento. Le informaremos cuando confirmemos los próximos pasos.',
  'Service interruption':
    'Estamos revisando la interrupción del servicio y compartiremos información confirmada en cuanto esté disponible.',
  'Difficult review':
    'Gracias por compartir su experiencia. Agradecemos la oportunidad de revisar las cuestiones que señala.',
  'Post-stay':
    'Gracias por alojarse con nosotros. Indíquenos si hay algún asunto de su estancia al que debamos dar seguimiento.',
};
export function guestMessage(
  profile: Profile,
  kind: MessageKind,
  tone: string,
  facts: string,
  outcome: string,
  language = 'English',
) {
  const es = language === 'Español';
  const greeting = es
    ? tone === 'Formal'
      ? 'Estimado huésped:'
      : tone === 'Warm'
        ? 'Hola, gracias por ponerse en contacto con nosotros:'
        : 'Hola:'
    : tone === 'Formal'
      ? 'Dear guest,'
      : tone === 'Warm'
        ? 'Hello and thank you for getting in touch,'
        : 'Hello,';
  const arrival = ['Pre-arrival', 'Check-in instructions', 'Checkout reminder'].includes(kind)
    ? profile.arrival
    : '';
  const close = es
    ? tone === 'Formal'
      ? 'Atentamente,'
      : 'Gracias,'
    : tone === 'Formal'
      ? 'Kind regards,'
      : 'Thank you,';
  return [greeting, (es ? spanish : messages)[kind], facts, arrival, outcome, close, profile.name]
    .filter(Boolean)
    .join('\n\n');
}
export const templates = {
  'Welcome guide': [
    'Welcome',
    'Arrival and departure',
    'Facilities and amenities',
    'Contact and assistance',
  ],
  'House rules': [
    'Guest conduct',
    'Visitors, noise and shared spaces',
    'Property policies',
    'Questions and assistance',
  ],
  'Booking information sheet': [
    'Booking channels',
    'Confirm dates and total amounts',
    'Changes and cancellation',
    'Property policies',
  ],
  'Check-in instructions': ['Arrival and departure', 'Access and handover', 'Contact and assistance'],
  'Checkout instructions': ['Arrival and departure', 'Essential departure steps', 'Keys and handover'],
  'Emergency information sheet': [
    'Property identification',
    'Verified emergency contacts and procedures',
    'Evacuation and assembly',
    'Contact and assistance',
  ],
  'Property information guide': [
    'Property identification',
    'Facilities and amenities',
    'Property policies',
  ],
  'Guest conduct guidelines': [
    'Property policies',
    'Shared spaces and quiet hours',
    'Contact and assistance',
  ],
  'Maintenance reporting instructions': [
    'How to report an issue',
    'Urgent escalation',
    'Operational requirements',
  ],
  'Housekeeping procedures': ['Housekeeping and staffing', 'Turnover sequence', 'Quality checks'],
  'Staff operating procedures': [
    'Housekeeping and staffing',
    'Operational requirements',
    'Handover and escalation',
  ],
  'Incident reporting template': [
    'Date, time and location',
    'Observed facts',
    'Evidence and costs',
    'Follow-up',
  ],
  'Guest communication templates': ['Booking response', 'Arrival message', 'Departure follow-up'],
};
export type DocumentKind = keyof typeof templates;
export function documentText(profile: Profile, kind: DocumentKind) {
  const facts: Record<string, string> = {
    Welcome:
      'Welcome to ' +
      profile.name +
      '. Use this guide to plan your arrival and find the information you need during your stay.',
    'Confirm dates and total amounts':
      'Review dates, occupancy, the total price and payment schedule before agreeing to the booking.',
    'Essential departure steps':
      'Check that you have all personal belongings before leaving. [Confirm any other essential departure steps.]',
    'Date, time and location': 'Record the discovery time, local time zone and specific location.',
    'Observed facts':
      'Describe what was directly observed. Distinguish staff reports and assumptions from verified facts.',
    'Evidence and costs':
      'List available evidence and where originals are kept. Record estimates separately from invoices.',
    'Follow-up':
      'Assign a responsible person and a review date. Document what was resolved and what remains open.',
    'Turnover sequence':
      'Record the unit condition, replace used supplies and linen, clean guest areas, and inspect before handover.',
    'Quality checks':
      'Check each guest area, record maintenance issues and confirm who resolved them before releasing the unit.',
    'Handover and escalation':
      'Record outstanding work, assign owners and flag urgent issues at the next handover.',
    'Booking response': messages['Booking enquiry'],
    'Arrival message': messages['Pre-arrival'],
    'Departure follow-up': messages['Post-stay'],
    'Property identification': [profile.name, profile.region, profile.country]
      .filter(Boolean)
      .join(' · '),
    'Arrival and departure': profile.arrival,
    'Facilities and amenities': profile.amenities,
    'Property policies': profile.policies,
    'Booking channels': profile.channels,
    'Operational requirements': profile.requirements,
    'Housekeeping and staffing': profile.staffing,
    'Verified emergency contacts and procedures': profile.emergency,
  };
  return templates[kind]
    .map((section) => section + '\n' + (facts[section] || '[Confirm ' + section.toLowerCase() + ']'))
    .join('\n\n');
}

export const checklistTemplates: Record<string, string[]> = {
  'Pre-arrival inspection': [
    'Check access instructions',
    'Inspect guest areas and report hazards',
    'Verify supplies and readiness',
  ],
  'Guest departure': [
    'Confirm handover',
    'Check for overlooked belongings',
    'Record property condition',
  ],
  'Housekeeping and turnover': [
    'Inspect rooms and record issues',
    'Replace used linen and towels',
    'Clean high-touch surfaces',
    'Restock and verify readiness',
  ],
  'Property maintenance': [
    'Record defects',
    'Assign repairs and escalation',
    'Reinspect completed work',
  ],
  'Inventory inspection': [
    'Count against inventory',
    'Record missing or damaged items',
    'Save dated inspection notes',
  ],
  'Safety checks': [
    'Check guest-facing hazards',
    'Check installed safety equipment',
    'Record corrective actions',
  ],
  'Seasonal preparation': [
    'Inspect weather exposure',
    'Confirm seasonal supplies',
    'Review emergency arrangements',
  ],
  'Emergency readiness': [
    'Verify emergency contacts',
    'Check access and evacuation routes',
    'Brief responsible staff',
  ],
  'Staff handover': ['Record open tasks', 'Confirm responsible person', 'Escalate urgent items'],
  'Incident follow-up': [
    'Preserve original records',
    'Confirm estimates and invoices',
    'Record next review date',
  ],
  'Opening and closing': [
    'Inspect property and access points',
    'Review utilities and equipment',
    'Log exceptions',
  ],
};

export const calculators = {
  'Cancellation loss': {
    labels: ['Expected revenue', 'Retained revenue', 'Avoided costs'],
    formula: 'Expected revenue − retained revenue − avoided costs',
    run: (a: number, b: number, c: number) => Math.max(0, a - b - c),
  },
  'Refund exposure': {
    labels: ['Payment received', 'Refund percentage', 'Additional refund expenses'],
    formula: 'Payment received × refund percentage ÷ 100 + refund expenses',
    percent: 1,
    run: (a: number, b: number, c: number) => (a * b) / 100 + c,
  },
  'Damage recovery shortfall': {
    labels: ['Documented or estimated losses', 'Recovered amount'],
    formula: 'Losses − recovered amount, minimum zero',
    run: (a: number, b: number) => Math.max(0, a - b),
  },
  'Unexpected expenses': {
    labels: ['Final or estimated expenses', 'Budgeted expenses'],
    formula: 'Expenses − budget, minimum zero',
    run: (a: number, b: number) => Math.max(0, a - b),
  },
  'Booking profitability': {
    labels: ['Booking revenue', 'Operating costs', 'Channel fees'],
    formula: 'Revenue − operating costs − channel fees',
    run: (a: number, b: number, c: number) => a - b - c,
  },
  'Break-even occupancy': {
    labels: ['Fixed costs for period', 'Contribution per occupied unit-night', 'Available unit-nights'],
    formula: 'Fixed costs ÷ contribution per occupied unit-night ÷ available unit-nights × 100',
    ratio: true,
    run: (a: number, b: number, c: number) => (a / b / c) * 100,
  },
  'Cost per stay': {
    labels: ['Operating costs', 'Number of stays'],
    formula: 'Operating costs ÷ number of stays',
    run: (a: number, b: number) => a / b,
  },
};
export type Calculator = keyof typeof calculators;
export function calculate(kind: Calculator, values: number[]) {
  const calculator = calculators[kind];
  if (
    values.length !== calculator.labels.length ||
    values.some((v) => !Number.isFinite(v) || v < 0 || v > 1e9) ||
    ('percent' in calculator && values[calculator.percent] > 100) ||
    (kind === 'Break-even occupancy' &&
      (!Number.isInteger(values[2]) || values[1] === 0 || values[2] === 0)) ||
    (kind === 'Cost per stay' && (!Number.isInteger(values[1]) || values[1] === 0))
  )
    throw Error(
      'Enter valid non-negative amounts and a positive whole count where required. Percentages must be 0–100.',
    );
  const [a, b, c = 0] = values;
  const result = calculator.run(a, b, c);
  if (!Number.isFinite(result) || Math.abs(result) > 1e12)
    throw Error('The result is outside the supported range.');
  return result;
}
export function money(value: number, currency: string) {
  const format = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  const amount = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  return format.format(amount);
}
