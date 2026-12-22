import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { Field, TextareaField } from '../components/common/Field.jsx';
import StatCard from '../components/common/StatCard.jsx';
import { api } from '../services/api.js';
import { formatDate } from '../utils/helpers.js';
import { normalizePhoneDigits } from '../utils/resumeTailor.js';

const STATUS_META = {
  pending_review: { label: 'Ready to Review', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  sent: { label: 'Sent · Awaiting Reply', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  followed_up: { label: 'Followed Up', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  responded: { label: 'Responded', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  failed: { label: 'Send Failed', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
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

function OutreachItemCard({ item, busyId, onSave, onSend, onFollowUp, onDelete, onMarkStatus, onOpenResume }) {
  const [expanded, setExpanded] = useState(item.status === 'pending_review' || item.status === 'failed');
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
    });
  }, [item]);

  const badge = STATUS_META[item.status] || STATUS_META.pending_review;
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
    form.followUpBody !== (item.followUpBody || '');

  const openGmail = () => {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(form.recipientEmail.trim())}&su=${encodeURIComponent(form.emailSubject)}&body=${encodeURIComponent(form.emailBody)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <article className="soft-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
              {badge.label}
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
                ATS {item.atsScore}%
              </span>
            )}
          </div>

          <h3 className="mt-2 truncate text-[15px] font-bold tracking-[-.02em] text-slate-900">
            {item.title || 'Target Role'}{' '}
            <span className="font-medium text-slate-500">{item.company ? `— ${item.company}` : ''}</span>
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Mail size={12} className="text-slate-400" />
              {form.recipientEmail ? (
                <strong className="font-semibold text-slate-700">{form.recipientEmail}</strong>
              ) : (
                <span className="italic text-amber-600">No recruiter email yet</span>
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
            {form.recruiterName && <span>Recruiter: {form.recruiterName}</span>}
            {item.jobUrl && (
              <a
                href={item.jobUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-violet-600 hover:underline"
              >
                Job post <ExternalLink size={11} />
              </a>
            )}
            {item.companyWebsite && (
              <a
                href={item.companyWebsite}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 hover:underline"
              >
                Company site <ExternalLink size={11} />
              </a>
            )}
          </div>

          {(item.sentAt || item.respondedAt) && (
            <p className="mt-1 text-[10px] text-slate-400">
              {item.sentAt ? `Sent ${formatDate(item.sentAt)}` : ''}
              {item.followUpAt && item.status === 'sent' ? ` · Follow-up scheduled ${formatDate(item.followUpAt)}` : ''}
              {item.respondedAt ? ` · Responded ${formatDate(item.respondedAt)}` : ''}
            </p>
          )}
          {item.lastError && (
            <p className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[10px] font-medium text-rose-700">
              <AlertCircle size={12} /> {item.lastError}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {item.resumeId && (
            <Button variant="secondary" size="sm" icon={FileText} onClick={() => onOpenResume(item.resumeId)}>
              Resume
            </Button>
          )}
          {item.status !== 'responded' ? (
            <Button
              variant="secondary"
              size="sm"
              icon={CheckCircle2}
              onClick={() => onMarkStatus(item.id, 'responded')}
              disabled={isBusy}
            >
              Mark Responded
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onMarkStatus(item.id, 'sent')}
              disabled={isBusy}
            >
              Reopen
            </Button>
          )}
          <Button
            size="sm"
            icon={Send}
            onClick={() => onSend(item.id, form)}
            disabled={isBusy || !form.recipientEmail.trim()}
            title={!form.recipientEmail.trim() ? 'Add recruiter email first' : 'Send interview request email with A4 .docx attached'}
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
          <div className="grid gap-3 sm:grid-cols-3">
            <Field
              label="Recruiter / HR Name"
              value={form.recruiterName}
              onChange={(e) => setForm((f) => ({ ...f, recruiterName: e.target.value }))}
              placeholder="e.g. Priya Sharma"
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
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'email', label: 'Interview Email (.docx attached)', icon: Mail },
                { id: 'whatsapp', label: 'WhatsApp & SMS', icon: MessageSquare },
                { id: 'followup', label: 'Follow-up Email', icon: Clock },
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
                rows={8}
              />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon={Send} onClick={() => onSend(item.id, form)} disabled={isBusy || !form.recipientEmail.trim()}>
                  {isBusy ? 'Sending…' : 'Send w/ Tailored A4 Resume (.docx)'}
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
                <div className="flex flex-wrap gap-2">
                  <a
                    href={buildWhatsappUrl(form.recipientPhone, form.whatsappMessage)}
                    target="_blank"
                    rel="noreferrer"
                    className="primary-button min-h-8 px-3 text-[11px]"
                  >
                    <MessageSquare size={14} /> Open WhatsApp
                  </a>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={copiedKey === 'wa' ? Check : Copy}
                    onClick={() => copyText('wa', form.whatsappMessage)}
                  >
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
                  <a
                    href={buildSmsUrl(form.recipientPhone, form.smsMessage)}
                    className="secondary-button min-h-8 px-3 text-[11px]"
                  >
                    <Smartphone size={14} /> Open SMS App
                  </a>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={copiedKey === 'sms' ? Check : Copy}
                    onClick={() => copyText('sms', form.smsMessage)}
                  >
                    {copiedKey === 'sms' ? 'Copied' : 'Copy SMS'}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {tab === 'followup' && (
            <div className="space-y-3">
              <Field
                label="Follow-up Subject"
                value={form.followUpSubject}
                onChange={(e) => setForm((f) => ({ ...f, followUpSubject: e.target.value }))}
              />
              <TextareaField
                label="Follow-up Email Body"
                value={form.followUpBody}
                onChange={(e) => setForm((f) => ({ ...f, followUpBody: e.target.value }))}
                rows={6}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  icon={Send}
                  onClick={() => onFollowUp(item.id, form)}
                  disabled={isBusy || !form.recipientEmail.trim()}
                >
                  {isBusy ? 'Sending…' : 'Send Follow-up w/ .docx'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={copiedKey === 'fu' ? Check : Copy}
                  onClick={() => copyText('fu', `Subject: ${form.followUpSubject}\n\n${form.followUpBody}`)}
                >
                  {copiedKey === 'fu' ? 'Copied' : 'Copy Follow-up'}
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
    sent: 0,
    pendingResponses: 0,
    followUpDue: 0,
    responded: 0,
  });
  const [smtpConfigured, setSmtpConfigured] = useState(false);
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
    () => items.filter((item) => (item.status === 'pending_review' || item.status === 'failed') && item.recipientEmail?.trim()),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'pending' && item.status !== 'pending_review' && item.status !== 'failed') return false;
      if (filter === 'sent' && item.status !== 'sent' && item.status !== 'followed_up') return false;
      if (filter === 'followup' && !item.isFollowUpDue) return false;
      if (filter === 'responded' && item.status !== 'responded') return false;
      if (!q) return true;
      return [item.title, item.company, item.recruiterName, item.recipientEmail, item.recipientPhone, item.platform]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [items, filter, query]);

  const handleSaveItem = async (id, form) => {
    setBusyId(id);
    try {
      const res = await api.updateOutreach(id, form);
      const next = items.map((i) => (i.id === id ? res.item : i));
      const pendingReview = next.filter((i) => i.status === 'pending_review').length;
      setItems(next);
      setStats((s) => ({ ...s, pendingReview }));
      onQueueChanged?.(pendingReview);
      notify('Outreach message updated.');
    } catch (error) {
      notify(error.message || 'Could not update outreach draft.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendOne = async (id, form) => {
    setBusyId(id);
    try {
      if (form) {
        await api.updateOutreach(id, form);
      }
      const res = await api.sendOutreach(id, smtpOverride ? { smtp: smtpOverride } : {});
      notify(`Sent to ${res.item?.recipientEmail} with ${res.attachedFilename || 'A4 resume'}!`);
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
      if (form) {
        await api.updateOutreach(id, form);
      }
      const res = await api.sendOutreachFollowUp(id, smtpOverride ? { smtp: smtpOverride } : {});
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
      notify(`Marked as ${status.replace('_', ' ')}.`);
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

  const handleSendAll = async () => {
    if (!readyToSendItems.length) {
      notify('No pending items have a recruiter email address yet.', 'error');
      return;
    }
    setSendingAll(true);
    try {
      const ids = readyToSendItems.map((i) => i.id);
      const res = await api.sendAllOutreach({
        ids,
        ...(smtpOverride ? { smtp: smtpOverride } : {}),
      });
      syncStats(res.items, res.stats);
      const summary = [
        `${res.sentCount} sent`,
        res.skippedDuplicates ? `${res.skippedDuplicates} duplicate skipped` : null,
        res.failedCount ? `${res.failedCount} failed` : null,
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

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!quickForm.recipientEmail.trim() && !quickForm.recipientPhone.trim()) {
      notify('Enter at least a recruiter email or phone number.', 'error');
      return;
    }
    try {
      await api.createOutreach(quickForm);
      setQuickForm({
        title: '',
        company: '',
        recruiterName: '',
        recipientEmail: '',
        recipientPhone: '',
        jobUrl: '',
        jdText: '',
      });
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
          <p className="muted-kicker">Autonomous Recruiter Outreach</p>
          <h1 className="mt-2 text-[26px] font-bold tracking-[-.04em] text-slate-900">
            Outreach Hub &amp; One-Click Batch Sender
          </h1>
          <p className="mt-1 max-w-3xl text-[12px] text-slate-500">
            Review personalized interview emails, WhatsApp messages, and SMS drafts generated from your LinkedIn, Naukri, and Indeed matches — with duplicate recruiter protection and automatic A4 `.docx` resume attachment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => setShowQuickAdd((s) => !s)}>
            Add Recruiter
          </Button>
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadOutreach} disabled={loading}>
            Refresh
          </Button>
          <Button
            size="lg"
            icon={Send}
            onClick={handleSendAll}
            disabled={sendingAll || readyToSendItems.length === 0}
          >
            {sendingAll ? 'Sending All…' : `Send All Emails (${readyToSendItems.length})`}
          </Button>
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icon={Sparkles} label="Ready to Send" value={stats.pendingReview} foot="Queued drafts" />
        <StatCard icon={Send} label="Emails Sent" value={stats.sent} foot="Total dispatched" tint="mint" />
        <StatCard icon={Clock} label="Pending Replies" value={stats.pendingResponses} foot="Awaiting recruiter" tint="amber" />
        <StatCard icon={AlertCircle} label="Follow-ups Due" value={stats.followUpDue} foot="Ready to nudge" tint="amber" />
        <StatCard icon={CheckCircle2} label="Responded" value={stats.responded} foot="Interview traction" tint="mint" />
      </div>

      {(!smtpConfigured || showSmtpForm) && (
        <div className="soft-card border border-amber-200/80 bg-amber-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[12px] font-bold text-slate-800">
                {smtpConfigured ? 'Temporary SMTP Override' : 'Configure Gmail SMTP for 1-Click Resume Attachment Sending'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Save your Gmail + 16-character App Password permanently in{' '}
                <button type="button" onClick={onNavigateAgent} className="font-semibold text-violet-700 underline">
                  AI Agent Settings
                </button>
                , or enter them here for this session.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSmtpForm((s) => !s)}
              className="text-[11px] font-semibold text-slate-600 underline"
            >
              {showSmtpForm ? 'Hide' : 'Enter SMTP here'}
            </button>
          </div>
          {showSmtpForm && (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <Field
                label="Gmail Address"
                type="email"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="you@gmail.com"
              />
              <Field
                label="Gmail App Password (16 chars)"
                type="password"
                value={smtpPass}
                onChange={(e) => setSmtpPass(e.target.value)}
                placeholder="xxxx xxxx xxxx xxxx"
              />
            </div>
          )}
        </div>
      )}

      {showQuickAdd && (
        <form onSubmit={handleQuickAdd} className="soft-card space-y-3 p-5">
          <p className="text-[13px] font-bold text-slate-800">Queue Recruiter Contact Manually</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field
              label="Role Title"
              value={quickForm.title}
              onChange={(e) => setQuickForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Full Stack Developer"
            />
            <Field
              label="Company"
              value={quickForm.company}
              onChange={(e) => setQuickForm((f) => ({ ...f, company: e.target.value }))}
              placeholder="Acme Tech"
            />
            <Field
              label="Recruiter Name"
              value={quickForm.recruiterName}
              onChange={(e) => setQuickForm((f) => ({ ...f, recruiterName: e.target.value }))}
              placeholder="Priya Sharma"
            />
            <Field
              label="Recruiter Email"
              type="email"
              value={quickForm.recipientEmail}
              onChange={(e) => setQuickForm((f) => ({ ...f, recipientEmail: e.target.value }))}
              placeholder="hr@acme.com"
            />
            <Field
              label="Recruiter Phone / WhatsApp"
              value={quickForm.recipientPhone}
              onChange={(e) => setQuickForm((f) => ({ ...f, recipientPhone: e.target.value }))}
              placeholder="+91 98765 43210"
            />
            <Field
              label="Job URL"
              value={quickForm.jobUrl}
              onChange={(e) => setQuickForm((f) => ({ ...f, jobUrl: e.target.value }))}
              placeholder="https://www.naukri.com/..."
            />
          </div>
          <TextareaField
            label="Job Description Snippet (optional — enriches personalization)"
            value={quickForm.jdText}
            onChange={(e) => setQuickForm((f) => ({ ...f, jdText: e.target.value }))}
            rows={3}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" icon={Plus}>
              Generate Email, WhatsApp &amp; SMS Draft
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setShowQuickAdd(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: `All (${items.length})` },
            { id: 'pending', label: `Ready (${stats.pendingReview})` },
            { id: 'sent', label: `Pending Reply (${stats.pendingResponses})` },
            { id: 'followup', label: `Follow-up Due (${stats.followUpDue})` },
            { id: 'responded', label: `Responded (${stats.responded})` },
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
            Browse jobs on LinkedIn, Naukri, or Indeed with the AlignCV extension, or run the AI Agent to auto-generate personalized interview emails, WhatsApp, and SMS drafts.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button size="sm" onClick={onNavigateAgent}>
              Open AI Agent
            </Button>
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setShowQuickAdd(true)}>
              Add Recruiter Manually
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => (
            <OutreachItemCard
              key={item.id}
              item={item}
              busyId={busyId}
              onSave={handleSaveItem}
              onSend={handleSendOne}
              onFollowUp={handleFollowUp}
              onDelete={handleDelete}
              onMarkStatus={handleMarkStatus}
              onOpenResume={onOpenResumeById}
            />
          ))}
        </div>
      )}
    </div>
  );
}
