"use client";

import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { t } from "@himalaya/shared";

export const inputClass =
  "min-h-12 w-full rounded-xl border border-field bg-surface px-4 text-base text-ink focus:border-accent focus:outline-none disabled:bg-page disabled:text-muted";

export const cardClass = "rounded-2xl border border-line bg-surface p-4 sm:p-6";

const BUTTON_STYLES = {
  primary: "bg-accent text-white hover:bg-accent-strong",
  secondary: "border border-field bg-surface text-ink hover:bg-accent-soft",
  ghost: "text-muted hover:bg-accent-soft hover:text-ink",
  danger: "border border-field bg-surface text-warn hover:bg-warn-soft",
} as const;

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

export function Button({
  variant = "primary",
  busy = false,
  className = "",
  children,
  disabled,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON_STYLES;
  busy?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-label disabled:opacity-50 ${BUTTON_STYLES[variant]} ${className}`}
      {...props}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-label">{label}</span>
      {children}
      {hint ? <span className="mt-2 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-headline">{title}</h1>
        {subtitle ? <p className="mt-2 text-base text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-line ${className}`} />;
}

/** Placeholder rows shown while a list loads. */
export function SkeletonList({
  rows = 6,
  className = "",
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div role="status" aria-label={t("loadingText")} className={`space-y-2 ${className}`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 py-2">
          <Skeleton className="h-12 w-12 shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-2 w-1/4" />
          </div>
          <Skeleton className="h-8 w-16" />
        </div>
      ))}
    </div>
  );
}

/**
 * A list that scrolls inside its own box (about ten rows tall) and asks for the
 * next batch when its end comes into view.
 */
export function ScrollList({
  children,
  hasMore = false,
  loadingMore = false,
  onEndReached,
  className = "max-h-[40rem]",
}: {
  children: ReactNode;
  hasMore?: boolean;
  loadingMore?: boolean;
  onEndReached?: () => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const callback = useRef(onEndReached);

  useEffect(() => {
    callback.current = onEndReached;
  });

  useEffect(() => {
    if (!hasMore || loadingMore || !end.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) callback.current?.();
      },
      { root: box.current, rootMargin: "64px" }
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [hasMore, loadingMore]);

  return (
    <div ref={box} className={`overflow-y-auto overscroll-contain ${className}`}>
      {children}
      {hasMore ? (
        <div ref={end} className="min-h-2">
          {loadingMore ? <SkeletonList rows={2} /> : null}
        </div>
      ) : null}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const close = useRef(onClose);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4 print:hidden">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`animate-rise flex max-h-[90vh] w-full flex-col rounded-t-3xl bg-surface shadow-xl outline-none sm:rounded-3xl ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <h2 id={titleId} className="truncate text-title">
            {title}
          </h2>
          <Button variant="ghost" aria-label={t("closeMenuButton")} onClick={onClose}>
            ✕
          </Button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

export function ModalActions({
  onCancel,
  busy,
  submitLabel,
}: {
  onCancel: () => void;
  busy: boolean;
  submitLabel: string;
}) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button variant="secondary" onClick={onCancel}>
        {t("cancelButton")}
      </Button>
      <Button type="submit" busy={busy}>
        {submitLabel}
      </Button>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex h-8 w-14 shrink-0 items-center rounded-full p-2 disabled:opacity-50 ${checked ? "bg-accent" : "bg-field"}`}
    >
      <span
        className={`h-6 w-6 rounded-full bg-surface shadow transition-transform ${checked ? "translate-x-6" : ""}`}
      />
    </button>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <p className="py-8 text-center text-base text-muted">{text}</p>;
}
