import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Radar,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { Field, TextareaField } from '../components/common/Field.jsx';
import StatCard from '../components/common/StatCard.jsx';
import { api } from '../services/api.js';
import { formatDate, initials } from '../utils/helpers.js';
import { normalizePhoneDigits } from '../utils/resumeTailor.js';

const STATUS_META = {
  pending_review: { label: 'Ready to Review', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: 'Approved for Batch', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  sent: { label: 'Sent / Applied', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  followed_up: { label: 'Followed Up', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  responded: { label: 'Responded', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  interview_scheduled: { label: 'Interview Scheduled', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  offer_received: { label: 'Offer Received', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  rejected: { label: 'Rejected', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  uncertain: { label: 'Uncertain Delivery', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  failed: { label: 'Send Failed', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const CONTACT_META = {
  job_specific_recruiter: { label: 'Job-Specific Recruiter', cls: 'bg-emerald-50 text-emerald-700' },
  job_specific: { label: 'Job-Specific Recruiter', cls: 'bg-emerald-50 text-emerald-700' },
  recruitment_team: { label: 'Recruitment Team', cls: 'bg-teal-50 text-teal-700' },
  hr_department: { label: 'HR Department', cls: 'bg-sky-50 text-sky-700' },
  careers_department: { label: 'Careers Department', cls: 'bg-indigo-50 text-indigo-700' },
  general_company_contact: { label: 'General Company Contact', cls: 'bg-slate-100 text-slate-700' },
  general_company: { label: 'General Company Contact', cls: 'bg-slate-100 text-slate-700' },
  manual: { label: 'Manual Entry', cls: 'bg-slate-100 text-slate-600' },
  none: { label: 'No Direct Contact', cls: 'bg-amber-50 text-amber-700' },
  not_found: { label: 'No Direct Contact', cls: 'bg-amber-50 text-amber-700' },
};

const DISCOVERY_STATUS_META = {
  job_specific_contact_found: { label: 'Job-specific contact found', cls: 'bg-emerald-50 text-emerald-700' },
  recruitment_email_found: { label: 'Recruitment email found', cls: 'bg-sky-50 text-sky-700' },
  general_company_email_found: { label: 'General company email found', cls: 'bg-slate-100 text-slate-700' },
  contact_form_available: { label: 'Contact form available', cls: 'bg-violet-50 text-violet-700' },
  application_link_only: { label: 'Application link only', cls: 'bg-amber-50 text-amber-700' },
  no_public_contact_found: { label: 'No public contact found', cls: 'bg-rose-50 text-rose-700' },
};

function buildWhatsappUrl(phone, text) {
  const digits = normalizePhoneDigits(phone);
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text || '')}`
    : `https://wa.me/?text=${encodeURIComponent(text || '')}`;
}

function buildSmsUrl(phone, text) {
  const digits = normalizePhoneDigits(phone);
  return digits
    ? `sms:${digits}?body=${encodeURIComponent(text || '')}`
    : `sms:?body=${encodeURIComponent(text || '')}`;
}

function OutreachItemCard({
  item,
  customResumes = [],
  selected,
  onToggleSelect,
  busyId,
  onSave,
  onSend,
  onFollowUp,
  onDelete,
  onMarkStatus,
  onOpenResume,
  onFindContact,
  onRefreshContact,
  onRegenerateEmail,
}) {
  const [expanded, setExpanded] = useState(item.status === 'pending_review' || item.status === 'approved' || item.status === 'failed' || item.status === 'uncertain');
  const [tab, setTab] = useState('email');
  const [copiedKey, setCopiedKey] = useState('');
  const [form, setForm] = useState({
    recruiterName: item.recruiterName || '',
    recipientEmail: item.recipientEmail || '',
    recipientPhone: item.recipientPhone || '',
    emailSubject: item.emailSubject || '',
    emailBody: item.emailBody || '',
    whatsappMessage: item.whatsappMessage || '',
    smsMessage: item.smsMessage || '',
    followUpSubject: item.followUpSubject || '',
    followUpBody: item.followUpBody || '',
    attachmentFormat: item.attachmentFormat || 'docx',
    customResumeId: item.customResumeId || '',
    whatsappConsent: Boolean(item.whatsappConsent),
    interviewAt: item.interviewAt || '',
    interviewNotes: item.interviewNotes || '',
    replySnippet: item.replySnippet || '',
  });

  useEffect(() => {
    setForm({
      recruiterName: item.recruiterName || '',
      recipientEmail: item.recipientEmail || '',
      recipientPhone: item.recipientPhone || '',
      emailSubject: item.emailSubject || '',
      emailBody: item.emailBody || '',
      whatsappMessage: item.whatsappMessage || '',
      smsMessage: item.smsMessage || '',
      followUpSubject: item.followUpSubject || '',
      followUpBody: item.followUpBody || '',
      attachmentFormat: item.attachmentFormat || 'docx',
      customResumeId: item.customResumeId || '',
      whatsappConsent: Boolean(item.whatsappConsent),
      interviewAt: item.interviewAt || '',
      interviewNotes: item.interviewNotes || '',
      replySnippet: item.replySnippet || '',
    });
  }, [item]);

  const badge = STATUS_META[item.status] || STATUS_META.pending_review;
  const contactBadge = CONTACT_META[item.contactType] || CONTACT_META.manual;
  const discoveryBadge = DISCOVERY_STATUS_META[item.discoveryStatus] || DISCOVERY_STATUS_META.no_public_contact_found;
  const applyTargetUrl = item.contactFormUrl || item.careersUrl || item.companyWebsite || item.jobUrl;
  const isBusy = busyId === item.id;

  const copyText = async (key, value) => {
    await navigator.clipboard.writeText(value || '');
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const dirty =
    form.recruiterName !== (item.recruiterName || '') ||
    form.recipientEmail !== (item.recipientEmail || '') ||
    form.recipientPhone !== (item.recipientPhone || '') ||
    form.emailSubject !== (item.emailSubject || '') ||
    form.emailBody !== (item.emailBody || '') ||
    form.whatsappMessage !== (item.whatsappMessage || '') ||
    form.smsMessage !== (item.smsMessage || '') ||
    form.followUpSubject !== (item.followUpSubject || '') ||
    form.followUpBody !== (item.followUpBody || '') ||
    form.attachmentFormat !== (item.attachmentFormat || 'docx') ||
    form.customResumeId !== (item.customResumeId || '') ||
    form.whatsappConsent !== Boolean(item.whatsappConsent) ||
    form.interviewAt !== (item.interviewAt || '') ||
    form.interviewNotes !== (item.interviewNotes || '') ||
    form.replySnippet !== (item.replySnippet || '');

  const openGmail = () => {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(form.recipientEmail.trim())}&su=${encodeURIComponent(form.emailSubject)}&body=${encodeURIComponent(form.emailBody)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <article className="soft-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <input
            type="checkbox"
            className="mt-1.5 h-4 w-4 accent-violet-600"
            checked={selected}
            onChange={onToggleSelect}
            aria-label={`Select ${item.title}`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#e8eee8] text-[10px] font-bold text-[#304a39]">
                {initials(item.company || item.title)}
              </span>
              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                {badge.label}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-[9px] font-semibold ${contactBadge.cls}`}>
                {contactBadge.label}{item.relevanceScore ? ` · ${item.relevanceScore}%` : ''}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-[9px] font-semibold ${discoveryBadge.cls}`}>
                {discoveryBadge.label}
              </span>
              {item.isFollowUpDue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  <Clock size={11} /> Follow-up Due
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
                {item.platform || 'Web'}
              </span>
              {typeof item.matchScore === 'number' && item.matchScore > 0 && (
                <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[10px] font-semibold text-violet-700">
                  {item.matchScore}% Match
                </span>
              )}
              {typeof item.atsScore === 'number' && item.atsScore > 0 && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Est. ATS {item.atsScore}/100
                </span>
              )}
            </div>

            <h3 className="mt-2 truncate text-[15px] font-bold tracking-[-.02em] text-slate-900">
              {item.title || 'Target Role'}{' '}
              <span className="font-medium text-slate-500">{item.company ? `— ${item.company}` : ''}</span>
            </h3>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 text-slate-600">
                <MapPin size={12} className="text-slate-400" /> Location: {item.location || 'Not Found'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Mail size={12} className="text-slate-400" />
                {form.recipientEmail ? (
                  <>
                    <strong className="font-semibold text-slate-700">{form.recipientEmail}</strong>
                    <button
                      type="button"
                      onClick={() => copyText('top-email', form.recipientEmail)}
                      className="ml-1 text-[10px] font-semibold text-violet-600 hover:underline"
                    >
                      {copiedKey === 'top-email' ? 'Copied' : 'Copy Email'}
                    </button>
                  </>
                ) : (
                  <span className="italic text-amber-700">Email: Not Found — use official website or application link</span>
                )}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone size={12} className="text-slate-400" />
                {form.recipientPhone ? (
                  <strong className="font-semibold text-slate-700">{form.recipientPhone}</strong>
                ) : (
                  <span className="text-slate-400">No phone</span>
                )}
              </span>
              {form.recruiterName && (
                <span>
                  Recruiter: {form.recruiterName}
                  {item.recruiterDesignation ? ` (${item.recruiterDesignation})` : ''}
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px]">
              {item.jobUrl ? (
                <a href={item.jobUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-violet-600 hover:underline">
                  Job Posting <ExternalLink size={11} />
                </a>
              ) : (
                <span className="text-slate-400">Job Posting: Not Found</span>
              )}
              {item.companyWebsite ? (
                <a href={item.companyWebsite} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline">
                  <Globe size={11} /> Official Website ({item.companyWebsite.replace(/^https?:\/\//i, '')}) <ExternalLink size={10} />
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Globe size={11} /> Official Website: Not Found
                </span>
              )}
              {item.contactFormUrl && (
                <a href={item.contactFormUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline">
                  Contact Form <ExternalLink size={10} />
                </a>
              )}
              {item.contactSourceUrl ? (
                <a href={item.contactSourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-500 hover:underline">
                  Email / Contact Source <ExternalLink size={10} />
                </a>
              ) : (
                <span className="text-slate-400">Source: Not Found</span>
              )}
              {applyTargetUrl && (
                <a href={applyTargetUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline">
                  Apply on Company Website <ExternalLink size={10} />
                </a>
              )}
              <span className="text-slate-400">
                Verification: {item.verificationStatus || 'not_found'} (format checked; delivery depends on MX)
              </span>
            </div>

            {item.jdText && (
              <details className="mt-1.5 text-[10px] text-slate-500">
                <summary className="cursor-pointer font-semibold text-slate-600 hover:text-slate-800">View Extracted Job Description</summary>
                <p className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-[10px] leading-5 text-slate-600">
                  {item.jdText.slice(0, 1200)}{item.jdText.length > 1200 ? '…' : ''}
                </p>
              </details>
            )}

            {(item.sentAt || item.contactDiscoveredAt || item.respondedAt) && (
              <p className="mt-1 text-[10px] text-slate-400">
                {item.contactDiscoveredAt ? `Contact checked ${formatDate(item.contactDiscoveredAt)}` : ''}
                {item.sentAt ? ` · Sent ${formatDate(item.sentAt)} (SMTP accepted; inbox delivery depends on recipient server)` : ''}
                {item.followUpAt && item.status === 'sent' ? ` · Follow-up reminder ${formatDate(item.followUpAt)}` : ''}
                {item.respondedAt ? ` · Outcome ${formatDate(item.respondedAt)}` : ''}
              </p>
            )}
            {item.lastError && (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[10px] font-medium text-rose-700">
                <AlertCircle size={12} /> {item.lastError}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={Radar}
            onClick={() => (form.recipientEmail ? onRefreshContact(item.id) : onFindContact(item.id))}
            disabled={isBusy}
          >
            {form.recipientEmail ? 'Refresh Contact' : 'Find Contact'}
          </Button>
          <Button variant="secondary" size="sm" icon={Sparkles} onClick={() => onRegenerateEmail(item.id)} disabled={isBusy}>
            Generate Email
          </Button>
          {item.resumeId && (
            <Button variant="secondary" size="sm" icon={FileText} onClick={() => onOpenResume(item.resumeId)}>
              Resume
            </Button>
          )}
          {item.status !== 'sent' && (
            <Button variant="secondary" size="sm" icon={Check} onClick={() => onMarkStatus(item.id, 'sent')} disabled={isBusy}>
              Mark Applied
            </Button>
          )}
          <select
            className="field-control w-36 py-1 text-[10px]"
            value={item.status}
            onChange={(e) => onMarkStatus(item.id, e.target.value)}
            aria-label="Update application status"
          >
            <option value="pending_review">Ready to Review</option>
            <option value="approved">Approved</option>
            <option value="sent">Sent</option>
            <option value="followed_up">Followed Up</option>
            <option value="responded">Responded</option>
            <option value="interview_scheduled">Interview Scheduled</option>
            <option value="offer_received">Offer Received</option>
            <option value="rejected">Rejected</option>
            <option value="uncertain">Uncertain Delivery</option>
            <option value="failed">Failed</option>
          </select>
          <Button
            size="sm"
            icon={Send}
            onClick={() => onSend(item.id, form)}
            disabled={isBusy || !form.recipientEmail.trim()}
            title={!form.recipientEmail.trim() ? 'Add recruiter email first' : `Send interview request email with ${form.attachmentFormat.toUpperCase()} attached`}
          >
            {isBusy ? 'Sending…' : item.status === 'sent' ? 'Resend' : 'Send Email'}
          </Button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
          >
            {expanded ? 'Hide editor' : 'Preview & Edit'}
          </button>
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            disabled={isBusy}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            title="Remove from queue"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-4 bg-slate-50/40 p-5">
          <div className="grid gap-3 sm:grid-cols-4">
            <Field
              label="Recruiter / HR Name"
              value={form.recruiterName}
              onChange={(e) => setForm((f) => ({ ...f, recruiterName: e.target.value }))}
              placeholder="Hiring Team if unknown"
            />
            <Field
              label="Recruiter Email"
              type="email"
              value={form.recipientEmail}
              onChange={(e) => setForm((f) => ({ ...f, recipientEmail: e.target.value }))}
              placeholder="hr@company.com"
            />
            <Field
              label="Recruiter Phone / WhatsApp"
              value={form.recipientPhone}
              onChange={(e) => setForm((f) => ({ ...f, recipientPhone: e.target.value }))}
              placeholder="+91 98765 43210"
            />
            <div className="space-y-2">
              <label className="block">
                <span className="field-label">Resume Attachment</span>
                <select
                  className="field-control"
                  value={form.attachmentFormat}
                  onChange={(e) => setForm((f) => ({ ...f, attachmentFormat: e.target.value }))}
                >
                  <option value="docx">AI Tailored (.docx)</option>
                  <option value="pdf">AI Tailored (.pdf)</option>
                  <option value="custom">My Uploaded Resume</option>
                </select>
              </label>
              {form.attachmentFormat === 'custom' && customResumes.length > 0 && (
                <select
                  className="field-control py-1.5 text-[11px]"
                  value={form.customResumeId}
                  onChange={(e) => setForm((f) => ({ ...f, customResumeId: e.target.value }))}
                >
                  <option value="">Default uploaded resume</option>
                  {customResumes.map((cr) => (
                    <option key={cr.id} value={cr.id}>
                      {cr.label} ({cr.format.toUpperCase()})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'email', label: `Interview Email (.${form.attachmentFormat})`, icon: Mail },
                { id: 'whatsapp', label: 'WhatsApp & SMS', icon: MessageSquare },
                { id: 'followup', label: 'Follow-up & Outcome', icon: Clock },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                      active ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon size={13} />
                    {t.label}
                  </button>
                );
              })}
            </div>
            {dirty && (
              <Button size="sm" variant="secondary" icon={Save} onClick={() => onSave(item.id, form)} disabled={isBusy}>
                Save Edits
              </Button>
            )}
          </div>

          {tab === 'email' && (
            <div className="space-y-3">
              <Field
                label="Email Subject"
                value={form.emailSubject}
                onChange={(e) => setForm((f) => ({ ...f, emailSubject: e.target.value }))}
              />
              <TextareaField
                label="Personalized Interview Request Body"
                value={form.emailBody}
                onChange={(e) => setForm((f) => ({ ...f, emailBody: e.target.value }))}
                rows={7}
              />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon={Send} onClick={() => onSend(item.id, form)} disabled={isBusy || !form.recipientEmail.trim()}>
                  {isBusy ? 'Sending…' : `Send w/ .${form.attachmentFormat} Resume`}
                </Button>
                <Button variant="secondary" size="sm" icon={ExternalLink} onClick={openGmail}>
                  Open in Gmail
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={copiedKey === 'email' ? Check : Copy}
                  onClick={() => copyText('email', `Subject: ${form.emailSubject}\n\n${form.emailBody}`)}
                >
                  {copiedKey === 'email' ? 'Copied' : 'Copy Email'}
                </Button>
              </div>
            </div>
          )}

          {tab === 'whatsapp' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2.5 rounded-xl border border-emerald-200/70 bg-white p-4">
                <TextareaField
                  label="WhatsApp Message Preview"
                  value={form.whatsappMessage}
                  onChange={(e) => setForm((f) => ({ ...f, whatsappMessage: e.target.value }))}
                  rows={5}
                />
                <label className="flex items-center gap-2 text-[10px] text-slate-600">
                  <input
                    type="checkbox"
                    className="accent-violet-600"
                    checked={form.whatsappConsent}
                    onChange={(e) => setForm((f) => ({ ...f, whatsappConsent: e.target.checked }))}
                  />
                  I confirm this public business number is appropriate to message
                </label>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={buildWhatsappUrl(form.recipientPhone, form.whatsappMessage)}
                    target="_blank"
                    rel="noreferrer"
                    className="primary-button min-h-8 px-3 text-[11px]"
                  >
                    <MessageSquare size={14} /> Open WhatsApp Chat
                  </a>
                  <Button variant="secondary" size="sm" icon={copiedKey === 'wa' ? Check : Copy} onClick={() => copyText('wa', form.whatsappMessage)}>
                    {copiedKey === 'wa' ? 'Copied' : 'Copy WhatsApp'}
                  </Button>
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <TextareaField
                  label="SMS Message Preview (Short)"
                  value={form.smsMessage}
                  onChange={(e) => setForm((f) => ({ ...f, smsMessage: e.target.value }))}
                  rows={5}
                />
                <div className="flex flex-wrap gap-2">
                  <a href={buildSmsUrl(form.recipientPhone, form.smsMessage)} className="secondary-button min-h-8 px-3 text-[11px]">
                    <Smartphone size={14} /> Open SMS App
                  </a>
                  <Button variant="secondary" size="sm" icon={copiedKey === 'sms' ? Check : Copy} onClick={() => copyText('sms', form.smsMessage)}>
                    {copiedKey === 'sms' ? 'Copied' : 'Copy SMS'}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {tab === 'followup' && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Interview Date / Time (if scheduled)"
                  type="datetime-local"
                  value={form.interviewAt}
                  onChange={(e) => setForm((f) => ({ ...f, interviewAt: e.target.value }))}
                />
                <Field
                  label="Reply Snippet / Tracker Note"
                  value={form.replySnippet}
                  onChange={(e) => setForm((f) => ({ ...f, replySnippet: e.target.value }))}
                  placeholder="Summary of recruiter reply..."
                />
              </div>
              <Field
                label="Follow-up Subject"
                value={form.followUpSubject}
                onChange={(e) => setForm((f) => ({ ...f, followUpSubject: e.target.value }))}
              />
              <TextareaField
                label="Follow-up Email Body (requires your manual approval to send)"
                value={form.followUpBody}
                onChange={(e) => setForm((f) => ({ ...f, followUpBody: e.target.value }))}
                rows={5}
              />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon={Send} onClick={() => onFollowUp(item.id, form)} disabled={isBusy || !form.recipientEmail.trim()}>
                  {isBusy ? 'Sending…' : 'Approve & Send Follow-up'}
                </Button>
                <Button variant="secondary" size="sm" icon={Save} onClick={() => onSave(item.id, form)} disabled={isBusy}>
                  Save Tracker Notes
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default function OutreachPage({ backendStatus, onOpenResumeById, onQueueChanged, onNavigateAgent, notify }) {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    pendingReview: 0,
    approved: 0,
    sent: 0,
    pendingResponses: 0,
    followUpDue: 0,
    responded: 0,
    interviewsScheduled: 0,
  });
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [gmailIntegration, setGmailIntegration] = useState({ configuredOnServer: false, connected: false, googleEmail: '' });
  const [customResumes, setCustomResumes] = useState([]);
  const [uploadingCustom, setUploadingCustom] = useState(false);
  const customFileRef = useRef(null);
  const [latestBatch, setLatestBatch] = useState(null);
  const [contactJob, setContactJob] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [sendingAll, setSendingAll] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const [showSmtpForm, setShowSmtpForm] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickForm, setQuickForm] = useState({
    title: '',
    company: '',
    recruiterName: '',
    recipientEmail: '',
    recipientPhone: '',
    jobUrl: '',
    jdText: '',
  });

  const syncStats = (nextItems, nextStats) => {
    setItems(nextItems || []);
    if (nextStats) setStats(nextStats);
    onQueueChanged?.(nextStats?.pendingReview ?? 0);
  };

  const loadOutreach = async () => {
    if (backendStatus !== 'connected') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.listOutreach();
      syncStats(res.items, res.stats);
      setSmtpConfigured(Boolean(res.smtpConfigured));
      if (res.gmailIntegration) setGmailIntegration(res.gmailIntegration);
      if (Array.isArray(res.customResumes)) setCustomResumes(res.customResumes);
      if (res.latestBatch) setLatestBatch(res.latestBatch);
    } catch (error) {
      notify(error.message || 'Could not load outreach queue.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOutreach();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendStatus]);

  const smtpOverride = smtpUser.trim() && smtpPass ? { user: smtpUser.trim(), pass: smtpPass } : undefined;

  const readyToSendItems = useMemo(
    () =>
      items.filter(
        (item) => (item.status === 'pending_review' || item.status === 'approved' || item.status === 'failed') && item.recipientEmail?.trim(),
      ),
    [items],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'pending' && !['pending_review', 'approved', 'failed', 'uncertain'].includes(item.status)) return false;
      if (filter === 'sent' && !['sent', 'followed_up'].includes(item.status)) return false;
      if (filter === 'followup' && !item.isFollowUpDue) return false;
      if (filter === 'responded' && !['responded', 'interview_scheduled', 'offer_received'].includes(item.status)) return false;
      if (!q) return true;
      return [item.title, item.company, item.recruiterName, item.recipientEmail, item.recipientPhone, item.platform]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [items, filter, query]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectReady = () => {
    setSelectedIds(new Set(readyToSendItems.map((i) => i.id)));
  };

  const handleApproveSelected = async () => {
    const targetIds = selectedIds.size ? Array.from(selectedIds) : readyToSendItems.map((i) => i.id);
    if (!targetIds.length) {
      notify('Select at least one item to approve.', 'error');
      return;
    }
    try {
      const res = await api.approveOutreachBatch(targetIds, true);
      syncStats(res.items, res.stats);
      notify(`Approved ${res.updatedCount} outreach drafts for batch dispatch.`);
    } catch (error) {
      notify(error.message || 'Could not approve selection.', 'error');
    }
  };

  const handleSaveItem = async (id, form) => {
    setBusyId(id);
    try {
      await api.updateOutreach(id, form);
      await loadOutreach();
      notify('Outreach draft & tracker notes updated.');
    } catch (error) {
      notify(error.message || 'Could not update outreach draft.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendOne = async (id, form) => {
    setBusyId(id);
    try {
      if (form) await api.updateOutreach(id, form);
      const res = await api.sendOutreach(id, smtpOverride ? { smtp: smtpOverride } : {});
      notify(`Sent to ${res.item?.recipientEmail} with ${res.attachedFilename || 'resume'} attached!`);
      await loadOutreach();
    } catch (error) {
      if (/not configured/i.test(error.message)) setShowSmtpForm(true);
      notify(error.message || 'Could not send email.', 'error');
      await loadOutreach();
    } finally {
      setBusyId(null);
    }
  };

  const handleFollowUp = async (id, form) => {
    setBusyId(id);
    try {
      if (form) await api.updateOutreach(id, form);
      const res = await api.sendOutreachFollowUp(id, { approved: true, ...(smtpOverride ? { smtp: smtpOverride } : {}) });
      notify(`Follow-up email sent to ${res.item?.recipientEmail}!`);
      await loadOutreach();
    } catch (error) {
      if (/not configured/i.test(error.message)) setShowSmtpForm(true);
      notify(error.message || 'Could not send follow-up.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkStatus = async (id, status) => {
    setBusyId(id);
    try {
      await api.updateOutreach(id, { status });
      await loadOutreach();
      notify(`Updated status to "${status.replace(/_/g, ' ')}".`);
    } catch (error) {
      notify(error.message || 'Could not update status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    setBusyId(id);
    try {
      await api.deleteOutreach(id);
      await loadOutreach();
      notify('Removed from outreach queue.');
    } catch (error) {
      notify(error.message || 'Could not delete item.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendAll = async (requireApproved = false) => {
    const idsToSend = selectedIds.size
      ? readyToSendItems.filter((i) => selectedIds.has(i.id)).map((i) => i.id)
      : readyToSendItems.map((i) => i.id);
    if (!idsToSend.length) {
      notify('No pending items have a recruiter email address yet.', 'error');
      return;
    }
    setSendingAll(true);
    try {
      const res = await api.sendAllOutreach({
        ids: idsToSend,
        requireApproved,
        ...(smtpOverride ? { smtp: smtpOverride } : {}),
      });
      syncStats(res.items, res.stats);
      if (res.batch) setLatestBatch(res.batch);
      const summary = [
        `${res.sentCount} sent`,
        res.skippedDuplicates ? `${res.skippedDuplicates} duplicate skipped` : null,
        res.failedCount ? `${res.failedCount} failed` : null,
        res.uncertainCount ? `${res.uncertainCount} uncertain` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      notify(`Batch complete: ${summary}`, res.failedCount && !res.sentCount ? 'error' : 'success');
      if (res.failedCount && res.results?.some((r) => /not configured/i.test(r.error || ''))) {
        setShowSmtpForm(true);
      }
    } catch (error) {
      if (/not configured/i.test(error.message)) setShowSmtpForm(true);
      notify(error.message || 'Batch send failed.', 'error');
    } finally {
      setSendingAll(false);
    }
  };

  const handleCancelBatch = async () => {
    if (!latestBatch?.id) return;
    try {
      await api.cancelOutreachBatch(latestBatch.id);
      notify('Batch cancellation requested.');
      await loadOutreach();
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const handleFindContact = async (id) => {
    setBusyId(id);
    try {
      const res = await api.discoverOutreachContact(id);
      await loadOutreach();
      notify(
        res.item?.recipientEmail
          ? `Found public contact: ${res.item.recipientEmail} (${res.discovery?.discoveryStatus})`
          : `Contact check complete: ${res.discovery?.discoveryStatus || 'no public email'}`,
      );
    } catch (error) {
      notify(error.message || 'Contact discovery failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRefreshContact = async (id) => {
    setBusyId(id);
    try {
      const res = await api.refreshOutreachContact(id);
      await loadOutreach();
      notify(
        res.item?.recipientEmail
          ? `Refreshed contact: ${res.item.recipientEmail} (${res.discovery?.discoveryStatus})`
          : `Refresh complete: ${res.discovery?.discoveryStatus || 'no public email found'}`,
      );
    } catch (error) {
      notify(error.message || 'Contact refresh failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRegenerateEmail = async (id) => {
    setBusyId(id);
    try {
      await api.generateOutreachEmail(id);
      await loadOutreach();
      notify('Regenerated personalized interview email from your Master Profile.');
    } catch (error) {
      notify(error.message || 'Could not regenerate email.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDiscoverContactsBatch = async () => {
    try {
      const targetIds = selectedIds.size ? Array.from(selectedIds) : [];
      const res = await api.startBatchContactDiscovery({ ids: targetIds });
      setContactJob(res.job);
      notify(`Background contact discovery started for ${res.job.total} jobs…`);
      const timer = window.setInterval(async () => {
        try {
          const poll = await api.getContactDiscoveryJob(res.job.id);
          setContactJob(poll.job);
          if (poll.job.status === 'completed') {
            window.clearInterval(timer);
            await loadOutreach();
            notify(`Contact discovery complete: found contacts for ${poll.job.contactsFound}/${poll.job.total} jobs.`);
          }
        } catch {
          window.clearInterval(timer);
        }
      }, 1500);
    } catch (error) {
      notify(error.message || 'Could not start contact discovery.', 'error');
    }
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!quickForm.recipientEmail.trim() && !quickForm.recipientPhone.trim()) {
      notify('Enter at least a recruiter email or phone number.', 'error');
      return;
    }
    try {
      await api.createOutreach(quickForm);
      setQuickForm({ title: '', company: '', recruiterName: '', recipientEmail: '', recipientPhone: '', jobUrl: '', jdText: '' });
      setShowQuickAdd(false);
      await loadOutreach();
      notify('Recruiter added and personalized email/WhatsApp/SMS drafts generated!');
    } catch (error) {
      notify(error.message || 'Could not queue recruiter.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="muted-kicker">Autonomous Recruiter Outreach &amp; Approval</p>
          <h1 className="mt-2 text-[26px] font-bold tracking-[-.04em] text-slate-900">
            Outreach Hub &amp; Batch Approval Sender
          </h1>
          <p className="mt-1 max-w-3xl text-[12px] text-slate-500">
            Inspect contact provenance, review or edit each personalized Email (.docx/.pdf attached), WhatsApp, and SMS draft, approve batches, and track interviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => setShowQuickAdd((s) => !s)}>
            Add Recruiter
          </Button>
          <Button variant="secondary" size="sm" icon={Radar} onClick={handleDiscoverContactsBatch} disabled={loading || contactJob?.status === 'running'}>
            {contactJob?.status === 'running' ? `Scanning (${contactJob.processed}/${contactJob.total})` : 'Find Contacts Batch'}
          </Button>
          <Button variant="secondary" size="sm" onClick={handleSelectReady}>
            Select Ready
          </Button>
          <Button variant="secondary" size="sm" icon={ShieldCheck} onClick={handleApproveSelected}>
            Approve Selected ({selectedIds.size || readyToSendItems.length})
          </Button>
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadOutreach} disabled={loading}>
            Refresh
          </Button>
          {sendingAll && latestBatch?.id && (
            <Button variant="secondary" size="sm" icon={XCircle} onClick={handleCancelBatch}>
              Cancel Batch
            </Button>
          )}
          <Button
            size="lg"
            icon={Send}
            onClick={() => handleSendAll(false)}
            disabled={sendingAll || readyToSendItems.length === 0}
          >
            {sendingAll ? 'Sending Batch…' : `Send All Emails (${selectedIds.size || readyToSendItems.length})`}
          </Button>
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
        <StatCard icon={Sparkles} label="Ready to Review" value={stats.pendingReview} foot="Queued drafts" />
        <StatCard icon={ShieldCheck} label="Approved" value={stats.approved} foot="Ready for batch" />
        <StatCard icon={Send} label="Emails Sent" value={stats.sent} foot="SMTP accepted" tint="mint" />
        <StatCard icon={Clock} label="Pending Replies" value={stats.pendingResponses} foot="Awaiting recruiter" tint="amber" />
        <StatCard icon={AlertCircle} label="Follow-ups Due" value={stats.followUpDue} foot="Needs approval" tint="amber" />
        <StatCard icon={CheckCircle2} label="Interviews / Replies" value={stats.responded} foot={`${stats.interviewsScheduled} interviews`} tint="mint" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[11px]">
        <div className="min-w-0">
          <strong className="text-slate-800">Pre-Built Custom Resume Option:</strong>{' '}
          <span className="text-slate-500">
            {customResumes.length
              ? `Ready: "${customResumes[0].label}" (${customResumes[0].fileName}). Pick "My Uploaded Resume" inside any draft if you prefer it over the AI-generated version.`
              : 'If you prefer a resume you already designed externally (PDF or DOCX), upload it here and attach it in any draft.'}
          </span>
        </div>
        {backendStatus === 'connected' && (
          <div className="flex items-center gap-2">
            <input
              ref={customFileRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploadingCustom(true);
                try {
                  const res = await api.uploadCustomResume(file, '', true);
                  await loadOutreach();
                  notify(`Uploaded "${res.resume.label}" (${res.resume.fileName}). Select "My Uploaded Resume" to attach it.`);
                } catch (err) {
                  notify(err.message || 'Could not upload custom resume.', 'error');
                } finally {
                  setUploadingCustom(false);
                }
              }}
            />
            <Button size="sm" variant="secondary" icon={Upload} onClick={() => customFileRef.current?.click()} disabled={uploadingCustom}>
              {uploadingCustom ? 'Uploading…' : customResumes.length ? 'Upload Another PDF/DOCX' : 'Upload My Own Resume'}
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[11px]">
        <div className="min-w-0">
          <strong className="text-slate-800">Verified Sender Account (Gmail OAuth2):</strong>{' '}
          <span className="text-slate-500">
            {gmailIntegration.connected
              ? `Connected as ${gmailIntegration.googleEmail} — all outreach emails send from your own Gmail account.`
              : gmailIntegration.configuredOnServer
                ? 'Connect your Gmail account in 1 click so applications send directly from your email ID.'
                : 'To enable 1-click Gmail login & sending for all users, configure GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in backend/.env (or use per-user Gmail App Password below).'}
          </span>
        </div>
        {backendStatus === 'connected' && (
          <div className="flex items-center gap-2">
            {gmailIntegration.connected ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  try {
                    const next = await api.gmail.disconnect();
                    setGmailIntegration(next);
                    await loadOutreach();
                    notify('Gmail account disconnected.');
                  } catch (err) { notify(err.message || 'Could not disconnect Gmail.', 'error'); }
                }}
              >
                Disconnect Gmail
              </Button>
            ) : (
              <Button
                size="sm"
                icon={Mail}
                disabled={!gmailIntegration.configuredOnServer}
                onClick={async () => {
                  try {
                    const res = await api.gmail.connectUrl('outreach');
                    if (res?.authUrl) window.location.href = res.authUrl;
                  } catch (err) { notify(err.message || 'Google OAuth unavailable', 'error'); }
                }}
              >
                Connect with Gmail
              </Button>
            )}
          </div>
        )}
      </div>

      {(!smtpConfigured || showSmtpForm) && (
        <div className="soft-card border border-amber-200/80 bg-amber-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[12px] font-bold text-slate-800">
                {smtpConfigured ? 'Temporary SMTP Override' : 'Configure Gmail SMTP for Batch Email Dispatch'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Save your Gmail + 16-character App Password in{' '}
                <button type="button" onClick={onNavigateAgent} className="font-semibold text-violet-700 underline">
                  AI Agent Settings
                </button>
                , or enter them here for this session.
              </p>
            </div>
            <button type="button" onClick={() => setShowSmtpForm((s) => !s)} className="text-[11px] font-semibold text-slate-600 underline">
              {showSmtpForm ? 'Hide' : 'Enter SMTP here'}
            </button>
          </div>
          {showSmtpForm && (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <Field label="Gmail Address" type="email" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} placeholder="you@gmail.com" />
              <Field label="Gmail App Password (16 chars)" type="password" value={smtpPass} onChange={(e) => setSmtpPass(e.target.value)} placeholder="xxxx xxxx xxxx xxxx" />
            </div>
          )}
        </div>
      )}

      {showQuickAdd && (
        <form onSubmit={handleQuickAdd} className="soft-card space-y-3 p-5">
          <p className="text-[13px] font-bold text-slate-800">Queue Recruiter Contact Manually</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Role Title" value={quickForm.title} onChange={(e) => setQuickForm((f) => ({ ...f, title: e.target.value }))} placeholder="Full Stack Developer" />
            <Field label="Company" value={quickForm.company} onChange={(e) => setQuickForm((f) => ({ ...f, company: e.target.value }))} placeholder="Acme Tech" />
            <Field label="Recruiter Name" value={quickForm.recruiterName} onChange={(e) => setQuickForm((f) => ({ ...f, recruiterName: e.target.value }))} placeholder="Priya Sharma" />
            <Field label="Recruiter Email" type="email" value={quickForm.recipientEmail} onChange={(e) => setQuickForm((f) => ({ ...f, recipientEmail: e.target.value }))} placeholder="hr@acme.com" />
            <Field label="Recruiter Phone / WhatsApp" value={quickForm.recipientPhone} onChange={(e) => setQuickForm((f) => ({ ...f, recipientPhone: e.target.value }))} placeholder="+91 98765 43210" />
            <Field label="Job URL" value={quickForm.jobUrl} onChange={(e) => setQuickForm((f) => ({ ...f, jobUrl: e.target.value }))} placeholder="https://www.naukri.com/..." />
          </div>
          <TextareaField label="Job Description Snippet (optional)" value={quickForm.jdText} onChange={(e) => setQuickForm((f) => ({ ...f, jdText: e.target.value }))} rows={3} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" icon={Plus}>Generate Email, WhatsApp &amp; SMS Draft</Button>
            <Button variant="secondary" size="sm" onClick={() => setShowQuickAdd(false)}>Cancel</Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: `All (${items.length})` },
            { id: 'pending', label: `Pending (${stats.pendingReview})` },
            { id: 'sent', label: `Awaiting Reply (${stats.pendingResponses})` },
            { id: 'followup', label: `Follow-up Due (${stats.followUpDue})` },
            { id: 'responded', label: `Responded / Interviews (${stats.responded})` },
          ].map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setFilter(tabItem.id)}
              className={`rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition ${
                filter === tabItem.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tabItem.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, recruiter, email…"
            className="field-control pl-9 text-[11px]"
          />
        </div>
      </div>

      {loading ? (
        <div className="soft-card p-10 text-center text-[12px] text-slate-500">Loading outreach queue…</div>
      ) : filteredItems.length === 0 ? (
        <div className="soft-card p-10 text-center">
          <p className="text-[14px] font-bold text-slate-800">No outreach drafts in this view yet</p>
          <p className="mt-1 text-[12px] text-slate-500">
            Browse jobs on LinkedIn, Naukri, or Indeed with the extension, or run Auto-Discover in AI Agent.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button size="sm" onClick={onNavigateAgent}>Open AI Agent</Button>
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setShowQuickAdd(true)}>Add Recruiter Manually</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => (
            <OutreachItemCard
              key={item.id}
              item={item}
              customResumes={customResumes}
              selected={selectedIds.has(item.id)}
              onToggleSelect={() => toggleSelect(item.id)}
              busyId={busyId}
              onSave={handleSaveItem}
              onSend={handleSendOne}
              onFollowUp={handleFollowUp}
              onDelete={handleDelete}
              onMarkStatus={handleMarkStatus}
              onOpenResume={onOpenResumeById}
              onFindContact={handleFindContact}
              onRefreshContact={handleRefreshContact}
              onRegenerateEmail={handleRegenerateEmail}
            />
          ))}
        </div>
      )}
    </div>
  );
}
