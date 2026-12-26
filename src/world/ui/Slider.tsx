export default function Slider({
  label,
  value,
  min,
  max,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
}) {
  const t = (value - min) / (max - min);
  const text = `${label}: ${format(value)}`;
  return (
    <div className="relative h-11 w-full">
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        aria-valuetext={format(value)}
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0"
      />
      <div className="absolute inset-0 border-2 border-black bg-[#1e1e1e] shadow-[inset_2px_2px_0_#0d0d0d,inset_-2px_-2px_0_#3a3a3a] peer-hover:border-white peer-focus-visible:border-white" />
      <div
        className="absolute inset-y-0 w-4 border-2 border-black bg-[#6b6b6b] shadow-[inset_2px_2px_0_#a0a0a0,inset_-2px_-2px_0_#434343] peer-hover:bg-[#82869a] peer-focus-visible:bg-[#82869a] peer-hover:border-white peer-focus-visible:border-white"
        style={{ left: `calc(${t * 100}% - ${Math.round(t * 16)}px)` }}
      />
      <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center font-minecraft text-[16px] leading-none max-sm:text-[12px] text-white [text-shadow:2px_2px_0_#2a2a2a]">
        {text}
      </span>
    </div>
  );
}
