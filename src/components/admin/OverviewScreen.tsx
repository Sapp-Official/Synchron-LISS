"use client";

import { Check, Copy } from "lucide-react";
import type { ReactNode } from "react";
import { useClock24 } from "@/lib/client/app";
import { overview, useResource } from "@/lib/client/admin/data";
import { school, useSchoolDraft, useUnsaved } from "@/lib/client/admin/draft";
import { mattersFor, verdict, type Matter } from "@/lib/client/admin/health";
import { weekNow } from "@/lib/client/admin/school";
import { nowMs, useMinute, useToday } from "@/lib/client/clock";
import { longDate, sayTime } from "@/lib/client/format";
import { sayYears, termName } from "@/lib/timetable/changes";
import { supportedYears } from "@/lib/timetable/engine";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { PageHeader, Skeleton } from "../ui/Page";
import { toast } from "../ui/Toast";
import { Fortnight } from "./Fortnight";
import { Loaded } from "./Loaded";

const MatterRow = ({ matter: { tone, text, action } }: { matter: Matter }) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-3.5 first:border-t sm:gap-x-6">
    <p className="flex min-w-0 flex-[1_1_11rem] gap-3 text-pretty">
      <span aria-hidden className={cx("mt-[0.4375rem] size-2 shrink-0 rounded-full", { danger: "bg-danger", warn: "bg-warn", info: "bg-accent" }[tone])} />
      <span className="min-w-0">{tone === "danger" && <span className="sr-only">Urgent: </span>}{text}</span>
    </p>
    {action && <Button size="sm" href={action.href}>{action.label}</Button>}
  </li>
);

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-6 border-b border-line py-2.5 last:border-0">
    <dt className="text-fg-2">{label}</dt>
    <dd className="text-right font-medium tabular-nums">{children}</dd>
  </div>
);

type Step = { done: boolean; text: string; href?: string; action?: string };

/** Before anyone has joined, what's worth doing is getting ready for them. */
const GettingReady = ({ steps }: { steps: Step[] }) => {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast("Link copied");
    } catch {
      toast(window.location.origin);
    }
  };
  return (
    <section aria-label="Before you share it" className="max-w-[40rem]">
      <ul>
        {steps.map(({ done, text, href, action }) => (
          <li key={text} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-3.5 first:border-t sm:gap-x-6">
            <p className={cx("flex min-w-0 flex-[1_1_11rem] gap-3 text-pretty", done && "text-fg-2")}>
              <span aria-hidden className={cx("mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full border-[1.5px]", done ? "border-ok text-ok" : "border-edge")}>{done && <Check size={11} strokeWidth={3} />}</span>
              <span className="min-w-0"><span className="sr-only">{done ? "Done: " : "To do: "}</span>{text}</span>
            </p>
            {href && action && <Button size="sm" variant={done ? "ghost" : "secondary"} href={href}>{action}</Button>}
          </li>
        ))}
        <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5 sm:gap-x-6">
          <p className="flex min-w-0 flex-[1_1_11rem] gap-3 text-pretty">
            <span aria-hidden className="mt-0.5 size-4.5 shrink-0 rounded-full border-[1.5px] border-edge" />
            <span className="sr-only">To do: </span>
            Share the link. This page fills in as people join.
          </p>
          <Button size="sm" variant="primary" icon={<Copy size={14} />} onClick={() => void copy()}>Copy link</Button>
        </li>
      </ul>
    </section>
  );
};

const useOverview = () => {
  const numbers = useResource(overview);
  const bells = useSchoolDraft();
  const retry = () => void Promise.all([overview.refresh(), school.refresh()]);
  return { numbers, bells, retry };
};

const Contents = () => {
  const { numbers: { data }, bells: { value } } = useOverview();
  const today = useToday();
  const unsaved = useUnsaved();
  const clock24 = useClock24();
  const minute = useMinute();
  if (!data || !value) return null;
  const { saved, usage } = value;
  const matters = mattersFor({ overview: data, school: saved, usage, imports: [], now: nowMs(), today });
  if (unsaved) matters.push({ id: "unsaved", tone: "info", text: "You’ve changed the bells and dates but haven’t saved them, so students don’t have them yet.", action: { label: "Go to them", href: "/admin/bells" } });
  const { users } = data;
  const open = supportedYears(saved);
  const week = weekNow(saved, today);
  const quiet = users.total <= 1;
  const when = `${longDate(today)}, ${sayTime(minute, clock24)}`;

  if (quiet) {
    const steps: Step[] = [
      { done: open.length > 0, text: open.length ? `${sayYears(open)} ${open.length === 1 ? "has its" : "have their"} bells, so ${open.length === 1 ? "that year" : "those years"} can sign up.` : "Add bells for a year group, so it can sign up.", href: "/admin/bells", action: open.length ? "Check them" : "Add bells" },
      { done: week?.checked ?? false, text: week ? (week.checked ? `The A and B weeks are checked for ${termName(week.term)}.` : `${week.current ? "This week is" : `${termName(week.term)} starts on`} week ${week.letter}. That’s a guess, so check it with school.`) : "Add the next term’s dates.", href: "/admin/bells", action: "Check it" },
      { done: data.working.email, text: data.working.email ? "Emails are going out, so people can confirm their address." : "Emails aren’t going out, and nobody can sign up without one. Check Resend." },
      { done: data.working.importing, text: data.working.importing ? "School timetable sync is available." : "School timetable sync is not configured. Students can still add classes by hand.", href: "/admin/settings", action: "Settings" },
    ];
    return (
      <>
        <PageHeader className="mb-7 max-md:mb-5" title="Nobody’s here yet" subtitle="A few things to check before you tell people" />
        <GettingReady steps={steps} />
      </>
    );
  }

  return (
    <>
      <PageHeader className="mb-7 max-md:mb-5" title={verdict(matters)} subtitle={when} />
      {matters.length > 0 && <ul className="mb-10 max-w-[46rem] max-md:mb-8">{matters.map((m) => <MatterRow key={m.id} matter={m} />)}</ul>}
      <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Fortnight days={data.daily} />
        <section aria-label="In all">
          <h2 className="flex min-h-8 items-center text-lead font-semibold">In all</h2>
          <dl>
            <Fact label="People">{users.total}</Fact>
            <Fact label="With a timetable">{users.withTimetable}</Fact>
            <Fact label="Joined this week">{users.newThisWeek}</Fact>
          </dl>
        </section>
      </div>
    </>
  );
};

const OverviewSkeleton = () => (
  <>
    <div className="mb-7 max-md:mb-5"><Skeleton className="h-10 w-72 max-w-full max-md:h-9" /><Skeleton className="mt-1 h-5.5 w-52" /></div>
    <div className="mb-10 grid max-w-[46rem] gap-px"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem]"><Skeleton className="h-72" /><Skeleton className="h-56" /></div>
  </>
);

/** Is anything wrong, then how it's going. The title is the answer. */
export const OverviewScreen = () => {
  const { numbers, runs, bells, retry } = useOverview();
  return <Loaded parts={[numbers, runs, bells]} retry={retry} skeleton={<OverviewSkeleton />}><Contents /></Loaded>;
};

