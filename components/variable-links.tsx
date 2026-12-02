import Link from "next/link";

type VariableLinkItem = { id: string; label: string };

export function VariableLinks({ items }: { items: VariableLinkItem[] }) {
  return (
    <div className="workbench-variable-links">
      <span>变量定义</span>
      <div>
        {items.map((item) => (
          <Link href={`/reference#variable-${item.id}`} key={item.id}>{item.label}</Link>
        ))}
      </div>
    </div>
  );
}
