"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { next, sendOtp, signInWithGoogle, signInWithOtp, signInWithPasskey } from "./actions";
import { useRing } from "./AuthShell";
import { useAuthOptions, useForwardSignedIn, useQuery } from "./hooks";
import { explain, explainGoogle } from "./messages";
import { Field, FormNote, GoogleMark, Step, SubmitButton } from "./parts";
import { useAuthForm } from "./use-auth-form";

const EMAIL_FIELDS = ["email"] as const;
const CODE_FIELDS = ["otp"] as const;

export const SignIn = ({ google }: { google: boolean }) => {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  useForwardSignedIn({ again: sentTo !== null });

  if (sentTo) {
    return (
      <VerifyCodeForm
        email={sentTo}
        onBack={() => { setEmail(sentTo); setSentTo(null); }}
      />
    );
  }
  return <SignInForm google={google} email={email} onSent={setSentTo} />;
};

const SignInForm = ({ google, email, onSent }: { google: boolean; email: string; onSent: (email: string) => void }) => {
  const router = useRouter();
  const ring = useRing();
  const query = useQuery();
  const options = useAuthOptions(google);
  const [tried, setTried] = useState(false);
  const { formProps, noteRef, errors, note, busy, run, onSubmit } = useAuthForm(EMAIL_FIELDS, { signingIn: true });
  const [withGoogle, setWithGoogle] = useState(false);
  const [withPasskey, setWithPasskey] = useState(false);
  const params = new URLSearchParams(query);
  const googleError = tried ? null : params.get("error");

  const send = onSubmit(async ({ email }) => {
    setTried(true);
    const problem = await sendOtp(email);
    if (problem) return problem;
    onSent(email);
  });

  const passkey = () => {
    setWithPasskey(true);
    setTried(true);
    run(async () => {
      const { problem } = await signInWithPasskey();
      if (problem) return explain(problem, navigator.onLine);
      ring({ busy: false, done: true });
      router.replace(next());
    }).finally(() => setWithPasskey(false));
  };

  return (
    <Step
      title="Continue with email."
      lead="Enter your email and we’ll send you a 6-digit code to sign in or create an account."
    >
      <form {...formProps} onSubmit={send} className="auth-form">
        <Field
          name="email" label="Email" type="email" inputMode="email" autoComplete="username webauthn" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          defaultValue={email} error={errors.email?.text}
        />
        <div className="auth-actions">
          <SubmitButton busy={busy && !withGoogle && !withPasskey}>Send code</SubmitButton>
          {options.google && (
            <SubmitButton type="button" quiet busy={busy && withGoogle} onClick={() => { setWithGoogle(true); setTried(true); run(signInWithGoogle).finally(() => setWithGoogle(false)); }}>
              <GoogleMark /> Continue with Google
            </SubmitButton>
          )}
          <SubmitButton type="button" quiet busy={busy && withPasskey} onClick={passkey}>
            Sign in with passkey
          </SubmitButton>
        </div>
        <FormNote noteRef={noteRef}>{note?.text ?? (googleError && explainGoogle(googleError).text)}</FormNote>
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
