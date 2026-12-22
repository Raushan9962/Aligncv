import { useEffect, useState } from 'react';
import { Check, Copy, Mail, MessageSquare, Phone, Plus, Send, Smartphone, Sparkles } from 'lucide-react';
import { api } from '../../services/api.js';
import { buildLocalEmailDraft, normalizePhoneDigits } from '../../utils/resumeTailor.js';
import Button from '../common/Button.jsx';
import { Field, TextareaField } from '../common/Field.jsx';

export default function EmailOutreachCard({ draft, profile, tailored }) {
  const [channel, setChannel] = useState('email');
  const [recruiterName, setRecruiterName] = useState('');
  const [to, setTo] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [whatsappMessage, setWhatsappMessage] = useState('');
  const [smsMessage, setSmsMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [queuing, setQueuing] = useState(false);
  const [copied, setCopied] = useState('');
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
        recipientPhone: phone,
        recruiterName,
        jobUrl: draft.jdUrl,
      });
      if (res?.emailDraft) {
        if (!to && res.emailDraft.to) setTo(res.emailDraft.to);
        if (!phone && res.emailDraft.phone) setPhone(res.emailDraft.phone);
        setSubject(res.emailDraft.subject || '');
        setBody(res.emailDraft.body || '');
        setWhatsappMessage(res.emailDraft.whatsappMessage || '');
        setSmsMessage(res.emailDraft.smsMessage || '');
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
        recipientPhone: phone,
        recruiterName,
        jobUrl: draft.jdUrl,
      });
      if (!to && fallback.to) setTo(fallback.to);
      if (!phone && fallback.phone) setPhone(fallback.phone);
      setSubject(fallback.subject);
      setBody(fallback.body);
      setWhatsappMessage(fallback.whatsappMessage);
      setSmsMessage(fallback.smsMessage);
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

  const openWhatsapp = () => {
    const digits = normalizePhoneDigits(phone);
    const url = digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(whatsappMessage)}`
      : `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openSms = () => {
    const digits = normalizePhoneDigits(phone);
    window.location.href = digits
      ? `sms:${digits}?body=${encodeURIComponent(smsMessage)}`
      : `sms:?body=${encodeURIComponent(smsMessage)}`;
  };

  const copyValue = async (key, value) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(''), 2000);
  };

  const queueOutreach = async () => {
    if (!to.trim() && !phone.trim()) {
      setNotice({ type: 'err', text: 'Enter at least a recruiter email or phone number to queue in Outreach Hub.' });
      return;
    }
    setQueuing(true);
    setNotice(null);
    try {
      await api.createOutreach({
        resumeId: draft.savedId || '',
        jobUrl: draft.jdUrl || '',
        title: draft.title || 'Tailored resume',
        company: draft.company || '',
        recruiterName: recruiterName.trim(),
        recipientEmail: to.trim(),
        recipientPhone: phone.trim(),
        emailSubject: subject,
        emailBody: body,
        whatsappMessage,
        smsMessage,
        matchScore: draft.analysis?.score ?? 0,
        jdText: draft.jdText || '',
      });
      setNotice({ type: 'ok', text: 'Saved to Outreach Hub! You can review and batch send all emails from there.' });
    } catch (error) {
      setNotice({ type: 'err', text: error.message || 'Could not queue in Outreach Hub.' });
    } finally {
      setQueuing(false);
    }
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
            <p className="text-[11px] font-bold text-slate-700">Recruiter Interview Outreach (Email, WhatsApp &amp; SMS)</p>
            <p className="mt-0.5 text-[9px] text-slate-400">Tailored to this company, JD, projects, and your updated A4 resume.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={Plus} onClick={queueOutreach} disabled={queuing}>
            {queuing ? 'Queuing…' : 'Queue in Outreach Hub'}
          </Button>
          <Button variant="secondary" size="sm" icon={Sparkles} onClick={generateDraft} disabled={loading}>
            {loading ? 'Drafting…' : 'Refresh'}
          </Button>
        </div>
      </div>

      <div className="space-y-3.5 p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label="Recruiter / HR Name"
            value={recruiterName}
            onChange={(e) => setRecruiterName(e.target.value)}
            placeholder="Optional recruiter name"
          />
          <Field
            label="Company / HR Email"
            type="email"
            icon={Mail}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="hr@company.com (auto-extracted)"
          />
          <Field
            label="Phone / WhatsApp"
            icon={Phone}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-2">
          {[
            { id: 'email', label: 'Interview Email', icon: Mail },
            { id: 'whatsapp', label: 'WhatsApp Message', icon: MessageSquare },
            { id: 'sms', label: 'SMS Text', icon: Smartphone },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setChannel(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[10px] font-semibold transition ${
                  channel === t.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Icon size={12} /> {t.label}
              </button>
            );
          })}
        </div>

        {channel === 'email' && (
          <>
            <Field label="Email Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Interview Request subject" />
            <TextareaField label="Email Body" value={body} onChange={(e) => setBody(e.target.value)} rows={8} />
          </>
        )}

        {channel === 'whatsapp' && (
          <TextareaField
            label="WhatsApp Message Preview"
            value={whatsappMessage}
            onChange={(e) => setWhatsappMessage(e.target.value)}
            rows={5}
          />
        )}

        {channel === 'sms' && (
          <TextareaField
            label="SMS Message Preview"
            value={smsMessage}
            onChange={(e) => setSmsMessage(e.target.value)}
            rows={4}
          />
        )}

        {notice && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-[10px] font-medium ${
              notice.type === 'err' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'
            }`}
          >
            {notice.text}
          </div>
        )}

        {channel === 'email' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Send} onClick={openGmail}>
              Open in Gmail
            </Button>
            <Button variant="secondary" size="sm" icon={Mail} onClick={openMailApp}>
              Mail App
            </Button>
            <Button variant="secondary" size="sm" icon={copied === 'email' ? Check : Copy} onClick={() => copyValue('email', `To: ${to}\nSubject: ${subject}\n\n${body}`)}>
              {copied === 'email' ? 'Copied' : 'Copy'}
            </Button>
            <Button variant="secondary" size="sm" icon={Send} onClick={sendWithAttachment} disabled={sending}>
              {sending ? 'Sending…' : 'Send w/ .docx (SMTP)'}
            </Button>
          </div>
        )}

        {channel === 'whatsapp' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={MessageSquare} onClick={openWhatsapp}>
              Open WhatsApp
            </Button>
            <Button variant="secondary" size="sm" icon={copied === 'wa' ? Check : Copy} onClick={() => copyValue('wa', whatsappMessage)}>
              {copied === 'wa' ? 'Copied' : 'Copy WhatsApp'}
            </Button>
          </div>
        )}

        {channel === 'sms' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Smartphone} onClick={openSms}>
              Open SMS App
            </Button>
            <Button variant="secondary" size="sm" icon={copied === 'sms' ? Check : Copy} onClick={() => copyValue('sms', smsMessage)}>
              {copied === 'sms' ? 'Copied' : 'Copy SMS'}
            </Button>
          </div>
        )}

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
