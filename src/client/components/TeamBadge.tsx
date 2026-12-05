export function TeamBadge({
  tag,
  primaryColor,
  accentColor,
  size = 'md',
}: {
  tag: string;
  primaryColor: string;
  accentColor: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-[10px]'
      : size === 'lg'
        ? 'w-14 h-14 text-sm'
        : 'w-11 h-11 text-xs';

  return (
    <div
      className={`${dims} relative shrink-0 rounded-lg flex items-center justify-center font-tech font-bold tracking-wider shadow-md overflow-hidden select-none`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, #0F172A 100%)`,
        border: `1.5px solid ${accentColor}`,
        color: '#F8FAFC',
      }}
    >
      <span className="relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
        {tag.slice(0, 4)}
      </span>
      <div
        className="absolute inset-0 opacity-20"
        style={{
          background: `radial-gradient(circle at 30% 25%, ${accentColor}, transparent 65%)`,
        }}
      />
    </div>
  );
}
