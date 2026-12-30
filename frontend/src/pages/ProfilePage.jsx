import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  FileCheck2,
  FileText,
  FileUp,
  GraduationCap,
  KeyRound,
  Lightbulb,
  Link2,
  ListChecks,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserRound,
} from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { Field, TextareaField } from '../components/common/Field.jsx';
import SectionHeading from '../components/common/SectionHeading.jsx';
import { api } from '../services/api.js';

export default function ProfilePage({
  profile,
  updateProfile,
  profileIsDemo,
  backendStatus,
  currentUser,
  onUserUpdated,
  onAccountDeleted,
  onProfileSwitched,
  onResetDemo,
  fromWizard,
  onReturnToBuilder,
  onSaveAndCreateResume,
  onUploadResume,
  uploadLoading,
}) {
  const [selected, setSelected] = useState('personal');
  const uploadInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [verifyToken, setVerifyToken] = useState('');
  const [accountMsg, setAccountMsg] = useState('');
  const [deletePass, setDeletePass] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [multiProfiles, setMultiProfiles] = useState([]);
  const [newProfileName, setNewProfileName] = useState('');
  const [creatingProfile, setCreatingProfile] = useState(false);

  const loadMultiProfiles = async () => {
    if (backendStatus !== 'connected') return;
    try {
      const r = await api.listProfiles();
      setMultiProfiles(r?.profiles || []);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (backendStatus !== 'connected') return;
    api.listSessions().then((r) => setSessions(r?.sessions || [])).catch(() => {});
    loadMultiProfiles();
  }, [backendStatus]);

  const scrollTo = (id) => {
    setSelected(id);
    document.getElementById(`profile-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="mx-auto max-w-[1190px]">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="muted-kicker">Your reusable source of truth</p>
          <h1 className="mt-2 text-[28px] font-bold tracking-[-.04em] text-slate-900">Master profile</h1>
          <p className="mt-2 max-w-2xl text-[12px] leading-6 text-slate-500">
            Upload your existing resume to auto-fill every field below, or edit manually. AlignCV uses this profile to create tailored ATS resumes for any job description.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {fromWizard && (
            <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={onReturnToBuilder}>
              Back to builder
            </Button>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-[9px] font-semibold text-emerald-700">
            <ShieldCheck size={13} /> {backendStatus === 'connected' ? 'Saved to your account' : 'Saved in browser'}
          </span>
          <Button variant="secondary" size="sm" onClick={onResetDemo}>
            {profileIsDemo ? 'Reset sample data' : 'Fill sample data'}
          </Button>
          <Button size="sm" icon={ArrowRight} onClick={onSaveAndCreateResume}>
            Create resume from JD
          </Button>
        </div>
      </div>

      <input
        ref={uploadInputRef}
        type="file"
        accept=".docx,.pdf,.txt"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUploadResume(file);
          e.target.value = '';
        }}
      />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onUploadResume(file);
        }}
        className={`mb-5 flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed p-5 transition sm:flex-row sm:items-center ${
          dragging ? 'border-violet-500 bg-violet-50' : 'border-violet-200 bg-white hover:border-violet-300'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-600">
            <FileUp size={21} />
          </span>
          <div>
            <p className="text-[12px] font-bold text-slate-800">Auto-fill profile from your resume</p>
            <p className="mt-1 text-[10px] leading-5 text-slate-500">
              Drop a DOCX, PDF, or TXT resume here to automatically extract name, contact, summary, experience, education, skills, projects, and certifications into this form.
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={UploadCloud}
          disabled={uploadLoading}
          onClick={() => uploadInputRef.current?.click()}
        >
          {uploadLoading ? 'Extracting details…' : 'Upload & Auto-fill'}
        </Button>
      </div>

      {profileIsDemo && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-violet-100 bg-violet-50/70 px-4 py-3.5">
          <span className="mt-0.5 text-violet-600">
            <Lightbulb size={16} />
          </span>
          <p className="text-[10px] leading-5 text-violet-800">
            <strong>Sample profile:</strong> these details are fictional demo content. Replace them with your own before using an export.
          </p>
        </div>
      )}

      {backendStatus === 'connected' && (
        <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold text-slate-800">Professional Profiles ({multiProfiles.length})</p>
              <p className="text-[10px] text-slate-500">
                Maintain separate profiles (e.g. MERN Stack Developer, Backend Developer, Software Engineer) and switch the active profile for AI Job Discovery.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="New profile (e.g. MERN Stack Developer)"
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] outline-none focus:border-violet-400"
              />
              <Button
                size="sm"
                variant="secondary"
                icon={Plus}
                disabled={creatingProfile || !newProfileName.trim()}
                onClick={async () => {
                  setCreatingProfile(true);
                  try {
                    const cloned = JSON.parse(JSON.stringify(profile || {}));
                    cloned.personal = { ...(cloned.personal || {}), role: newProfileName.trim() };
                    const res = await api.createProfile({
                      profileName: newProfileName.trim(),
                      preferredCountry: cloned?.personal?.country || '',
                      profile: cloned,
                      isActive: true,
                    });
                    setMultiProfiles(res?.profiles || []);
                    setNewProfileName('');
                    if (res?.profileItem?.profile) onProfileSwitched?.(res.profileItem.profile);
                  } finally {
                    setCreatingProfile(false);
                  }
                }}
              >
                Create Profile
              </Button>
            </div>
          </div>
          {multiProfiles.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {multiProfiles.map((mp) => (
                <div
                  key={mp.id}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-semibold ${
                    mp.isActive
                      ? 'border-violet-300 bg-violet-50 text-violet-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={async () => {
                      if (mp.isActive) return;
                      const res = await api.activateProfile(mp.id);
                      setMultiProfiles(res?.profiles || []);
                      if (res?.profileItem?.profile) onProfileSwitched?.(res.profileItem.profile);
                    }}
                  >
                    {mp.profileName} {mp.isActive ? '• Active' : ''}
                  </button>
                  {multiProfiles.length > 1 && (
                    <button
                      type="button"
                      title="Delete profile"
                      onClick={async () => {
                        const res = await api.deleteProfileItem(mp.id);
                        setMultiProfiles(res?.profiles || []);
                        const nextAct = (res?.profiles || []).find((x) => x.isActive) || res?.profiles?.[0];
                        if (nextAct?.profile) onProfileSwitched?.(nextAct.profile);
                      }}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[205px_minmax(0,1fr)]">
        <nav className="soft-card sticky top-[84px] hidden p-2 lg:block" aria-label="Profile sections">
          <p className="px-3 pb-2 pt-3 text-[9px] font-bold uppercase tracking-[.13em] text-slate-400">Sections</p>
          {[
            ['personal', UserRound, 'Personal & preferences'],
            ['summary', FileText, 'Summary'],
            ['experience', BriefcaseBusiness, 'Experience'],
            ['education', GraduationCap, 'Education'],
            ['skills', ListChecks, 'Skills'],
            ['projects', FileCheck2, 'Projects & more'],
            ['security', LockKeyhole, 'Account & security'],
          ].map(([id, Icon, label]) => (
            <button
              key={id}
              onClick={() => scrollTo(id)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[10px] font-semibold transition ${
                selected === id ? 'bg-violet-50 text-violet-700' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
          <div className="mx-3 my-3 border-t border-slate-100" />
          <p className="px-3 pb-2 text-[9px] leading-4 text-slate-400">Changes are saved automatically in this workspace.</p>
        </nav>

        <div className="space-y-4">
          <section id="profile-personal" className="soft-card scroll-mt-24 p-5 sm:p-6">
            <SectionHeading icon={UserRound} eyebrow="Basics & Preferences" title="Personal details" description="How employers can identify, contact, and match you." />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" value={profile.personal?.name} onChange={(e) => updateProfile('personal.name', e.target.value)} placeholder="e.g. Riya Sharma" />
              <Field label="Professional title" value={profile.personal?.role} onChange={(e) => updateProfile('personal.role', e.target.value)} placeholder="e.g. Product Designer" />
              <Field label="Email" type="email" icon={Mail} value={profile.personal?.email} onChange={(e) => updateProfile('personal.email', e.target.value)} placeholder="you@example.com" />
              <Field label="Phone" type="tel" icon={Phone} value={profile.personal?.phone} onChange={(e) => updateProfile('personal.phone', e.target.value)} placeholder="+91 90000 00000" />
              <Field label="Location" icon={MapPin} value={profile.personal?.location} onChange={(e) => updateProfile('personal.location', e.target.value)} placeholder="City, Country" />
              <Field label="LinkedIn" icon={Link2} value={profile.personal?.linkedin} onChange={(e) => updateProfile('personal.linkedin', e.target.value)} placeholder="linkedin.com/in/you" />
              <Field label="GitHub URL" icon={Link2} value={profile.personal?.github || ''} onChange={(e) => updateProfile('personal.github', e.target.value)} placeholder="github.com/you" />
              <Field label="Portfolio URL" icon={Link2} value={profile.personal?.portfolio || ''} onChange={(e) => updateProfile('personal.portfolio', e.target.value)} placeholder="https://yourportfolio.dev" />
              <Field label="Total experience" value={profile.personal?.totalExperience || ''} onChange={(e) => updateProfile('personal.totalExperience', e.target.value)} placeholder="e.g. 2.5 years" />
              <Field label="Relevant experience" value={profile.personal?.relevantExperience || ''} onChange={(e) => updateProfile('personal.relevantExperience', e.target.value)} placeholder="e.g. 2 years Full Stack" />
              <Field label="Current company" value={profile.personal?.currentCompany || ''} onChange={(e) => updateProfile('personal.currentCompany', e.target.value)} placeholder="e.g. Mayank Digital" />
              <Field label="Notice period" value={profile.personal?.noticePeriod || ''} onChange={(e) => updateProfile('personal.noticePeriod', e.target.value)} placeholder="e.g. Immediate / 30 days" />
              <Field label="Current salary / CTC" value={profile.personal?.currentSalary || ''} onChange={(e) => updateProfile('personal.currentSalary', e.target.value)} placeholder="e.g. 8 LPA" />
              <Field label="Expected salary / CTC" value={profile.personal?.expectedSalary || ''} onChange={(e) => updateProfile('personal.expectedSalary', e.target.value)} placeholder="e.g. 12 LPA" />
              <Field label="Preferred locations" value={profile.personal?.preferredLocations || ''} onChange={(e) => updateProfile('personal.preferredLocations', e.target.value)} placeholder="Bengaluru, Remote, Pune" />
              <Field label="Preferred country" value={profile.personal?.country || ''} onChange={(e) => updateProfile('personal.country', e.target.value)} placeholder="e.g. India, Remote Worldwide" />
              <Field label="Preferred job roles" value={profile.personal?.preferredRoles || ''} onChange={(e) => updateProfile('personal.preferredRoles', e.target.value)} placeholder="Full Stack Developer, React Developer" />
              <label className="block sm:col-span-2">
                <span className="field-label">Work mode preference</span>
                <select
                  className="field-control"
                  value={profile.personal?.workMode || 'Remote'}
                  onChange={(e) => updateProfile('personal.workMode', e.target.value)}
                >
                  <option value="Remote">Remote</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="On-site">On-site</option>
                  <option value="Any">Flexible (Remote / Hybrid / On-site)</option>
                </select>
              </label>
            </div>
          </section>

          <section id="profile-summary" className="soft-card scroll-mt-24 p-5 sm:p-6">
            <SectionHeading
              icon={FileText}
              eyebrow="Your introduction"
              title="Professional summary"
              description="Keep this grounded in your actual experience. The tailoring step will create a role-focused draft for you to review."
            />
            <TextareaField value={profile.summary} onChange={(e) => updateProfile('summary', e.target.value)} rows={5} placeholder="Summarize your expertise, domain, and strengths..." />
            <p className="mt-2 text-[10px] text-slate-400">{(profile.summary || '').length} characters</p>
          </section>

          <section id="profile-experience" className="soft-card scroll-mt-24 p-5 sm:p-6">
            <SectionHeading
              icon={BriefcaseBusiness}
              eyebrow="Career history"
              title="Experience"
              description="List roles and achievements you can support with examples. Use a new line for each bullet."
            />
            <div className="space-y-4">
              {(profile.experience || []).map((item, index) => (
                <div key={`exp-${index}`} className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-[11px] font-bold text-slate-700">Role {index + 1}</p>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] text-slate-400">Experience</span>
                      {(profile.experience || []).length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove role ${index + 1}`}
                          title="Remove role"
                          onClick={() =>
                            updateProfile(
                              'experience',
                              (profile.experience || []).filter((_, i) => i !== index),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[9px] font-semibold text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={12} /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Job title" value={item.role} onChange={(e) => updateProfile(`experience.${index}.role`, e.target.value)} placeholder="Job title" />
                    <Field label="Company" value={item.company} onChange={(e) => updateProfile(`experience.${index}.company`, e.target.value)} placeholder="Company" />
                    <Field label="Dates" value={item.dates} onChange={(e) => updateProfile(`experience.${index}.dates`, e.target.value)} placeholder="2022 — Present" />
                    <Field label="Location" value={item.location} onChange={(e) => updateProfile(`experience.${index}.location`, e.target.value)} placeholder="City, Country" />
                    <div className="sm:col-span-2">
                      <TextareaField
                        label="Achievements and responsibilities"
                        value={(item.bullets || []).join('\n')}
                        onChange={(e) => updateProfile(`experience.${index}.bullets`, e.target.value.split('\n').filter((line) => line.trim()))}
                        rows={4}
                        placeholder={'Led a project that...\nImproved a process by...'}
                        hint="One achievement per line. Keep any metrics exactly as you can verify them."
                      />
                    </div>
                  </div>
                </div>
              ))}
              <button
                onClick={() => updateProfile('experience', [...(profile.experience || []), { role: '', company: '', dates: '', location: '', bullets: [] }])}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2.5 text-[10px] font-semibold text-slate-500 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
              >
                <Plus size={14} /> Add another role
              </button>
            </div>
          </section>

          <section id="profile-education" className="soft-card scroll-mt-24 p-5 sm:p-6">
            <SectionHeading icon={GraduationCap} eyebrow="Education" title="Education" description="Include degrees, institutions, and dates that are relevant to your applications." />
            <div className="space-y-3">
              {(profile.education || []).map((item, index) => (
                <div key={`edu-${index}`} className="relative grid gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:grid-cols-3">
                  <Field label="Degree" value={item.degree} onChange={(e) => updateProfile(`education.${index}.degree`, e.target.value)} placeholder="Degree or qualification" />
                  <Field label="School" value={item.school} onChange={(e) => updateProfile(`education.${index}.school`, e.target.value)} placeholder="Institution" />
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <Field label="Dates" value={item.dates} onChange={(e) => updateProfile(`education.${index}.dates`, e.target.value)} placeholder="2018 — 2022" />
                    </div>
                    {(profile.education || []).length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove education ${index + 1}`}
                        title="Remove education"
                        onClick={() =>
                          updateProfile(
                            'education',
                            (profile.education || []).filter((_, i) => i !== index),
                          )
                        }
                        className="mb-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button
                onClick={() => updateProfile('education', [...(profile.education || []), { degree: '', school: '', dates: '' }])}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2.5 text-[10px] font-semibold text-slate-500 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
              >
                <Plus size={14} /> Add education
              </button>
            </div>
          </section>

          <section id="profile-skills" className="soft-card scroll-mt-24 p-5 sm:p-6">
            <SectionHeading icon={ListChecks} eyebrow="Capabilities" title="Skills" description="Add only skills you genuinely have. These will be checked against each job description." />
            <TextareaField
              value={(profile.skills || []).join(', ')}
              onChange={(e) => updateProfile('skills', e.target.value.split(/,|\n/).map((item) => item.trim()).filter(Boolean))}
              rows={3}
              placeholder="React, SQL, stakeholder management..."
              hint="Separate skills with commas or new lines."
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {(profile.skills || []).map((skill) => (
                <span key={skill} className="rounded-full border border-violet-100 bg-violet-50 px-2.5 py-1 text-[9px] font-medium text-violet-700">
                  {skill}
                </span>
              ))}
            </div>
          </section>

          <section id="profile-projects" className="soft-card scroll-mt-24 p-5 sm:p-6">
            <SectionHeading icon={FileCheck2} eyebrow="Additional proof points" title="Projects & certifications" description="Add selected projects or certifications you want available for tailored versions." />
            <div className="space-y-3">
              {(profile.projects || []).map((item, index) => (
                <div key={`project-${index}`} className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-600">Project {index + 1}</span>
                    {(profile.projects || []).length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove project ${index + 1}`}
                        title="Remove project"
                        onClick={() =>
                          updateProfile(
                            'projects',
                            (profile.projects || []).filter((_, i) => i !== index),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[9px] font-semibold text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-1">
                      <Field label="Project name" value={item.name} onChange={(e) => updateProfile(`projects.${index}.name`, e.target.value)} placeholder="Project name" />
                    </div>
                    <div className="sm:col-span-2">
                      <TextareaField label="What you did" value={item.description} onChange={(e) => updateProfile(`projects.${index}.description`, e.target.value)} rows={2} placeholder="Outcome, tools, or contribution" />
                    </div>
                  </div>
                </div>
              ))}
              <button
                onClick={() => updateProfile('projects', [...(profile.projects || []), { name: '', description: '' }])}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2.5 text-[10px] font-semibold text-slate-500 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
              >
                <Plus size={14} /> Add project
              </button>
              <TextareaField
                label="Certifications"
                value={(profile.certifications || []).join('\n')}
                onChange={(e) => updateProfile('certifications', e.target.value.split('\n').map((item) => item.trim()).filter(Boolean))}
                rows={3}
                placeholder="One certification per line"
              />
            </div>
          </section>

          <section id="profile-security" className="soft-card scroll-mt-24 p-5 sm:p-6">
            <SectionHeading
              icon={LockKeyhole}
              eyebrow="Security & Lifecycle"
              title="Account, sessions & deletion"
              description="Manage email verification, active browser sessions, or permanently delete your account."
            />
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold text-slate-800">
                      Email Verification:{' '}
                      <span className={currentUser?.emailVerified ? 'text-emerald-700' : 'text-amber-700'}>
                        {currentUser?.emailVerified ? 'Verified ✓' : 'Pending verification'}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">{currentUser?.email}</p>
                  </div>
                  {!currentUser?.emailVerified && backendStatus === 'connected' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={KeyRound}
                        onClick={async () => {
                          try {
                            const r = await api.resendVerification();
                            setAccountMsg(r.detail || 'Verification email sent.');
                          } catch (e) {
                            setAccountMsg(e.message);
                          }
                        }}
                      >
                        Send Code
                      </Button>
                      <input
                        className="field-control w-40 text-[11px]"
                        value={verifyToken}
                        onChange={(e) => setVerifyToken(e.target.value)}
                        placeholder="Paste code"
                      />
                      <Button
                        size="sm"
                        onClick={async () => {
                          try {
                            const r = await api.verifyEmail(verifyToken);
                            onUserUpdated?.(r.user);
                            setVerifyToken('');
                            setAccountMsg('Email verified!');
                          } catch (e) {
                            setAccountMsg(e.message);
                          }
                        }}
                      >
                        Verify
                      </Button>
                    </div>
                  )}
                </div>
                {accountMsg && <p className="rounded-lg bg-violet-50 px-3 py-2 text-[10px] font-medium text-violet-800">{accountMsg}</p>}
                {!currentUser?.emailVerified && (
                  <p className="text-[10px] leading-4 text-slate-500">
                    Verification &amp; per-user outreach use <strong>Nodemailer</strong> (built in) or Gmail OAuth. Save your personal Gmail + 16-char App Password under <strong>AI Agent → Auto-Pilot SMTP</strong> (or set <code>ALIGNCV_SMTP_USER</code> &amp; <code>ALIGNCV_SMTP_PASS</code> in <code>backend/.env</code> for all users).
                  </p>
                )}
              </div>

              {sessions.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <p className="text-[11px] font-bold text-slate-700">Active Sessions ({sessions.length})</p>
                  <div className="mt-2 space-y-1.5">
                    {sessions.map((s) => (
                      <div key={s.idPrefix} className="flex items-center justify-between text-[10px] text-slate-600">
                        <span>
                          Token <code>{s.idPrefix}…</code> {s.current ? '· Current session' : ''}
                        </span>
                        {!s.current && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.revokeSession(s.idPrefix);
                              setSessions((cur) => cur.filter((x) => x.idPrefix !== s.idPrefix));
                            }}
                            className="font-semibold text-rose-600 hover:underline"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {accountMsg && <p className="rounded-lg bg-violet-50 px-3 py-2 text-[10px] font-medium text-violet-800">{accountMsg}</p>}

              <div className="rounded-xl border border-rose-200/70 bg-rose-50/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-rose-800">Delete Account &amp; Data</p>
                    <p className="text-[10px] text-rose-700/80">Permanently removes your profile, resumes, jobs, outreach drafts, and audit logs.</p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setConfirmDeleteOpen((v) => !v)}>
                    {confirmDeleteOpen ? 'Cancel' : 'Delete Account'}
                  </Button>
                </div>
                {confirmDeleteOpen && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      className="field-control w-56 bg-white text-[11px]"
                      value={deletePass}
                      onChange={(e) => setDeletePass(e.target.value)}
                      placeholder="Confirm your password"
                    />
                    <Button
                      size="sm"
                      onClick={async () => {
                        try {
                          await api.deleteAccount(deletePass);
                          onAccountDeleted?.();
                        } catch (e) {
                          setAccountMsg(e.message);
                        }
                      }}
                    >
                      Permanently Delete
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-[10px] text-emerald-800">
            <span className="flex items-center gap-2">
              <ShieldCheck size={15} />
              <span>
                <strong>Your profile is saved {backendStatus === 'connected' ? 'to your account in the local database' : 'in this browser'}.</strong> Ready to match a job description?
              </span>
            </span>
            <Button size="sm" icon={ArrowRight} onClick={onSaveAndCreateResume}>
              Save & Create Resume from JD
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
