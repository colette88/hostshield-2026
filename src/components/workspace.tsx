'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Building2,
  Download,
  FileText,
  LayoutDashboard,
  Library,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { moduleIcons } from './module-icons';
import {
  emptyWorkspace,
  modules,
  newProfile,
  profileFields,
  profileSchema,
  workspaceSchema,
  type Checklist,
  type Module,
  type Profile,
  type Report,
  type Workspace,
} from '../lib/workspace';
import { ModulePanel, type Draft, type Handoff } from './modules';

type Pricing = { display: string; checkout: string; credits: number };
type Access = {
  signedIn: boolean;
  active: boolean;
  workspaceId?: string;
  remaining: number;
  aiEnabled?: boolean;
  expiresAt?: string | null;
};
const sample: Profile = {
  id: '71f41770-fa52-46e7-99c4-af995bf71d70',
  name: 'Juniper House',
  type: 'Boutique guesthouse',
  country: 'Canada',
  region: 'British Columbia',
  currency: 'CAD',
  language: 'English',
  channels: 'Direct booking and Booking.com',
  units: 4,
  capacity: 10,
  amenities: 'Shared lounge and garden',
  arrival: 'Check-in from 3:00 pm. Checkout by 10:00 am local time.',
  staffing: 'On-site host and contracted housekeeping',
  policies:
    'No smoking indoors. A cleaning fee may apply at our discretion. Quiet hours are explained on arrival.',
  requirements: 'Record and escalate outstanding maintenance at staff handover.',
  emergency: '',
};
const sections = [
  ['dashboard', 'Overview'],
  ['profiles', 'Properties'],
  ...modules.map(([id, title]) => [id, title] as const),
  ['saved', 'Saved work'],
] as const;
type Section = 'dashboard' | 'profiles' | 'saved' | Module;
const longPropertyFields = [
  'amenities',
  'arrival',
  'staffing',
  'policies',
  'requirements',
  'emergency',
];
const propertyFieldGroups = [
  {
    title: 'Property and booking details',
    fields: Object.entries(profileFields).filter(([key]) => !longPropertyFields.includes(key)),
  },
  {
    title: 'Operations and procedures',
    fields: Object.entries(profileFields).filter(([key]) => longPropertyFields.includes(key)),
  },
];

const sectionIcons = {
  dashboard: LayoutDashboard,
  profiles: Building2,
  saved: Library,
  ...moduleIcons,
};
const startDemo: Workspace = { ...emptyWorkspace, profiles: [sample] };
const defaultDraft = { title: '', text: '', module: 'documents' as const };

