'use client';

import { useRef, useState, type ReactNode } from 'react';
import { moduleIcons } from './module-icons';
import { airbnbReferences } from '../lib/references';
import { deadline } from '../lib/domain';
import {
  assessment,
  auditText,
  auditTopics,
  calculate,
  calculators,
  checklistTemplates,
  documentText,
  guestMessage,
  messages,
  modules,
  money,
  questions,
  responses,
  templates,
  type Answer,
  type Calculator,
  type Checklist,
  type DocumentKind,
  type MessageKind,
  type Module,
  type Profile,
  type Report,
} from '../lib/workspace';

export type Draft = Pick<Report, 'title' | 'text' | 'module'> &
  Partial<Pick<Report, 'id' | 'date' | 'record'>>;
export type Handoff = {
  template?: string;
  text?: string;
  amounts?: number[];
  outcome?: string;
  currency?: string;
};
type Props = {
  section: Module;
  profile: Profile;
  demo: boolean;
  ai: boolean;
  handoff?: Handoff;
  checklist: Checklist | null;
  record?: Report['record'];
  onDraft: (item: Draft) => void;
  onGo: (module: Module, data?: Handoff) => void;
  onChecklist: (item: Checklist | null) => void;
  saveChecklist: (item: Checklist) => void;
  notify: (notice: string) => void;
  onAIBalance: () => void;
};

const sampleAnswers: Record<string, Answer> = {
  safety: 'Confirmed',
  security: 'Partial',
  emergency: 'Missing',
  booking: 'Confirmed',
  policy: 'Partial',
  communications: 'Confirmed',
  damage: 'Unknown',
  financial: 'Partial',
  cleaning: 'Confirmed',
  maintenance: 'Partial',
  documentation: 'Missing',
  staff: 'Unknown',
  disputes: 'Confirmed',
  incident: 'Unknown',
};
const sampleAudit =
  'No smoking indoors. A cleaning fee may apply at our discretion. Strip all beds and start a load of laundry before you leave. Quiet hours will be explained after arrival.';
