import Link from "next/link";
import katex from "katex";

export type EquationTraceLink = { label: string; href: string };

export type EquationTraceData = {
  prerequisites?: EquationTraceLink[];
  variables?: EquationTraceLink[];
  modelSource?: EquationTraceLink;
  experiment?: EquationTraceLink;
};

export function MathBlock({
  formula,
  label,
  note,
  trace,
}: {
  formula: string;
  label: string;
  note?: string;
  trace?: EquationTraceData;
}) {
  const html = katex.renderToString(formula, { displayMode: true, throwOnError: false, strict: "ignore" });
  return (
    <div className="math-card">
      <div className="math-label">{label}</div>
      <div className="math-formula" dangerouslySetInnerHTML={{ __html: html }} />
      {note ? <p className="math-note">{note}</p> : null}
      {trace ? (
        <div className="equation-trace" aria-label="公式知识追溯">
          {trace.prerequisites?.length ? (
            <div className="equation-trace-row">
              <span>前置概念</span>
              <div>{trace.prerequisites.map((item) => <Link href={item.href} key={item.href}>{item.label}</Link>)}</div>
            </div>
          ) : null}
          {trace.variables?.length ? (
            <div className="equation-trace-row">
              <span>变量定义</span>
              <div>{trace.variables.map((item) => <Link href={item.href} key={item.href}>{item.label}</Link>)}</div>
            </div>
          ) : null}
          {trace.modelSource ? (
            <div className="equation-trace-row">
              <span>模型来源</span>
              <div><Link href={trace.modelSource.href}>{trace.modelSource.label}</Link></div>
            </div>
          ) : null}
          {trace.experiment ? (
            <div className="equation-trace-row">
              <span>关联实验</span>
              <div><Link href={trace.experiment.href}>{trace.experiment.label}</Link></div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