export function WorkspaceApp({
  demo = false,
  initial,
  accessError,
  pricing,
}: {
  demo?: boolean;
  initial?: Module;
  accessError?: string;
  pricing: Pricing;
}) {
  const [access, setAccess] = useState<Access | null>(null);
  const [accessMessage, setAccessMessage] = useState(
    accessError === 'failed'
      ? 'Whop sign-in could not be completed. Please try again.'
      : accessError
        ? 'Whop sign-in is currently unavailable.'
        : '',
  );
  const [loading, setLoading] = useState(!demo);
  const [data, setData] = useState<Workspace>(demo ? startDemo : emptyWorkspace);
  const [selected, setSelected] = useState(demo ? sample.id : '');
  const [section, setSection] = useState<Section>(initial ?? 'dashboard');
  const [draft, setDraft] = useState<Draft>(defaultDraft);
  const [handoff, setHandoff] = useState<Handoff>();
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [profileForm, setProfileForm] = useState<Profile | null>(null);
  const [opened, setOpened] = useState<Report>();
  const [checklist, setChecklist] = useState<Checklist | null>(null);
  const storage = useRef('');
  const verification = useRef(0);
  const storedValue = useRef<string | null>(null);
  const storageBlocked = useRef(false);
  const importInput = useRef<HTMLInputElement>(null);
  const workarea = useRef<HTMLDivElement>(null);
  const profile = data.profiles.find((item) => item.id === selected) ?? data.profiles[0];

  const go = useCallback((next: Section, transfer?: Handoff) => {
    setSection(next);
    setOpened(undefined);
    setHandoff(transfer);
    setDraft(defaultDraft);
    setChecklist(null);
    setNotice(undefined);
  }, []);

  const showError = useCallback((text: string) => setNotice({ text, error: true }), []);
  const showSuccess = (text: string) => setNotice({ text });

  function openSection(next: Section) {
    go(next);
    if (next === 'profiles') setProfileForm(null);
    window.requestAnimationFrame(() => workarea.current?.focus());
  }

  const refresh = useCallback(async () => {
    const check = ++verification.current;
    try {
      const response = await fetch('/api/access', { cache: 'no-store' });
      const details = await response.json();
      if (check !== verification.current) return;
      if (!response.ok) {
        throw Error(details.error);
      }
      setAccess(details);
      setAccessMessage('');
      if (details.active && details.workspaceId) {
        const key = 'hostshield-pro:v1:' + details.workspaceId;
        if (key !== storage.current) {
          const raw = window.localStorage.getItem(key);
          if (storage.current) {
            go('dashboard');
            setProfileForm(null);
          }
          storage.current = key;
          setData(emptyWorkspace);
          setSelected('');
          storageBlocked.current = true;
          storedValue.current = raw;
          if (raw) {
            try {
              setData(workspaceSchema.parse(JSON.parse(raw)));
            } catch {
              showError(
                'Saved data could not be read. Export the original data or import a valid backup from Properties.',
              );
              return;
            }
          }
          storageBlocked.current = false;
        }
      }
    } catch (error) {
      if (check !== verification.current) return;
      setAccess(null);
      setAccessMessage(error instanceof Error ? error.message : 'Access could not be checked.');
    } finally {
      if (check === verification.current) setLoading(false);
    }
  }, [go, showError]);
  useEffect(() => {
    if (demo) return;
    const timer = window.setTimeout(() => void refresh(), 0);
    const checks = window.setInterval(() => void refresh(), 60000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(checks);
    };
  }, [demo, refresh]);

  useEffect(() => {
    if (demo || !access?.active || !access.expiresAt) return;
    const delay = Date.parse(access.expiresAt) - Date.now();
    if (!Number.isFinite(delay) || delay > 60000) return;
    const timer = window.setTimeout(
      () => {
        setAccess(null);
        void refresh();
      },
      Math.max(0, delay),
    );
    return () => window.clearTimeout(timer);
  }, [access, demo, refresh]);

  function save(next: Workspace, replace = false) {
    if (!workspaceSchema.safeParse(next).success) {
      showError(
        'The workspace limit or a field limit was reached. Export a backup and remove unused entries.',
      );
      return false;
    }
    if (!demo) {
      try {
        if (
          !replace &&
          (storageBlocked.current ||
            window.localStorage.getItem(storage.current) !== storedValue.current)
        ) {
          showError(
            'Saved data changed in another tab or could not be read. Reload before saving, or import a backup from Properties.',
          );
          return false;
        }
        const serialized = JSON.stringify(next);
        window.localStorage.setItem(storage.current, serialized);
        storedValue.current = serialized;
        storageBlocked.current = false;
      } catch {
        showError(
          'Browser storage is unavailable or full. Export a backup and free some space before retrying.',
        );
        return false;
      }
    }
    setData(next);
    return true;
  }
  function saveProfile(event: FormEvent) {
    event.preventDefault();
    const checked = profileSchema.safeParse(profileForm);
    if (!checked.success) {
      showError(
        'Check property name, ISO currency code, unit count, capacity and field lengths.',
      );
      return;
    }
    const item = checked.data;
    if (
      save({
        ...data,
        profiles: [...data.profiles.filter((old) => old.id !== item.id), item],
      })
    ) {
      setSelected(item.id);
      setProfileForm(null);
      showSuccess('Property saved in this browser.');
    }
  }
  function download(name: string, content: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importWorkspace(file?: File) {
    if (!file) return;
    try {
      if (file.size > 5000000) throw Error();
      const imported = workspaceSchema.parse(JSON.parse(await file.text()));
      if (!window.confirm('Replace the workspace on this browser with the selected backup?'))
        return;
      if (save(imported, true)) {
        setSelected(imported.profiles[0]?.id ?? '');
        setProfileForm(null);
        go('dashboard');
        showSuccess('Workspace imported.');
      }
    } catch {
      showError('Choose a valid HostShield JSON backup under 5 MB.');
    } finally {
      if (importInput.current) importInput.current.value = '';
    }
  }
  function deleteProperty() {
    if (!profile || !window.confirm('Delete this property and its saved reports and checklists?'))
      return;
    if (
      save({
        ...data,
        profiles: data.profiles.filter((item) => item.id !== profile.id),
        reports: data.reports.filter((item) => item.propertyId !== profile.id),
        checklists: data.checklists.filter((item) => item.propertyId !== profile.id),
      })
    ) {
      setSelected('');
      setProfileForm(null);
      showSuccess('Property deleted.');
    }
  }
  function saveReport() {
    if (!profile || !draft.text.trim() || !draft.title.trim()) {
      showError('Enter a title and report content before saving.');
      return;
    }
    if (
      draft.text.includes('[Confirm ') &&
      !window.confirm('This draft still contains fields to verify. Save it as a draft?')
    )
      return;
    const item: Report = {
      ...draft,
      id: draft.id ?? crypto.randomUUID(),
      propertyId: profile.id,
      date: draft.date ?? new Date().toISOString(),
    };
    if (
      save({
        ...data,
        reports: [item, ...data.reports.filter((report) => report.id !== item.id)],
      })
    ) {
      setDraft(item);
      showSuccess(demo ? 'Sample saved for this demo visit.' : 'Report saved.');
    }
  }
  function saveChecklist(item: Checklist) {
    if (
      !item.title.trim() ||
      !item.tasks.length ||
      item.tasks.some((task) => !task.text.trim())
    ) {
      showError('Enter a title and text for every checklist task.');
      return;
    }
    if (
      save({
        ...data,
        checklists: [item, ...data.checklists.filter((list) => list.id !== item.id)],
      })
    ) {
      setChecklist(item);
      showSuccess(demo ? 'Sample saved for this demo visit.' : 'Checklist saved.');
    }
  }
  const reports = data.reports.filter((item) => item.propertyId === profile?.id);
  const lists = data.checklists.filter((item) => item.propertyId === profile?.id);
  const reportDate = draft.date ?? new Date().toISOString();
  const printable = draft.text.trim() && profile;
  const reportContent = printable
    ? [
        'HostShield Pro',
        draft.title,
        profile.name,
        [profile.region, profile.country].filter(Boolean).join(', '),
        reportDate.slice(0, 10),
        demo ? 'Example report' : '',
        draft.text,
      ]
        .filter(Boolean)
        .join('\n\n')
    : '';

  if (!demo && (loading || !access?.active))
    return (
      <main id="main-content" className="hs-main hs-section hs-gate-page">
        <div className="hs-panel hs-gate">
          <span className="hs-icon-tile">
            <ShieldCheck size={22} aria-hidden="true" />
          </span>
          <h1>Your property workspace</h1>
          <p aria-live="polite">
            {loading
              ? 'Checking your Whop access…'
              : access?.signedIn
                ? 'A valid 12-month HostShield Pro pass is required. Recheck using your purchasing account or buy a new pass.'
                : 'Sign in through Whop using the account you used to purchase HostShield Pro.'}
          </p>
          {accessMessage && (
            <p className="hs-alert" role="status">
              {accessMessage}
            </p>
          )}
          {!loading && (
            <div className="hs-actions">
              <a className="hs-button solid" href="/api/access/start">
                Sign in with Whop
              </a>
              <button className="hs-button" onClick={() => void refresh()}>
                Recheck purchase
              </button>
              {access?.signedIn && (
                <form action="/api/access/logout" method="post">
                  <button className="hs-button">Sign out</button>
                </form>
              )}
              {pricing.checkout && (
                <a href={pricing.checkout} className="hs-button">
                  Buy 12 months · {pricing.display}
                </a>
              )}
              <Link className="hs-button" href="/demo">
                Explore the free demo
              </Link>
            </div>
          )}
        </div>
      </main>
    );

  return (
    <main id="main-content" className="hs-main hs-workspace">
      <div className="hs-screen">
        <div className="hs-workspace-head">
          <div>
            <div className="hs-workspace-label">
              {demo ? (
                <span className="hs-pill demo">Interactive demo</span>
              ) : (
                <p className="hs-kicker">Property workspace</p>
              )}
            </div>
            <h1>{profile?.name || 'HostShield Pro'}</h1>
            <p>
              {demo
                ? 'Explore with fictional data. Changes last for this visit.'
                : profile
                  ? [profile.type, profile.region, profile.country].filter(Boolean).join(' · ')
                  : 'Create a property to start using the tools.'}
            </p>
          </div>
          <div className="hs-actions">
            {!demo && (
              <>
                {access?.expiresAt && (
                  <span className="hs-pill">
                    Access ends{' '}
                    <time dateTime={access.expiresAt}>
                      {new Date(access.expiresAt).toLocaleDateString()}
                    </time>
                  </span>
                )}
                <span className="hs-pill">{access?.remaining ?? 0} AI credits remaining</span>
                <form action="/api/access/logout" method="post">
                  <button className="hs-button">Sign out</button>
                </form>
              </>
            )}
            {demo && (
              <Link href="/#pricing" className="hs-button">
                See Pro access <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </div>
        <div className="hs-shell">
          <nav className="hs-sidebar" aria-label="Workspace tools">
            {sections
              .filter(([id]) => !demo || id !== 'profiles')
              .map(([id, title]) => {
                const Icon = sectionIcons[id];
                return (
                  <button
                    key={id}
                    className={section === id ? 'active' : ''}
                    aria-current={section === id ? 'page' : undefined}
                    onClick={() => openSection(id)}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{title}</span>
                  </button>
                );
              })}
          </nav>
          <div
            className="hs-workarea"
            ref={workarea}
            tabIndex={-1}
            role="region"
            aria-label="Current tool"
          >
            {!demo && data.profiles.length > 0 && (
              <label className="hs-property-select">
                Current property
                <select
                  value={profile?.id ?? ''}
                  onChange={(event) => {
                    setSelected(event.target.value);
                    setProfileForm(null);
                    go(section);
                  }}
                >
                  {data.profiles.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {notice && (
              <p
                className={notice.error ? 'hs-alert' : 'hs-notice'}
                role={notice.error ? 'alert' : 'status'}
              >
                {notice.text}
              </p>
            )}
            {section === 'dashboard' && (
              <section className="hs-panel">
                <h2>Overview</h2>
                {profile ? (
                  <dl className="hs-overview-stats">
                    <div>
                      <dt>Saved reports</dt>
                      <dd>{reports.length}</dd>
                    </div>
                    <div>
                      <dt>Saved checklists</dt>
                      <dd>{lists.length}</dd>
                    </div>
                    <div>
                      <dt>Open checklist tasks</dt>
                      <dd>
                        {lists.flatMap((list) => list.tasks).filter((task) => !task.done).length}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p>Add a property profile to personalise your reports and procedures.</p>
                )}
                {reports.length > 0 && (
                  <div className="hs-row">
                    <strong>Recent assessment and reports</strong>
                    {reports.slice(0, 3).map((report) => (
                      <button
                        className="hs-button"
                        key={report.id}
                        onClick={() => {
                          go(report.module);
                          setDraft(report);
                          setOpened(report);
                        }}
                      >
                        {report.title}
                      </button>
                    ))}
                  </div>
                )}
                {!profile && (
                  <button
                    className="hs-button solid"
                    onClick={() => {
                      go('profiles');
                      setProfileForm(newProfile());
                    }}
                  >
                    Create a property
                  </button>
                )}
                <div className="hs-module-grid">
                  {modules.map(([id, title, description]) => {
                    const Icon = moduleIcons[id];
                    return (
                      <button key={id} className="hs-card" onClick={() => openSection(id)}>
                        <span className="hs-icon-tile">
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span className="hs-card-content">
                          <strong>{title}</strong>
                          <span>{description}</span>
                        </span>
                        <ArrowRight className="hs-card-arrow" size={15} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
            {section === 'profiles' && (
              <section className="hs-panel">
                <h2>Property profiles</h2>
                <p>
                  Data stays on this browser. Export a backup before clearing site data or
                  changing devices.
                </p>
                <div className="hs-actions">
                  <button
                    className="hs-button solid"
                    onClick={() => setProfileForm(newProfile())}
                  >
                    New property
                  </button>
                  {profile && (
                    <>
                      <button className="hs-button" onClick={() => setProfileForm(profile)}>
                        Edit property
                      </button>
                      <button
                        className="hs-button"
                        onClick={() =>
                          setProfileForm({
                            ...profile,
                            id: crypto.randomUUID(),
                            name: (profile.name + ' copy').slice(0, 120),
                          })
                        }
                      >
                        Duplicate property
                      </button>
                      <button className="hs-button danger" onClick={deleteProperty}>
                        Delete property
                      </button>
                    </>
                  )}
                </div>
                {profileForm && (
                  <form className="hs-form" onSubmit={saveProfile}>
                    <h3>
                      {data.profiles.some((item) => item.id === profileForm.id)
                        ? 'Edit property details'
                        : 'New property details'}
                    </h3>
                    {propertyFieldGroups.map(({ title, fields }) => (
                      <fieldset key={title}>
                        <legend>{title}</legend>
                        <div className="hs-fields">
                          {fields.map(([key, label]) => {
                            const field = key as keyof typeof profileFields;
                            const update = (value: string | number) =>
                              setProfileForm({ ...profileForm, [field]: value });
                            return (
                              <label key={field}>
                                {label}
                                {longPropertyFields.includes(field) ? (
                                  <textarea
                                    rows={3}
                                    maxLength={field === 'policies' ? 10000 : 3000}
                                    value={profileForm[field]}
                                    onChange={(e) => update(e.target.value)}
                                  />
                                ) : (
                                  <input
                                    required={['name', 'currency', 'units', 'capacity'].includes(
                                      field,
                                    )}
                                    type={
                                      ['units', 'capacity'].includes(field) ? 'number' : 'text'
                                    }
                                    min={typeof profileForm[field] === 'number' ? 1 : undefined}
                                    maxLength={
                                      field === 'currency'
                                        ? 3
                                        : field === 'channels'
                                          ? 500
                                          : field === 'language'
                                            ? 50
                                            : 120
                                    }
                                    value={profileForm[field]}
                                    onChange={(e) =>
                                      update(
                                        typeof profileForm[field] === 'number'
                                          ? Number(e.target.value)
                                          : field === 'currency'
                                            ? e.target.value.toUpperCase()
                                            : e.target.value,
                                      )
                                    }
                                  />
                                )}
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    ))}
                    <div className="hs-actions">
                      <button className="hs-button solid">Save property</button>
                      <button
                        type="button"
                        className="hs-button"
                        onClick={() => setProfileForm(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
                <div className="hs-storage-actions">
                  <h3>Workspace backup</h3>
                  <div className="hs-actions">
                    <button
                      className="hs-button"
                      onClick={() =>
                        download(
                          'hostshield-workspace.json',
                          window.localStorage.getItem(storage.current) ??
                            JSON.stringify(data, null, 2),
                          'application/json',
                        )
                      }
                    >
                      Export workspace
                    </button>
                    <button className="hs-button" onClick={() => importInput.current?.click()}>
                      Import workspace
                    </button>
                    <input
                      ref={importInput}
                      hidden
                      type="file"
                      accept=".json,application/json"
                      onChange={(e) => void importWorkspace(e.target.files?.[0])}
                    />
                    <button
                      className="hs-button danger"
                      onClick={() => {
                        if (
                          window.confirm(
                            'Delete all local properties and saved work in this browser?',
                          )
                        ) {
                          try {
                            window.localStorage.removeItem(storage.current);
                            storedValue.current = null;
                            storageBlocked.current = false;
                            setData(emptyWorkspace);
                            setSelected('');
                            setProfileForm(null);
                            showSuccess('Local workspace deleted.');
                          } catch {
                            showError(
                              'Browser storage could not be deleted. Check browser site settings.',
                            );
                          }
                        }
                      }}
                    >
                      Delete local workspace
                    </button>
                  </div>
                </div>
              </section>
            )}
            {section === 'saved' && (
              <section className="hs-panel">
                <h2>Saved work</h2>
                {!reports.length && !lists.length && (
                  <div className="hs-empty">
                    <Library size={21} aria-hidden="true" />
                    <p>Save a report or checklist to keep it here for this property.</p>
                  </div>
                )}
                {reports.map((item) => (
                  <div className="hs-list-row" key={item.id}>
                    <span>
                      <strong>{item.title}</strong>
                      <small>{item.date.slice(0, 10)}</small>
                    </span>
                    <button
                      className="hs-button"
                      onClick={() => {
                        go(item.module);
                        setDraft(item);
                        setOpened(item);
                      }}
                    >
                      Open
                    </button>
                    <button
                      className="hs-button danger"
                      onClick={() => {
                        if (window.confirm('Delete this saved report?'))
                          save({
                            ...data,
                            reports: data.reports.filter((report) => report.id !== item.id),
                          });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
                {lists.map((item) => (
                  <div className="hs-list-row" key={item.id}>
                    <span>
                      <strong>{item.title}</strong>
                      <small>
                        {item.tasks.filter((task) => task.done).length} of {item.tasks.length}{' '}
                        complete
                      </small>
                    </span>
                    <button
                      className="hs-button"
                      onClick={() => {
                        go('checklists');
                        setChecklist(item);
                      }}
                    >
                      Open
                    </button>
                    <button
                      className="hs-button danger"
                      onClick={() => {
                        if (window.confirm('Delete this saved checklist?'))
                          save({
                            ...data,
                            checklists: data.checklists.filter((list) => list.id !== item.id),
                          });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </section>
            )}
            {section !== 'dashboard' &&
              section !== 'profiles' &&
              section !== 'saved' &&
              (profile ? (
                <ModulePanel
                  key={profile.id + section + (opened?.id ?? '') + (handoff?.template ?? '')}
                  record={opened?.record}
                  {...{
                    section,
                    profile,
                    demo,
                    handoff,
                    checklist,
                    saveChecklist,
                  }}
                  ai={Boolean(access?.aiEnabled)}
                  onAIBalance={() => void refresh()}
                  onDraft={(next) =>
                    setDraft(
                      opened?.module === next.module
                        ? { ...next, id: opened.id, date: opened.date }
                        : next,
                    )
                  }
                  onGo={go}
                  onChecklist={setChecklist}
                  notify={showError}
                />
              ) : (
                <section className="hs-panel">
                  <h2>Choose a property</h2>
                  <p>Set up a property profile to use this tool.</p>
                  <button
                    className="hs-button solid"
                    onClick={() => {
                      go('profiles');
                      setProfileForm(newProfile());
                    }}
                  >
                    Create a property
                  </button>
                </section>
              ))}
            {printable && (
              <section className="hs-panel hs-report-editor">
                <div className="hs-module-heading">
                  <span className="hs-icon-tile">
                    <FileText size={19} aria-hidden="true" />
                  </span>
                  <h2>Review and export</h2>
                </div>
                <p>Verify these details before sharing. Printed output uses the latest edits.</p>
                <label>
                  Report title
                  <input
                    maxLength={120}
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  />
                </label>
                <label>
                  Report content
                  <textarea
                    rows={14}
                    maxLength={35000}
                    value={draft.text}
                    onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                  />
                </label>
                <div className="hs-actions">
                  <button className="hs-button solid" onClick={saveReport}>
                    Save report
                  </button>
                  <button
                    className="hs-button"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(reportContent)
                        .then(() => showSuccess('Report copied.'))
                        .catch(() =>
                          showError('Clipboard unavailable. Select and copy the report text.'),
                        );
                    }}
                  >
                    Copy report
                  </button>
                  <button
                    className="hs-button"
                    onClick={() => download('hostshield-report.txt', reportContent, 'text/plain')}
                  >
                    <Download size={15} /> Download text
                  </button>
                  <button className="hs-button" onClick={() => window.print()}>
                    <Printer size={15} /> Print or save PDF
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
      {printable && (
        <article className="hs-print">
          <p>HostShield Pro · {demo ? 'Example report' : 'Property operations'}</p>
          <h1>{draft.title}</h1>
          <p>
            {profile.name} · {reportDate.slice(0, 10)}
          </p>
          <div>{draft.text}</div>
        </article>
      )}
    </main>
  );
}
