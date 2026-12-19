"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { cn } from "@/lib/utils";

/** What DateField and TimeField share: the field box that opens a panel, and the value behind it. */
export type PickerProps = {
  id?: string;
  /** With a name the value goes into the form (FormData), like a native input. */
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Called when the user leaves the field, not when the panel opens. */
  onBlur?: () => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<HTMLButtonElement>;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
  "aria-describedby"?: string;
};

export function usePickerValue({ value, defaultValue = "", onValueChange }: PickerProps) {
  const [own, setOwn] = React.useState(defaultValue);
  const set = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };
  return [value ?? own, set] as const;
}

export function PickerShell({
  field,
  value,
  text,
  placeholder,
  icon,
  panelLabel,
  open,
  onOpenChange,
  onOpenFocus,
  children,
}: {
  field: PickerProps;
  value: string;
  /** The value as the user reads it */
  text: string;
  placeholder: string;
  icon: React.ReactNode;
  panelLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenFocus: (panel: HTMLElement) => void;
  children: React.ReactNode;
}) {
  const { id, name, required, disabled, className, ref, onBlur } = field;
  const auto = React.useId();
  const valueId = `${id ?? auto}-value`;
  const button = React.useRef<HTMLButtonElement | null>(null);
  const panel = React.useRef<HTMLDivElement>(null);
  const openRef = React.useRef(open);
  openRef.current = open;

  return (
    <Popover.Root
      modal
      open={open}
      onOpenChange={(next) => {
        openRef.current = next;
        onOpenChange(next);
      }}
    >
      <div className={cn("@container relative w-full min-w-0", className)}>
        <Popover.Trigger asChild>
          {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props */}
          <button
            type="button"
            id={id}
            disabled={disabled}
            ref={(node) => {
              button.current = node;
              if (typeof ref === "function") ref(node);
              else if (ref) ref.current = node;
            }}
            data-slot="input"
            // not an ARIA state of a button, but the styles and the forms' "focus the first mistake" look for it
            aria-invalid={field["aria-invalid"]}
            aria-describedby={[valueId, field["aria-describedby"]].filter(Boolean).join(" ")}
            onBlur={() => {
              if (!openRef.current) onBlur?.();
            }}
            className="flex h-12 w-full items-center justify-between gap-1.5 rounded-md border border-input bg-card px-3 text-left text-body text-foreground tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-[1.5px] aria-invalid:border-primary"
          >
            <span id={valueId} className={cn("truncate", !text && "text-subtle-foreground")}>
              {text || placeholder}
            </span>
            <span aria-hidden className="shrink-0 text-muted-foreground @max-[10rem]:hidden [&_svg]:size-[18px]">
              {icon}
            </span>
          </button>
        </Popover.Trigger>
        {name || required ? (
          // carries the value into FormData, and keeps the browser's own "please fill in" check for `required`
          <input
            tabIndex={-1}
            aria-hidden
            name={name}
            value={value}
            required={required}
            disabled={disabled}
            onChange={() => {}}
            onFocus={() => button.current?.focus()}
            className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
          />
        ) : null}
      </div>
      <Popover.Portal>
        <Popover.Content
          ref={panel}
          aria-label={panelLabel}
          align="start"
          sideOffset={6}
          collisionPadding={8}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (panel.current) onOpenFocus(panel.current);
          }}
          className="z-50 max-h-(--radix-popover-content-available-height) overflow-y-auto rounded-lg border bg-popover p-3 text-popover-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Arrow keys inside a group of buttons marked `data-option`, so Tab does not walk through every day or minute. */
export function moveFocus(e: React.KeyboardEvent<HTMLElement>, columns: number) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.key];
  if (!step) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-option]")];
  const next = all[all.indexOf(document.activeElement as HTMLButtonElement) + step];
  if (!next || next.disabled) return;
  e.preventDefault();
  next.focus();
}
