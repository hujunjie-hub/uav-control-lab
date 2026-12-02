"use client";

type Props = {
  title: string;
  index: number;
  maxIndex: number;
  currentTime: number;
  endTime: number;
  onChange: (index: number) => void;
  startLabel?: string;
  endLabel?: string;
  detail?: string;
};

export function SimulationTimeline({
  title,
  index,
  maxIndex,
  currentTime,
  endTime,
  onChange,
  startLabel = "起点",
  endLabel,
  detail,
}: Props) {
  const safeMax = Math.max(0, maxIndex);
  const safeIndex = Math.min(safeMax, Math.max(0, index));

  return (
    <section className="simulation-timeline" aria-label={title}>
      <div className="simulation-timeline-heading">
        <div>
          <span className="eyebrow">SYNCHRONIZED TIME CURSOR</span>
          <strong>{title}</strong>
          {detail && <small>{detail}</small>}
        </div>
        <output>t = {currentTime.toFixed(3)} s</output>
      </div>
      <input
        type="range"
        min={0}
        max={safeMax}
        step={1}
        value={safeIndex}
        aria-label={title}
        disabled={safeMax < 1}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className="simulation-timeline-range">
        <span>{startLabel}</span>
        <span>{endLabel ?? `终点 · ${endTime.toFixed(3)} s`}</span>
      </div>
    </section>
  );
}
