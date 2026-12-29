/** Shows a decorative connection indicator alongside visible status text. */
export function StatusDot({ active }: { active: boolean }) {
  const color = active ? "bg-success" : "bg-muted";
  return (
    <span
      aria-hidden="true"
      className={`size-f8 shrink-0 rounded-full ${color}`}
    />
  );
}
