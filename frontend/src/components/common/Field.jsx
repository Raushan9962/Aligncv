export function Field({ label, value, onChange, placeholder, type = 'text', hint, icon: Icon, ...props }) {
  return (
    <label className="block min-w-0">
      <span className="field-label">{label}</span>
      <span className="relative block">
        {Icon && <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} strokeWidth={1.8} />}
        <input
          className={`field-control ${Icon ? 'pl-10' : ''}`}
          type={type}
          value={value ?? ''}
          onChange={onChange}
          placeholder={placeholder}
          {...props}
        />
      </span>
      {hint && <span className="mt-1.5 block text-[10px] leading-4 text-slate-400">{hint}</span>}
    </label>
  );
}

export function TextareaField({ label, value, onChange, placeholder, rows = 4, hint, ...props }) {
  return (
    <label className="block min-w-0">
      {label && <span className="field-label">{label}</span>}
      <textarea
        className="field-control resize-y leading-6"
        value={value ?? ''}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        {...props}
      />
      {hint && <span className="mt-1.5 block text-[10px] leading-4 text-slate-400">{hint}</span>}
    </label>
  );
}
