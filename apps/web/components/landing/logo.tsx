import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({
  className,
  href,
}: {
  className?: string;
  href?: string;
}) {
  const content = (
    <span className="inline-flex select-none items-center gap-2">
      <span className="flex size-8 items-center justify-center rounded-lg bg-blue-600 text-base font-extrabold text-white shadow-lg shadow-blue-500/30">
        C
      </span>
      <span className="text-xl font-bold tracking-tight text-white">
        Condo<span className="text-blue-500">Garcia</span>
      </span>
    </span>
  );

  if (href) {
    return (
      <Link href={href} className={cn("inline-flex", className)}>
        {content}
      </Link>
    );
  }

  return <div className={cn("inline-flex", className)}>{content}</div>;
}