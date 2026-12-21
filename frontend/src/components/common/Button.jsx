export default function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  className = '',
  children,
  ...props
}) {
  const base = variant === 'primary' ? 'primary-button' : variant === 'secondary' ? 'secondary-button' : 'quiet-button';
  const sizeClass = size === 'sm' ? 'min-h-8 px-3 text-[11px]' : size === 'lg' ? 'min-h-11 px-5 text-[13px]' : '';
  return (
    <button type="button" className={`${base} ${sizeClass} ${className}`} {...props}>
      {Icon && <Icon size={15} strokeWidth={2} />}
      {children}
    </button>
  );
}