const sampleFacts =
  'During the departure inspection, the host observed damage to a bedside table. A dated condition photo and an estimate were recorded. Repair has not yet been invoiced.';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label>
      {label}
      {children}
    </label>
  );
}
function Select({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {values.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
    </Field>
  );
}
function ReportButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="hs-button solid" onClick={onClick}>
      {children}
    </button>
  );
}
function Assisted({
  kind,
  text,
  context,
  language,
  done,
  keys,
}: {
  kind: 'audit' | 'communication' | 'document' | 'incident';
  text: string;
  context: string;
  language: string;
  done: (text: string) => void;
  keys: Pick<Props, 'onAIBalance'>;
}) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const retry = useRef<{ fingerprint: string; id: string } | null>(null);
  async function run() {
    setBusy(true);
    const fingerprint = JSON.stringify([kind, text, context, language]);
    const requestId =
      retry.current?.fingerprint === fingerprint ? retry.current.id : crypto.randomUUID();
    retry.current = { fingerprint, id: requestId };
    setStatus('Preparing draft…');
    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, text, context, language, requestId }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (
          [400, 401, 402, 403, 410, 429, 502].includes(response.status) ||
          (response.status === 409 && data.error?.startsWith('Start a new'))
        )
          retry.current = null;
        throw Error(data.error ?? 'AI request failed.');
      }
      retry.current = null;
      done(data.report);
      setStatus('AI draft ready. Verify facts before using it.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'AI request failed. Retry the same input.');
    } finally {
      setBusy(false);
      keys.onAIBalance();
    }
  }
  return (
    <div className="hs-ai">
      <button
        className="hs-button"
        type="button"
        disabled={busy || text.trim().length < 12 || !language.trim()}
        onClick={() => void run()}
      >
        Draft with AI · 1 credit
      </button>
      <small>
        Optional. Sends the source text and drafting context to OpenAI. Remove private guest information
        and access codes first.
      </small>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
function Readiness({ profile, demo, record, onDraft, onGo }: Props) {
  const [answers, setAnswers] = useState<Record<string, Answer>>(
    record?.kind === 'readiness' ? record.answers : demo ? sampleAnswers : {},
  );
  const result = assessment(answers);
  const priority = ['critical', 'high', 'moderate', 'low'] as const;
  const findingText = (row: (typeof questions)[number]) =>
    `${row[3].toUpperCase()} · ${row[1]} · ${answers[row[0]] ?? 'Unknown'}\n${row[2]}\nAction · ${row[4]}\nRecommended tool · ${row[6]}`;
  function prepare() {
    const immediate = result.findings.filter((row) => row[3] === 'critical' || row[3] === 'high');
    const improvements = result.findings.filter((row) => row[3] === 'moderate' || row[3] === 'low');
    onDraft({
      module: 'readiness',
      title: 'Property readiness assessment',
      record: { kind: 'readiness', answers },
      text: [
        `${profile.name} · ${profile.type}`,
        result.score === null
          ? 'No applicable questions.'
          : `Readiness score ${result.score}% (${result.verified}/${result.possible} weighted points)`,
        `${result.unknown} unknown controls. Confirmed earns full weight, Partial half, Missing/Unknown zero. Not applicable is excluded.`,
        'Immediate action plan',
        ...immediate.map(findingText),
        'Longer-term improvements',
        ...improvements.map(findingText),
        'Self-assessment for operational planning. It does not certify safety or regulatory compliance.',
      ].join('\n\n'),
    });
  }
  return (
    <>
      <div className="hs-summary">
        <strong>{result.score === null ? 'Unscored' : result.score + '%'}</strong>
        <div>
          <h3>Operational readiness</h3>
          <p>
            {result.verified} of {result.possible} weighted points · {result.unknown} unknown
          </p>
        </div>
      </div>
      <p>
        Confirmed earns full weight, Partial earns half, and Unknown or Missing earns zero. Not
        applicable is excluded.
      </p>
      {result.findings.some((row) => row[3] === 'critical') && (
        <p className="hs-alert">
          Critical actions remain open. Review guest safety, emergency preparedness and staff readiness
          before relying on the score.
        </p>
      )}
      <div className="hs-question-list">
        {questions.map(([id, title, question]) => (
          <label key={id}>
            <span>
              <strong>{title}</strong>
              <small>{question}</small>
            </span>
            <select
              value={answers[id] ?? 'Unknown'}
              onChange={(e) => setAnswers({ ...answers, [id]: e.target.value as Answer })}
            >
              {responses.map((answer) => (
                <option key={answer}>{answer}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <h3>Improvement plan</h3>
      {priority.map((level) => {
        const rows = result.findings.filter((row) => row[3] === level);
        return (
          rows.length > 0 && (
            <div key={level} className="hs-findings">
              <h4>{level[0].toUpperCase() + level.slice(1)} priority</h4>
              {rows.map((row) => (
                <article key={row[0]}>
                  <strong>
                    {row[1]} · {answers[row[0]] ?? 'Unknown'}
                  </strong>
                  <p>{row[4]}</p>
                  <button className="hs-button" onClick={() => onGo(row[5], { template: row[6] })}>
                    {row[6]}
                  </button>
                </article>
              ))}
            </div>
          )
        );
      })}
      <ReportButton onClick={prepare}>Prepare assessment report</ReportButton>
    </>
  );
}
function Audit(props: Props) {
  const { profile, demo, handoff, ai, onDraft, onGo } = props;
  const [topic, setTopic] = useState(handoff?.template ?? auditTopics[0]);
  const [source, setSource] = useState(handoff?.text ?? (demo ? sampleAudit : profile.policies));
  const [findings, setFindings] = useState<ReturnType<typeof auditText> | null>(null);
  const [rewritten, setRewritten] = useState('');
  const checkout = profile.arrival
    ? [profile.arrival, 'Please let us know if you have questions about departure or key return.'].join(
        '\n\n',
      )
    : 'Please check out by [Confirm local time]. Let us know if you have any questions about departure.';
  function run() {
    if (source.trim().length < 12) {
      props.notify('Enter the guest-facing wording you want to review.');
      return;
    }
    const found = auditText(source, topic);
    setFindings(found);
    const reviewed = source
      .split(/\n|(?<=[.!?])\s+(?=[A-Z])/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const item = found.find((entry) => entry.line === line);
        return item ? '[Confirm and replace “' + line + '”] ' + item.replacement : line;
      })
      .join('\n');
    setRewritten(reviewed);
    onDraft({
      module: 'audit',
      title: topic + ' audit',
      text: [
        `General operational recommendations · ${profile.name}`,
        found.length
          ? `${found.length} checks to review.`
          : 'No matching issues in this rule-based check. Review the original wording independently.',
        ...found.map((item) =>
          [
            item.priority + (item.line ? ' · “' + item.line + '”' : ''),
            item.reason,
            'Suggested change · ' + item.replacement,
          ].join('\n'),
        ),
        'Editable policy draft\n' + reviewed,
        'Guest checkout message\n' + checkout,
        'Cleaner turnover checklist\n' +
          checklistTemplates['Housekeeping and turnover'].map((item) => '□ ' + item).join('\n'),
        'Confirm applicable platform terms and local requirements separately.',
      ].join('\n\n'),
    });
  }
  return (
    <>
      <Select label="Audit topic" values={auditTopics} value={topic} onChange={setTopic} />
      <Field label="Guest-facing wording">
        <textarea
          rows={7}
          maxLength={12000}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
      </Field>
      <div className="hs-actions">
        <ReportButton onClick={run}>Review wording</ReportButton>
        {findings && (
          <>
            <button
              className="hs-button"
              onClick={() => onGo('documents', { template: 'Checkout instructions', text: checkout })}
            >
              Prepare checkout instructions
            </button>
            <button
              className="hs-button"
              onClick={() => onGo('checklists', { template: 'Housekeeping and turnover' })}
            >
              Open cleaner checklist
            </button>
            <button
              className="hs-button"
              onClick={() => onGo('documents', { template: 'House rules', text: rewritten })}
            >
              Open corrected wording
            </button>
          </>
        )}
      </div>
      {findings && (
        <div className="hs-findings">
          {findings.map((item, index) => (
            <article key={index}>
              <strong>
                {item.priority} · {item.reason}
              </strong>
              {item.line && <blockquote>{item.line}</blockquote>}
              <p>{item.replacement}</p>
            </article>
          ))}
        </div>
      )}
      {ai && (
        <Assisted
          kind="audit"
          text={source}
          context={topic}
          language={profile.language || 'English'}
          done={(text) => onDraft({ module: 'audit', title: topic + ' AI audit', text })}
          keys={props}
        />
      )}
    </>
  );
}
function Messages(props: Props) {
  const { profile, handoff, ai, onDraft } = props;
  const [kind, setKind] = useState<MessageKind>(
    Object.hasOwn(messages, handoff?.template ?? '')
      ? (handoff!.template as MessageKind)
      : 'Booking enquiry',
  );
  const [tone, setTone] = useState('Neutral');
  const [language, setLanguage] = useState(profile.language || 'English');
  const [facts, setFacts] = useState(handoff?.text ?? '');
  const [outcome, setOutcome] = useState(handoff?.outcome ?? '');
  const options = ['English', 'Español', 'Français', 'Português', 'Deutsch', 'Italiano'];
  const baseLanguage = language === 'English' || language === 'Español';
  const message = guestMessage(profile, kind, tone, facts, outcome, language);
  return (
    <>
      <div className="hs-fields">
        <Select
          label="Situation"
          values={Object.keys(messages)}
          value={kind}
          onChange={(v) => setKind(v as MessageKind)}
        />
        <Select label="Tone" values={['Neutral', 'Warm', 'Formal']} value={tone} onChange={setTone} />
        <Select
          label="Draft language"
          values={options.includes(language) ? options : [language, ...options]}
          value={language}
          onChange={setLanguage}
        />
      </div>
      <Field label="Verified details">
        <textarea rows={5} maxLength={7000} value={facts} onChange={(e) => setFacts(e.target.value)} />
      </Field>
      <Field label="Desired outcome">
        <input maxLength={400} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
      </Field>
      {baseLanguage ? (
        <ReportButton
          onClick={() => onDraft({ module: 'messages', title: kind + ' message', text: message })}
        >
          Prepare message
        </ReportButton>
      ) : (
        <p>
          Standard templates are available in English and Spanish.{' '}
          {ai
            ? 'Use AI to draft in your selected language.'
            : 'Choose a standard template language to continue.'}
        </p>
      )}
      {ai && (
        <Assisted
          kind="communication"
          text={message}
          context={`${kind} · ${tone}`}
          language={language}
          done={(text) => onDraft({ module: 'messages', title: kind + ' message', text })}
          keys={props}
        />
      )}
    </>
  );
}
function Studio(props: Props) {
  const { profile, handoff, ai, onDraft } = props;
  const initial = Object.hasOwn(templates, handoff?.template ?? '')
    ? (handoff!.template as DocumentKind)
    : 'Welcome guide';
  const [kind, setKind] = useState<DocumentKind>(initial);
  const [content, setContent] = useState(handoff?.text ?? documentText(profile, initial));
  return (
    <>
      <Select
        label="Document template"
        values={Object.keys(templates)}
        value={kind}
        onChange={(v) => {
          setKind(v as DocumentKind);
          setContent(documentText(profile, v as DocumentKind));
        }}
      />
      {content.includes('[Confirm ') && (
        <p className="hs-alert">Confirm the marked details before distributing this document.</p>
      )}
      <Field label="Document draft">
        <textarea
          rows={10}
          maxLength={14000}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
      </Field>
      <ReportButton onClick={() => onDraft({ module: 'documents', title: kind, text: content })}>
        Review document
      </ReportButton>
      {ai && (
        <Assisted
          kind="document"
          text={content}
          context={kind}
          language={profile.language || 'English'}
          done={setContent}
          keys={props}
        />
      )}
    </>
  );
}
function Finance({ profile, handoff, onDraft, notify }: Props) {
  const selected = Object.hasOwn(calculators, handoff?.template ?? '')
    ? (handoff!.template as Calculator)
    : 'Cancellation loss';
  const [kind, setKind] = useState<Calculator>(selected);
  const [values, setValues] = useState((handoff?.amounts ?? []).map(String));
  const [result, setResult] = useState<number | null>(null);
  const model = calculators[kind];
  const currency = handoff?.currency ?? profile.currency;
  const output = (value: number) =>
    'ratio' in model
      ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value) + '%'
      : money(value, currency);
  function run() {
    try {
      if (model.labels.some((_, i) => !values[i]?.trim()))
        throw Error('Enter an amount in each field. Enter 0 where applicable.');
      const raw = model.labels.map((_, i) => Number(values[i]));
      const amount = calculate(kind, raw);
      setResult(amount);
      onDraft({
        module: 'finance',
        title: kind,
        text: [
          output(amount),
          model.formula,
          ...model.labels.map((label, i) => {
            const count =
              (kind === 'Cost per stay' && i === 1) || (kind === 'Break-even occupancy' && i === 2);
            return (
              label +
              ' · ' +
              ('percent' in model && model.percent === i
                ? raw[i] + '%'
                : count
                  ? raw[i]
                  : money(raw[i], currency))
            );
          }),
          kind === 'Break-even occupancy' && amount > 100
            ? 'Break-even exceeds the available unit-night capacity.'
            : '',
          'Uses entered values and the selected property currency. No currency conversion is applied.',
        ]
          .filter(Boolean)
          .join('\n\n'),
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Check the amounts.');
    }
  }
  return (
    <>
      <Select
        label="Calculator"
        values={Object.keys(calculators)}
        value={kind}
        onChange={(v) => {
          setKind(v as Calculator);
          setValues([]);
          setResult(null);
        }}
      />
      <p>
        <strong>Formula</strong> {model.formula}
      </p>
      <p>Calculation currency · {currency}</p>
      <div className="hs-fields">
        {model.labels.map((label, index) => (
          <Field key={label} label={label}>
            <input
              type="number"
              min={0}
              max={1e9}
              step="any"
              value={values[index] ?? ''}
              onChange={(e) => {
                const next = [...values];
                next[index] = e.target.value;
                setValues(next);
                setResult(null);
              }}
            />
          </Field>
        ))}
      </div>
      <ReportButton onClick={run}>Calculate</ReportButton>
      {result !== null && (
        <p className="hs-summary" role="status">
          <strong>{output(result)}</strong>
          <span>{kind === 'Break-even occupancy' && result > 100 ? 'Above 100% capacity' : kind}</span>
        </p>
      )}
    </>
  );
}
function Checklists({ profile, handoff, checklist, onChecklist, saveChecklist, onDraft }: Props) {
  const initial =
    handoff?.template && Object.hasOwn(checklistTemplates, handoff.template)
      ? handoff.template
      : 'Housekeeping and turnover';
  const [kind, setKind] = useState(initial);
  const make = (name: string): Checklist => ({
    id: crypto.randomUUID(),
    propertyId: profile.id,
    title: name,
    tasks: (checklistTemplates[name] ?? []).map((text) => ({
      id: crypto.randomUUID(),
      text,
      owner: '',
      category: name,
      done: false,
    })),
  });
  const item = checklist;
  const update = (id: string, patch: Partial<Checklist['tasks'][number]>) =>
    item &&
    onChecklist({
      ...item,
      tasks: item.tasks.map((task) => (task.id === id ? { ...task, ...patch } : task)),
    });
  const print = () =>
    item &&
    onDraft({
      module: 'checklists',
      title: item.title,
      text: [
        profile.name,
        profile.staffing,
        ...item.tasks.map(
          (task) =>
            `${task.done ? '☑' : '□'} ${task.text}${task.category ? ' · ' + task.category : ''}${task.owner ? ' · ' + task.owner : ''}`,
        ),
      ]
        .filter(Boolean)
        .join('\n'),
    });
  return (
    <>
      <div className="hs-actions">
        <Select
          label="Task template"
          values={['Custom checklist', ...Object.keys(checklistTemplates)]}
          value={kind}
          onChange={setKind}
        />
        <button className="hs-button solid" onClick={() => onChecklist(make(kind))}>
          Create checklist
        </button>
      </div>
      {item && (
        <>
          <Field label="Checklist title">
            <input
              value={item.title}
              maxLength={120}
              onChange={(e) => onChecklist({ ...item, title: e.target.value })}
            />
          </Field>
          <p>
            {item.tasks.filter((task) => task.done).length} of {item.tasks.length} complete ·{' '}
            {profile.staffing || 'Assign responsibility as needed'}
          </p>
          <div className="hs-tasks">
            {item.tasks.map((task, index) => (
              <div key={task.id}>
                <label className="hs-check">
                  <input
                    type="checkbox"
                    checked={task.done}
                    onChange={(e) => update(task.id, { done: e.target.checked })}
                  />
                  <span>Complete task {index + 1}</span>
                </label>
                <Field label="Task">
                  <input
                    value={task.text}
                    maxLength={500}
                    onChange={(e) => update(task.id, { text: e.target.value })}
                  />
                </Field>
                <Field label="Category">
                  <input
                    value={task.category}
                    maxLength={120}
                    onChange={(e) => update(task.id, { category: e.target.value })}
                  />
                </Field>
                <Field label="Assigned to">
                  <input
                    value={task.owner}
                    maxLength={120}
                    onChange={(e) => update(task.id, { owner: e.target.value })}
                  />
                </Field>
                <button
                  className="hs-button danger"
                  onClick={() =>
                    onChecklist({ ...item, tasks: item.tasks.filter((value) => value.id !== task.id) })
                  }
                >
                  Remove task {index + 1}
                </button>
              </div>
            ))}
          </div>
          <div className="hs-actions">
            <button
              className="hs-button"
              disabled={item.tasks.length >= 100}
              onClick={() =>
                onChecklist({
                  ...item,
                  tasks: [
                    ...item.tasks,
                    { id: crypto.randomUUID(), text: '', category: '', owner: '', done: false },
                  ],
                })
              }
            >
              Add task
            </button>
            <button
              className="hs-button"
              onClick={() =>
                onChecklist({ ...item, tasks: item.tasks.map((task) => ({ ...task, done: false })) })
              }
            >
              Reset completion
            </button>
            <button
              className="hs-button"
              onClick={() =>
                onChecklist({
                  ...item,
                  id: crypto.randomUUID(),
                  title: (item.title + ' copy').slice(0, 120),
                })
              }
            >
              Duplicate checklist
            </button>
            <button className="hs-button solid" onClick={() => saveChecklist(item)}>
              Save checklist
            </button>
            <button className="hs-button" onClick={print}>
              Prepare staff printout
            </button>
          </div>
        </>
      )}
    </>
  );
}

const incidentTypes = [
  'Property damage',
  'Missing inventory',
  'Noise or conduct',
  'Safety incident',
  'Maintenance or service disruption',
  'Payment or booking dispute',
  'Other',
];
const evidenceOptions = [
  'Dated condition photos',
  'Booking terms or correspondence',
  'Written estimate or invoice',
  'Staff observation log',
  'Payment or recovery record',
];
type Incident = Extract<NonNullable<Report['record']>, { kind: 'incident' }>;
function IncidentPanel(props: Props) {
  const { profile, demo, record, ai, onDraft, onGo, notify } = props;
  const [item, setItem] = useState<Incident>(
    record?.kind === 'incident'
      ? record
      : {
          kind: 'incident',
          classification: incidentTypes[0],
          observedAt: '',
          channel: 'General / direct booking',
          facts: demo ? sampleFacts : '',
          reference: '',
          evidence: demo ? [evidenceOptions[0], evidenceOptions[2]] : [],
          currency: profile.currency,
          losses: demo
            ? [{ label: 'Table repair', amount: '185.50', status: 'Estimate' }]
            : [{ label: '', amount: '', status: 'Estimate' }],
          recovered: '0',
          followUp: '',
          checkout: '',
          filing: '',
          timeZone: '',
        },
  );
  const change = (values: Partial<Incident>) => setItem({ ...item, ...values });
  const currency = item.currency ?? profile.currency;
  const digits =
    new Intl.NumberFormat(undefined, { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  const step = 1 / 10 ** digits;
  function details() {
    const amount = (value: string) => {
      if (
        !/^(?:\d+)(?:\.\d+)?$/.test(value.trim()) ||
        !Number.isFinite(Number(value)) ||
        Number(value) > 1e9 ||
        (value.split('.')[1]?.length ?? 0) > digits
      )
        throw Error('Enter valid amounts using the currency’s decimal precision.');
      return Math.round(Number(value) * 10 ** digits);
    };
    const lines = item.losses.filter((line) => line.label.trim() || line.amount.trim());
    if (lines.some((line) => !line.label.trim())) throw Error('Add a description for every expense.');
    const confirmed =
      lines
        .filter((line) => line.status === 'Confirmed expense')
        .reduce((total, line) => total + amount(line.amount), 0) /
      10 ** digits;
    const estimates =
      lines
        .filter((line) => line.status === 'Estimate')
        .reduce((total, line) => total + amount(line.amount), 0) /
      10 ** digits;
    const paid = amount(item.recovered || '0') / 10 ** digits;
    const shortfall = calculate('Damage recovery shortfall', [confirmed + estimates, paid]);
    return { confirmed, estimates, paid, shortfall, lines };
  }
  function report(mode: 'report' | 'message' | 'finance') {
    try {
      const { confirmed, estimates, paid, shortfall, lines } = details();
      if (mode !== 'finance' && !item.facts.trim())
        throw Error('Record the facts you observed before drafting.');
      if (mode === 'finance') {
        onGo('finance', {
          template: 'Damage recovery shortfall',
          amounts: [confirmed + estimates, paid],
          currency,
        });
        return;
      }
      const summary = [
        item.facts,
        ...lines.map(
          (line) => line.label + ' · ' + line.status + ' · ' + money(Number(line.amount), currency),
        ),
        'Confirmed expenses: ' + money(confirmed, currency),
        'Estimates to verify: ' + money(estimates, currency),
        'Amount already recovered: ' + money(paid, currency),
      ].join('\n');
      const documentedBalance = Math.max(0, confirmed - paid);
      const request =
        documentedBalance > 0
          ? `Please review the documented outstanding expenses of ${money(documentedBalance, currency)}. Let us know if you agree to reimburse this amount or have information we should consider.`
          : 'Please share any relevant information so we can review the facts and confirm next steps.';
      if (mode === 'message') {
        onGo('messages', { template: 'Property damage', text: summary, outcome: request });
        return;
      }
      const facts = [
        item.classification,
        [
          item.observedAt ? 'Observed ' + item.observedAt.replace('T', ' ') : '',
          item.timeZone,
          item.reference,
        ]
          .filter(Boolean)
          .join(' · '),
        item.channel,
        summary,
        'Estimated recovery shortfall · ' + money(shortfall, currency),
        `Evidence readiness · ${item.evidence.length} of ${evidenceOptions.length} items recorded`,
        ...evidenceOptions.map(
          (entry) => (item.evidence.includes(entry) ? 'Recorded · ' : 'To check · ') + entry,
        ),
        'Preserve source files and dates, keep originals separate from working copies, and record who collected them.',
        'Follow-up\n' +
          (item.followUp || 'Verify estimates, confirm evidence and assign a follow-up date.'),
        'Guest reimbursement draft\nHello, we are reviewing the incident described above. ' + request,
        ...(item.channel === 'Airbnb'
          ? [
              'Airbnb Host Damage Protection preparation',
              item.checkout ? 'Checkout · ' + item.checkout : '',
              item.filing
                ? `Owner-verified planning date · ${item.filing} · ${deadline(item.filing, 0).remaining} days from today`
                : 'Confirm applicability and filing dates directly with Airbnb.',
              ...airbnbReferences.map(
                (ref) => ref.topic + ' · ' + ref.url + ' · reviewed ' + ref.verified,
              ),
            ]
          : []),
        'This record does not determine fault, eligibility, coverage or the amount recoverable.',
      ];
      onDraft({
        module: 'incident',
        title: 'Incident and dispute report',
        text: facts.filter(Boolean).join('\n\n'),
        record: item,
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Review the incident details.');
    }
  }
  return (
    <>
      <div className="hs-fields">
        <Select
          label="Incident type"
          values={incidentTypes}
          value={item.classification}
          onChange={(classification) => change({ classification })}
        />
        <Select
          label="Booking context"
          values={['General / direct booking', 'Airbnb', 'Booking.com', 'Vrbo', 'Other platform']}
          value={item.channel}
          onChange={(channel) => change({ channel })}
        />
        <Field label="Observed date and time">
          <input
            type="datetime-local"
            value={item.observedAt}
            onChange={(e) => change({ observedAt: e.target.value })}
          />
        </Field>
        <Field label="Time zone or local offset">
          <input
            maxLength={80}
            value={item.timeZone}
            onChange={(e) => change({ timeZone: e.target.value })}
          />
        </Field>
        <Field label="Internal reference (optional)">
          <input
            maxLength={120}
            value={item.reference}
            onChange={(e) => change({ reference: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Factual observations">
        <textarea
          rows={5}
          maxLength={7000}
          value={item.facts}
          onChange={(e) => change({ facts: e.target.value })}
        />
      </Field>
      <h3>Itemised losses · {currency}</h3>
      <p>Record estimates separately from confirmed expenses. Use one row per item.</p>
      {item.losses.map((line, index) => {
        const update = (patch: Partial<typeof line>) =>
          change({ losses: item.losses.map((old, i) => (i === index ? { ...old, ...patch } : old)) });
        return (
          <div key={index} className="hs-fields hs-loss">
            <Field label={`Item ${index + 1} description`}>
              <input
                value={line.label}
                maxLength={150}
                onChange={(e) => update({ label: e.target.value })}
              />
            </Field>
            <Field label={`Item ${index + 1} amount`}>
              <input
                type="number"
                min={0}
                max={1e9}
                step={step}
                value={line.amount}
                onChange={(e) => update({ amount: e.target.value })}
              />
            </Field>
            <Select
              label={`Item ${index + 1} status`}
              values={['Estimate', 'Confirmed expense']}
              value={line.status}
              onChange={(status) => update({ status: status as typeof line.status })}
            />
            <button
              className="hs-button danger"
              onClick={() => change({ losses: item.losses.filter((_, i) => i !== index) })}
            >
              Remove item {index + 1}
            </button>
          </div>
        );
      })}
      <div className="hs-actions">
        <button
          className="hs-button"
          disabled={item.losses.length >= 40}
          onClick={() =>
            change({ losses: [...item.losses, { label: '', amount: '', status: 'Estimate' }] })
          }
        >
          Add expense
        </button>
      </div>
      <Field label="Amount already recovered">
        <input
          type="number"
          value={item.recovered}
          min={0}
          step={step}
          onChange={(e) => change({ recovered: e.target.value })}
        />
      </Field>
      <h3>Evidence readiness</h3>
      <p>Keep evidence originals in your own storage. Record what exists here.</p>
      {evidenceOptions.map((label) => (
        <label key={label} className="hs-check">
          <input
            type="checkbox"
            checked={item.evidence.includes(label)}
            onChange={(e) =>
              change({
                evidence: e.target.checked
                  ? [...item.evidence, label]
                  : item.evidence.filter((v) => v !== label),
              })
            }
          />
          {label}
        </label>
      ))}
      <Field label="Follow-up actions and dates">
        <textarea
          rows={3}
          maxLength={3000}
          value={item.followUp}
          onChange={(e) => change({ followUp: e.target.value })}
        />
      </Field>
      {item.channel === 'Airbnb' && (
        <div className="hs-reference">
          <h3>Airbnb Host Damage Protection</h3>
          <p>
            Review the terms that apply to the booking. Enter a date only after verifying it in the
            applicable source.
          </p>
          {airbnbReferences.map((ref) => (
            <p key={ref.url}>
              <a href={ref.url} target="_blank" rel="noreferrer">
                {ref.topic}
              </a>{' '}
              · reviewed {ref.verified}. {ref.limitation}
            </p>
          ))}
          <div className="hs-fields">
            <Field label="Guest checkout date">
              <input
                type="date"
                value={item.checkout}
                onChange={(e) => change({ checkout: e.target.value })}
              />
            </Field>
            <Field label="Verified filing date (entered by you)">
              <input
                type="date"
                value={item.filing}
                onChange={(e) => change({ filing: e.target.value })}
              />
            </Field>
          </div>
        </div>
      )}
      <div className="hs-actions">
        <ReportButton onClick={() => report('report')}>Prepare incident report</ReportButton>
        <button className="hs-button" onClick={() => report('message')}>
          Draft reimbursement communication
        </button>
        <button className="hs-button" onClick={() => report('finance')}>
          Calculate recovery shortfall
        </button>
        <button
          className="hs-button"
          onClick={() => onGo('checklists', { template: 'Incident follow-up' })}
        >
          Open follow-up checklist
        </button>
      </div>
      {ai && (
        <Assisted
          kind="incident"
          text={item.facts}
          context={item.classification}
          language={profile.language || 'English'}
          done={(text) =>
            onDraft({ module: 'incident', title: 'Incident narrative', text, record: item })
          }
          keys={props}
        />
      )}
    </>
  );
}
export function ModulePanel(props: Props) {
  const details = modules.find(([id]) => id === props.section)!;
  const Icon = moduleIcons[props.section];
  const Component = {
    readiness: Readiness,
    audit: Audit,
    messages: Messages,
    incident: IncidentPanel,
    documents: Studio,
    checklists: Checklists,
    finance: Finance,
  }[props.section];
  return (
    <section className="hs-panel hs-module">
      <div className="hs-module-heading">
        <span className="hs-icon-tile"><Icon size={20} aria-hidden="true" /></span>
        <div>
          <h2>{details[1]}</h2>
          <p>{details[2]}</p>
        </div>
      </div>
      <Component {...props} />
    </section>
  );
}
