"use client";

import { forwardRef } from "react";
import type { AccessType } from "@/lib/shared/types";
import { flagUrl } from "@/lib/shared/countries";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline" | "subtle";
  size?: "sm" | "md";
};

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = "outline", size = "md", className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors duration-150 disabled:opacity-40 disabled:pointer-events-none",
        size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-9 px-3.5 text-[13px]",
        variant === "primary" && "bg-accent text-accent-ink font-medium hover:brightness-105",
        variant === "outline" && "border border-line-strong text-fg hover:border-fg/60 hover:bg-panel-2",
        variant === "ghost" && "text-muted hover:text-fg hover:bg-panel-2",
        variant === "subtle" && "bg-panel-2 text-fg hover:bg-line",
        className,
      )}
      {...rest}
    />
  );
});

export const ACCESS_META: Record<AccessType, { label: string; hint: string; cls: string }> = {
  api: { label: "API · dados", hint: "Valores consultáveis diretamente; prévia disponível", cls: "text-ok border-ok/40" },
  catalog: { label: "Catálogo", hint: "Somente metadados e links para o conjunto original", cls: "text-warn border-warn/40" },
  download: { label: "Download", hint: "Arquivos disponíveis na página da fonte", cls: "text-accent-2 border-accent-2/40" },
};

export function AccessBadge({ type }: { type: AccessType }) {
  const m = ACCESS_META[type];
  return (
    <span title={m.hint} className={cx("inline-flex h-5 items-center border px-1.5 font-mono text-[10px] uppercase tracking-wider", m.cls)}>
      {m.label}
    </span>
  );
}

export function Tag({ children, color, className }: { children: React.ReactNode; color?: string; className?: string }) {
  return (
    <span className={cx("inline-flex h-5 items-center gap-1.5 bg-panel-2 px-1.5 font-mono text-[10px] uppercase tracking-wider text-muted", className)}>
      {color && <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </span>
  );
}

export function Flag({ iso2, className, title }: { iso2?: string | null; className?: string; title?: string }) {
  const src = flagUrl(iso2);
  if (!src) return <span className={cx("inline-block bg-panel-2", className)} />;
  // eslint-disable-next-line @next/next/no-img-element -- tiny static SVGs, no optimisation needed
  return <img src={src} alt={title ? `Bandeira: ${title}` : ""} className={cx("inline-block object-cover ring-1 ring-line", className)} loading="lazy" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} />;
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 border border-danger/40 bg-danger/5 px-3 py-2.5 text-[12.5px] text-fg">
      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-danger" />
      <div className="flex-1">
        <p>{message}</p>
        {onRetry && (
          <button onClick={onRetry} className="mt-1 font-mono text-[11px] uppercase tracking-wider text-muted underline-offset-4 hover:text-fg hover:underline">
            Tentar novamente
          </button>
        )}
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="border border-dashed border-line-strong px-4 py-6 text-center">
      <p className="text-[13px] text-fg">{title}</p>
      {children && <div className="mt-1 text-[12px] text-muted">{children}</div>}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
      <h3 className="eyebrow">{children}</h3>
      {right}
    </div>
  );
}

export function ExtLink({ href, children, className }: { href?: string; children: React.ReactNode; className?: string }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cx("underline-offset-4 hover:underline", className)}>
      {children}
    </a>
  );
}
