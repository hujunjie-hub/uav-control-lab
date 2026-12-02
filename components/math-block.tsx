import katex from "katex";

export function MathBlock({ formula, label, note }: { formula: string; label: string; note?: string }) {
  const html = katex.renderToString(formula, { displayMode: true, throwOnError: false, strict: "ignore" });
  return <div className="math-card"><div className="math-label">{label}</div><div className="math-formula" dangerouslySetInnerHTML={{ __html: html }} />{note ? <p className="math-note">{note}</p> : null}</div>;
}
