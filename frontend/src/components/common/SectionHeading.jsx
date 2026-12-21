import IconTile from './IconTile.jsx';

export default function SectionHeading({ icon: Icon, eyebrow, title, description, right }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {Icon && <IconTile icon={Icon} size={17} />}
        <div>
          {eyebrow && <p className="muted-kicker mb-1.5">{eyebrow}</p>}
          <h2 className="text-[15px] font-bold tracking-[-.02em] text-slate-800">{title}</h2>
          {description && <p className="mt-1 max-w-2xl text-[11px] leading-5 text-slate-400">{description}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}
