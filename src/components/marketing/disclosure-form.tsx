"use client";

import * as React from "react";
import { useLocale } from "next-intl";

import { CopyButton } from "@/components/marketing/copy-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/field";
import {
  composeDisclosure,
  type DisclosurePhrases,
  type DisclosureTool,
} from "@/lib/disclosure";

/**
 * The form that writes an author's disclosure statement: the tools they used,
 * the other ones they name themselves, and the two texts to copy. It works in
 * the page alone.
 *
 * Nothing is ticked beforehand, because every tick is a claim the author makes
 * about their own manuscript. The words, the statement's sentences included,
 * come from the page's own text file, so a translation of the page is one file.
 */
type Labels = {
  readonly tools: string;
  readonly other: string;
  readonly otherExample: string;
  readonly statement: string;
  readonly coverLetter: string;
  /** What stands in the place of each text until a tool is chosen. */
  readonly empty: string;
  readonly copy: string;
  readonly copied: string;
};

type Tool = DisclosureTool & {
  /** One line under the name: how to recognise that this one was used. */
  readonly does: string;
};

export function DisclosureForm({
  tools,
  phrases,
  labels,
}: {
  readonly tools: readonly Tool[];
  readonly phrases: DisclosurePhrases;
  readonly labels: Labels;
}) {
  const locale = useLocale();
  const id = React.useId();
  const [chosen, setChosen] = React.useState<ReadonlySet<string>>(new Set());
  const [other, setOther] = React.useState("");

  const disclosure = composeDisclosure({
    tools: tools.filter((tool) => chosen.has(tool.name)),
    other,
    phrases,
    locale,
  });

  const toggle = (name: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(name);
    else next.delete(name);
    setChosen(next);
  };

  return (
    <div className="mt-6 flex flex-col gap-6 font-sans" data-testid="disclosure-form">
      <fieldset className="min-w-0">
        <legend className="font-semibold">{labels.tools}</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {tools.map(({ name, does }, index) => (
            <label
              key={name}
              htmlFor={`${id}-${String(index)}`}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-input bg-control-ground px-4 py-3 transition-colors hover:bg-control-ground-hover has-data-[state=checked]:bg-primary-soft has-data-[state=checked]:text-primary-soft-foreground"
            >
              <Checkbox
                id={`${id}-${String(index)}`}
                aria-describedby={`${id}-${String(index)}-does`}
                aria-labelledby={`${id}-${String(index)}-name`}
                className="mt-0.5"
                checked={chosen.has(name)}
                onCheckedChange={(on) => toggle(name, on === true)}
              />
              <span className="flex flex-col gap-0.5">
                <span
                  id={`${id}-${String(index)}-name`}
                  className="text-sm font-semibold"
                >
                  {name}
                </span>
                <span
                  id={`${id}-${String(index)}-does`}
                  className="text-sm text-muted-foreground"
                >
                  {does}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-other`} className="font-semibold">
          {labels.other}
        </label>
        <Input
          id={`${id}-other`}
          value={other}
          placeholder={labels.otherExample}
          onChange={(event) => setOther(event.target.value)}
        />
      </div>

      <Result
        title={labels.statement}
        text={disclosure?.statement}
        labels={labels}
        testId="disclosure-statement"
      />
      <Result
        title={labels.coverLetter}
        text={disclosure?.coverLetter}
        labels={labels}
        testId="disclosure-cover-letter"
      />
    </div>
  );
}

function Result({
  title,
  text,
  labels,
  testId,
}: {
  readonly title: string;
  readonly text: string | undefined;
  readonly labels: Labels;
  readonly testId: string;
}) {
  const id = React.useId();

  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card px-[1.15rem] py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={id} className="font-semibold">
          {title}
        </h3>
        {text === undefined ? null : (
          <CopyButton text={text} copy={labels.copy} copied={labels.copied} label={id} />
        )}
      </div>
      {text === undefined ? (
        <p className="text-muted-foreground">{labels.empty}</p>
      ) : (
        <p
          className="font-serif text-lg leading-[1.72] text-pretty wrap-anywhere"
          data-testid={testId}
        >
          {text}
        </p>
      )}
    </section>
  );
}
