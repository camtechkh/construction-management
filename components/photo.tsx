import { Drill, Package } from "lucide-react";

/** Small square picture for lists, or an icon while there is none. */
export function Thumb({ id, kind, className = "size-11" }: { id: number | null; kind: "material" | "tool"; className?: string }) {
  const Icon = kind === "tool" ? Drill : Package;
  return id ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/photo/${id}?s=t`} alt="" loading="lazy" className={`${className} shrink-0 rounded-md border border-line bg-white object-cover`} />
  ) : (
    <span className={`${className} grid shrink-0 place-items-center rounded-md bg-frame/8 text-frame/60`}>
      <Icon aria-hidden className="size-1/2" />
    </span>
  );
}

/** Large picture on a detail page; opens in full when clicked. Nothing is shown while there is none. */
export function Picture({ id, name }: { id: number | null; name: string }) {
  if (!id) return null;
  return (
    <a href={`/photo/${id}`} target="_blank" rel="noreferrer" className="block w-full shrink-0 self-start md:w-64">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/photo/${id}`} alt={name} className="aspect-square w-full max-w-64 rounded-lg border border-line bg-white object-contain" />
    </a>
  );
}
