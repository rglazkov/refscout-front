"use client";

import type * as React from "react";
import { useTranslations } from "next-intl";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type ModuleId } from "@/lib/domain";

/**
 * One check's settings. The name of the check sits on the panel's own border,
 * so the eye finds the section it wants without reading the switches inside it.
 */
export function Section({
  module,
  children,
}: {
  readonly module: ModuleId;
  readonly children: React.ReactNode;
}) {
  const checkName = useTranslations("capabilities");
  return (
    <fieldset
      className="min-w-0 rounded-lg border bg-card px-3 pt-2 pb-3 shadow-[var(--elevation-xs)]"
      data-testid={`settings-${module}`}
    >
      <legend className="px-1.5 text-2xs font-semibold tracking-[0.08em] text-primary uppercase">
        {checkName(module)}
      </legend>
      <div className="space-y-2">{children}</div>
    </fieldset>
  );
}

/**
 * One choice out of a list, on a card. The label is beside the control rather
 * than wrapped around it, because the list is a listbox the control opens and
 * not a field the label can point into.
 */
export function Choice({
  id,
  label,
  value,
  onValueChange,
  options,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}) {
  return (
    <div className="text-sm">
      <label htmlFor={id} className="block">
        {label}
      </label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id} surface="card" size="sm" className="mt-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
