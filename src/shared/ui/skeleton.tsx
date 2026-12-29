/** Announces a loading list and reserves space for the first row. */
export function Skeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex flex-col gap-f13 border-t border-line py-f21"
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="h-f21 w-1/2 rounded-f5 bg-raised" />
      <span aria-hidden="true" className="h-f13 w-3/4 rounded-f5 bg-raised" />
    </div>
  );
}
