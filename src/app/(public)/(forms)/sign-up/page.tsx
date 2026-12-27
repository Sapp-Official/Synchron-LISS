import type { Metadata } from "next";
import { googleIsSetUp } from "@/components/auth/google";
import { SignUp } from "@/components/auth/SignUp";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Make a Synchron account, then add your timetable by hand or through your school’s LISS sync.",
  alternates: { canonical: "/sign-up" },
};

export default function SignUpPage() {
  return <SignUp google={googleIsSetUp()} />;
}
