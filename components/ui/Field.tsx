"use client";

import {
  cloneElement,
  isValidElement,
  useId,
  type LabelHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";

export function Label({
  className = "",
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={`mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 ${className}`}
      {...props}
    />
  );
}

/**
 * Field associates its label with the wrapped control via `htmlFor`/`id`, so
 * screen readers announce it and clicking the label focuses the input.
 */
export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const generatedId = useId();
  const child = isValidElement(children)
    ? (children as ReactElement<{ id?: string }>)
    : null;
  const controlId = child?.props.id ?? generatedId;

  const control =
    child && child.props.id === undefined
      ? cloneElement(child, { id: controlId })
      : children;

  return (
    <div className={className}>
      <Label htmlFor={controlId}>{label}</Label>
      {control}
    </div>
  );
}
