import type { Metadata } from "next";
import { Suspense } from "react";
import { Ready } from "@/components/app/Ready";
import { ImportScreen } from "@/components/import/ImportScreen";
import { Loader } from "@/components/ui/Loader";

export const metadata: Metadata = { title: "Add your timetable" };

export default function ImportPage() {
  return (
    <Suspense fallback={<Loader />}>
      <Ready fallback={<Loader />}><ImportScreen /></Ready>
    </Suspense>
  );
}
