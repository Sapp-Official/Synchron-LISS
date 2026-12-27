"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { next, sendOtp, signInWithGoogle, signInWithOtp } from "./actions";
import { useRing } from "./AuthShell";
import { fetchAuthOptions, useAuthOptions, useForwardSignedIn, useQuery } from "./hooks";
import { explain, signupsAreClosed } from "./messages";
import { withNext } from "./next-path";
import { ButtonLink, Field, FormNote, GoogleMark, Step, SubmitButton } from "./parts";
import { useAuthForm } from "./use-auth-form";

const EMAIL_FIELDS = ["email"] as const;
const CODE_FIELDS = ["otp"] as const;

export const SignUp = ({ google }: { google: boolean }) => {
  const query = useQuery();
  const options = useAuthOptions(google);
  const [closed, setClosed] = useState(false);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  useForwardSignedIn({ again: sentTo !== null });
  const signInHref = withNext("/sign-in", query);

  if (sentTo) {
    return (
      <VerifyCodeForm
        email={sentTo}
        onBack={() => { setEmail(sentTo); setSentTo(null); }}
      />
    );
  }
  if (closed || !options.signups) {
    return (
      <Step title="Sign-ups are closed." lead="No one can make an account right now. If you already have one, you can still sign in." focus={closed}>
        <div className="auth-actions"><ButtonLink href={signInHref}>Sign in</ButtonLink></div>
      </Step>
    );
  }
  return (
    <SignUpForm
      google={options.google} email={email} signInHref={signInHref}
      onSent={setSentTo}
      onClosed={() => setClosed(true)}
    />
  );
};

type FormProps = { google: boolean; email: string; signInHref: string; onSent: (email: string) => void; onClosed: () => void };

const SignUpForm = ({ google, email, signInHref, onSent, onClosed }: FormProps) => {
  const { formProps, noteRef, errors, note, busy, run, onSubmit } = useAuthForm(EMAIL_FIELDS);
  const [withGoogle, setWithGoogle] = useState(false);

  const send = onSubmit(async ({ email }) => {
    if ((await fetchAuthOptions())?.signups === false) return void onClosed();
    const problem = await sendOtp(email);
    if (!problem) return void onSent(email);
    if (problem.text === signupsAreClosed({ code: "SIGNUPS_CLOSED", status: 403, retryAfter: 0 })) return void onClosed();
    return problem;
  });

  return (
    <Step title="Create your account." lead={<>Enter your email and we’ll send a 6-digit code. Already have one? <Link href={signInHref}>Sign in</Link></>}>
      <form {...formProps} onSubmit={send} className="auth-form">
        <Field
          name="email" label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          defaultValue={email} error={errors.email?.text}
        />
        <div className="auth-actions">
          <SubmitButton busy={busy && !withGoogle}>Send code</SubmitButton>
          {google && (
            <SubmitButton type="button" quiet busy={busy && withGoogle} onClick={() => { setWithGoogle(true); run(signInWithGoogle).finally(() => setWithGoogle(false)); }}>
              <GoogleMark /> Continue with Google
            </SubmitButton>
          )}
        </div>
        <FormNote noteRef={noteRef}>{note?.text}</FormNote>
      </form>
    </Step>
  );
};

const VerifyCodeForm = ({ email, onBack }: { email: string; onBack: () => void }) => {
  const router = useRouter();
  const ring = useRing();
  const { formProps, noteRef, errors, note, busy, run, onSubmit } = useAuthForm(CODE_FIELDS, { signingIn: true });
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  const verify = onSubmit(async ({ otp }) => {
    const { problem } = await signInWithOtp({ email, otp: otp.trim() });
    if (problem) return explain(problem, navigator.onLine);
    ring({ busy: false, done: true });
    router.replace(next());
  });

  const resend = () => {
    setResending(true);
    setResent(false);
    run(async () => {
      const problem = await sendOtp(email);
      if (!problem) setResent(true);
      return problem;
    }).finally(() => setResending(false));
  };

  return (
    <Step
      title="Check your email."
      lead={<>Enter the 6-digit code we sent to <strong>{email}</strong>.</>}
    >
      <form {...formProps} onSubmit={verify} className="auth-form">
        <Field
          name="otp" label="Code" type="text" inputMode="numeric" autoComplete="one-time-code" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          maxLength={6} error={errors.otp?.text}
        />
        <div className="auth-actions">
          <SubmitButton busy={busy && !resending}>Verify and continue</SubmitButton>
          <SubmitButton type="button" quiet busy={resending} onClick={resend}>Send a new code</SubmitButton>
        </div>
        <p className="auth-small">
          {resent ? "Sent a new code. " : null}
          <button type="button" className="auth-link" onClick={onBack}>Use a different email</button>
        </p>
        <FormNote noteRef={noteRef}>{note?.text}</FormNote>
      </form>
    </Step>
  );
};
