import React, { useState } from "react";
import { CircleAlert, Mail, Send } from "lucide-react";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { ServerError } from "@/components/auth/ServerError";

interface Props {
  serverError?: string | null;
  initialEmail?: string;
}

export default function SignInForm({ serverError, initialEmail = "" }: Props) {
  const [email, setEmail] = useState(initialEmail);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; terms?: string }>({});

  function validate() {
    const next: typeof errors = {};
    if (!email.trim()) {
      next.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = "Enter a valid email address";
    }
    if (!termsAccepted) {
      next.terms = "You must accept the terms of service";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function clearError(field: keyof typeof errors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    if (!validate()) {
      e.preventDefault();
    }
  }

  return (
    <form method="POST" action="/api/auth/signin" className="space-y-4" onSubmit={handleSubmit} noValidate>
      <FormField
        id="email"
        type="email"
        label="Email"
        value={email}
        onChange={(v) => {
          setEmail(v);
          clearError("email");
        }}
        placeholder="you@example.com"
        error={errors.email}
        icon={<Mail className="size-4" />}
      />

      <div>
        <label className="flex items-start gap-3 text-sm text-blue-100/80">
          <input
            id="terms"
            name="terms"
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => {
              setTermsAccepted(e.target.checked);
              clearError("terms");
            }}
            className="mt-0.5 size-4 shrink-0 rounded border-white/20 bg-white/10 text-purple-500 focus:ring-2 focus:ring-purple-400 focus:ring-offset-0"
          />
          <span>
            I agree to the{" "}
            <a href="/terms" className="text-purple-300 hover:underline" target="_blank" rel="noopener noreferrer">
              Terms of Service
            </a>
          </span>
        </label>
        {errors.terms ? (
          <p className="mt-1 flex items-center gap-1 text-xs text-red-300">
            <CircleAlert className="size-3" />
            {errors.terms}
          </p>
        ) : null}
      </div>

      <ServerError message={serverError} />

      <SubmitButton pendingText="Sending magic link..." icon={<Send className="size-4" />}>
        Send magic link
      </SubmitButton>
    </form>
  );
}
