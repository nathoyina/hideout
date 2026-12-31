"use client";

import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  /** Stretch to the width of the container. */
  block?: boolean;
  /** For toggles and choices: whether this one is on. */
  pressed?: boolean;
  /** Briefly true after the action succeeds, such as "Copied". */
  done?: boolean;
};

export function Button({
  variant = "secondary",
  size = "md",
  block,
  pressed,
  done,
  className,
  ...rest
}: ButtonProps) {
  const classes = ["btn", `btn-${variant}`, `btn-${size}`, block && "btn-block", className].filter(Boolean).join(" ");
  return <button type="button" className={classes} aria-pressed={pressed} data-done={done || undefined} {...rest} />;
}

export function CloseButton({ label, ...rest }: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="btn btn-ghost btn-sm btn-icon" aria-label={label} {...rest}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/** A 44px target around a color dot. */
export function SwatchButton({
  color,
  label,
  pressed,
  ...rest
}: { color: string; label: string; pressed: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="swatch-btn" aria-label={label} aria-pressed={pressed} {...rest}>
      <span className="swatch" style={{ background: color }} />
    </button>
  );
}

/** Buttons side by side, 8px apart. `fill` gives them equal widths. */
export function ButtonGroup({ children, fill, label }: { children: ReactNode; fill?: boolean; label?: string }) {
  return (
    <div className={fill ? "btn-group btn-group-fill" : "btn-group"} role={label ? "group" : undefined} aria-label={label}>
      {children}
    </div>
  );
}

/** Full-width buttons on top of each other, 8px apart. */
export function ButtonStack({ children }: { children: ReactNode }) {
  return <div className="btn-stack">{children}</div>;
}

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <ButtonGroup fill label={label}>
      {options.map((option) => (
        <Button key={option.value} pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </Button>
      ))}
    </ButtonGroup>
  );
}

export function Dialog({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog-panel">
        <div className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <CloseButton label={closeLabel} onClick={onClose} />
        </div>
        <div className="dialog-body">{children}</div>
        <div className="dialog-foot">
          <Button variant="primary" block onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </dialog>
  );
}
