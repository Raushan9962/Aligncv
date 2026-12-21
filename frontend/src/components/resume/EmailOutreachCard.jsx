import { useEffect, useState } from 'react';
import { Check, Copy, Mail, Send, Sparkles } from 'lucide-react';
import { api } from '../../services/api.js';
import { buildLocalEmailDraft } from '../../utils/resumeTailor.js';
import Button from '../common/Button.jsx';
import { Field, TextareaField } from '../common/Field.jsx';

export default function EmailOutreachCard({ draft, profile, tailored }) {
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSmtp, setShowSmtp] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [notice, setNotice] = useState(null);

  const generateDraft = async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await api.draftEmail({
        profile,
        tailored,
        analysis: draft.analysis,
        title: draft.title,
        company: draft.company,
        jdText: draft.jdText,
        recipientEmail: to,
        jobUrl: draft.jdUrl,
      });
      if (res?.emailDraft) {
        if (!to && res.emailDraft.to) setTo(res.emailDraft.to);
        setSubject(res.emailDraft.subject);
        setBody(res.emailDraft.body);
      }
    } catch {
      const fallback = buildLocalEmailDraft({
        profile,
        tailored,
        analysis: draft.analysis,
        title: draft.title,
        company: draft.company,
        jdText: draft.jdText,
        recipientEmail: to,
        jobUrl: draft.jdUrl,
      });
      if (!to && fallback.to) setTo(fallback.to);
      setSubject(fallback.subject);
      setBody(fallback.body);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void generateDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.title, draft.company, draft.jdText]);

  const openGmail = () => {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to.trim())}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    setNotice({ type: 'ok', text: 'Opened Gmail compose! Attach your downloaded A4 .docx resume and click Send.' });
  };

  const openMailApp = () => {
    window.location.href = `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const copyEmail = async () => {
    await navigator.clipboard.writeText(`To: ${to}\nSubject: ${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const sendWithAttachment = async () => {
    if (!to.trim()) {
      setNotice({ type: 'err', text: 'Enter the company / HR email address first.' });
      return;
    }
    setSending(true);
    setNotice(null);
    try {
      const record = {
        title: draft.title || 'Tailored resume',
        company: draft.company || '',
        profileSnapshot: profile,
        tailored,
        options: draft.options || {},
      };
      const res = await api.sendEmail({
        to: to.trim(),
        subject,
        body,
        ...(draft.savedId ? { resumeId: draft.savedId } : { record }),
        ...(smtpUser && smtpPass ? { smtp: { user: smtpUser.trim(), pass: smtpPass } } : {}),
      });
      setShowSmtp(false);
      setNotice({ type: 'ok', text: `Email sent to ${res.to} with ${res.attachedFilename || 'your A4 resume'} attached!` });
    } catch (error) {
      if (/not configured/i.test(error.message)) setShowSmtp(true);
      setNotice({ type: 'err', text: error.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="soft-card mt-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <Mail size={15} className="text-violet-600" />
          <div>
            <p className="text-[11px] font-bold text-slate-700">Company Outreach Email</p>
            <p className="mt-0.5 text-[9px] text-slate-400">Tailored to this company, JD, and your resume.</p>
          </div>
        </div>
        <Button variant="secondary" size="sm" icon={Sparkles} onClick={generateDraft} disabled={loading}>
          {loading ? 'Drafting…' : 'Refresh Email'}
        </Button>
      </div>

      <div className="space-y-3.5 p-5">
        <Field
          label="Company / HR Email"
          type="email"
          icon={Mail}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="hr@company.com (auto-extracted if listed in JD)"
        />
        <Field label="Email Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Application subject" />
        <TextareaField label="Email Body" value={body} onChange={(e) => setBody(e.target.value)} rows={8} />

        {notice && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-[10px] font-medium ${
              notice.type === 'err' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={Send} onClick={openGmail}>
            Open in Gmail
          </Button>
          <Button variant="secondary" size="sm" icon={Mail} onClick={openMailApp}>
            Mail App
          </Button>
          <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copyEmail}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button variant="secondary" size="sm" icon={Send} onClick={sendWithAttachment} disabled={sending}>
            {sending ? 'Sending…' : 'Send w/ .docx (SMTP)'}
          </Button>
        </div>

        {showSmtp && (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[9px] leading-4 text-slate-500">
              Enter your Gmail + 16-char App Password (sent only to your local backend, not stored) to send directly with your A4 `.docx` attached:
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                className="field-control text-[11px]"
                type="email"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="you@gmail.com"
              />
              <input
                className="field-control text-[11px]"
                type="password"
                value={smtpPass}
                onChange={(e) => setSmtpPass(e.target.value)}
                placeholder="Gmail App Password"
              />
            </div>
            <Button size="sm" onClick={sendWithAttachment} disabled={sending}>
              {sending ? 'Sending…' : 'Confirm & Send with Resume'}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
