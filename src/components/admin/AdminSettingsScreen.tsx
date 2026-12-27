"use client";

import type { AdminSettings } from "@/lib/api/contract";
import { api } from "@/lib/client/api";
import { store } from "@/lib/client/app";
import { asApiError, audit, noteRefusal, overview, settings, useResource } from "@/lib/client/admin/data";
import { Button } from "../ui/Button";
import { Switch } from "../ui/Choices";
import { confirm } from "../ui/Confirm";
import { PageHeader, Row, Section } from "../ui/Page";
import { toast } from "../ui/Toast";
import { Loaded } from "./Loaded";

const save = async (patch: Partial<AdminSettings>, said: string) => {
  const before = settings.get().data;
  settings.put((now) => ({ ...now, ...patch }));
  try {
    const { settings: latest } = await api.admin.settings();
    const { settings: saved } = await api.admin.putSettings({ ...latest, ...patch });
    settings.put(() => saved);
    void overview.refresh(); void audit.refresh(); void store.refresh(); toast(said);
  } catch (failure) {
    if (before) settings.put(() => before);
    noteRefusal(failure); toast(asApiError(failure).message, { tone: "danger" });
  }
};

const Contents = () => {
  const { data } = useResource(settings);
  if (!data) return null;
  const change = async (on: boolean) => {
    if (!on && !(await confirm({ title: "Close sign-ups?", body: "Nobody new can make an account until you open them again. Existing accounts can still sign in.", action: "Close sign-ups", danger: true }))) return;
    await save({ signupsEnabled: on }, on ? "Sign-ups are open" : "Sign-ups are closed");
  };
  return <Section title="Joining">
    <Row label="Sign-ups" hint={data.signupsEnabled ? "Open. Anyone in a supported year can make an account." : "Closed. People with an account can still sign in."}>
      <Switch label="Sign-ups" checked={data.signupsEnabled} onChange={(on) => void change(on)} />
    </Row>
    <Row label="Admins" hint="Who can see these pages. You can make someone an admin from their name in People."><Button size="sm" href="/admin/people?show=admins">See who</Button></Row>
    <Row label="Timetable sync" hint="LISS credentials are set in the deployment environment. Provider pushes are accepted at /api/liss." />
  </Section>;
};

export const AdminSettingsScreen = () => <div className="max-w-[56rem]"><PageHeader title="Settings" subtitle="How Synchron is run." /><Loaded parts={[useResource(settings)]} retry={() => void settings.refresh()} skeleton={<div className="h-44 max-w-2xl animate-pulse rounded-xl bg-wash" />}><Contents /></Loaded></div>;
