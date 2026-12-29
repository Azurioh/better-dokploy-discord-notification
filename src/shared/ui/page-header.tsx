/** Renders a page's primary heading. */
export function PageHeader({ title }: { title: string }) {
  return (
    <h1 className="text-[26px]/[34px] font-bold tracking-[-0.01em] md:text-[34px]/[42px]">
      {title}
    </h1>
  );
}
