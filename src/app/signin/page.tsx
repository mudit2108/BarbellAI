"use client";

import { signInWithPopup } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { BarbellIcon, MicIcon, ShieldIcon, TrendIcon, VideoIcon } from "@/components/ui/icons";
import { useAuth } from "@/lib/auth/AuthProvider";
import { auth, googleProvider } from "@/lib/firebase/client";

const FEATURES = [
  {
    Icon: MicIcon,
    title: "Say your sets",
    mobile: "Say “bench 3 sets of 8 at 60 kg”",
    desktop: "“Bench press 3 sets of 8 at 60 kilos.”",
  },
  {
    Icon: TrendIcon,
    title: "Track progress",
    mobile: "Top sets, volume and estimated 1RM",
    desktop: "Top sets, volume, estimated 1RM and bodyweight.",
  },
  {
    Icon: VideoIcon,
    title: "Check your form",
    mobile: "Every rep scored from a phone video",
    desktop: "Film a set, get a score and fixes for each rep.",
  },
];

export default function SignInPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/log");
    }
  }, [loading, user, router]);

  async function handleSignIn() {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setError("Sign-in failed. Please try again.");
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col px-6 pt-3 pb-8 lg:flex-row lg:p-0">
      {/* Hero: centred column on mobile, sunken left panel on desktop. */}
      <section className="flex flex-1 flex-col justify-center gap-7 lg:basis-[520px] lg:justify-start lg:gap-10 lg:border-r lg:border-line lg:bg-canvas-sunken lg:px-16 lg:py-14">
        <div className="hidden items-center gap-3 lg:flex">
          <span className="flex size-10 items-center justify-center rounded-field bg-accent text-accent-ink">
            <BarbellIcon size={24} strokeWidth={2.2} />
          </span>
          <span className="font-display text-[26px] font-bold tracking-[0.8px] uppercase">BarbellAI</span>
        </div>
        <div className="hidden flex-1 lg:block" />

        <span className="flex size-[72px] items-center justify-center rounded-[22px] bg-accent text-accent-ink lg:hidden">
          <BarbellIcon size={40} strokeWidth={2.2} />
        </span>

        <div className="flex max-w-[560px] flex-col gap-3 lg:gap-5">
          <h1 className="font-display text-[56px] leading-[52px] font-bold tracking-[0.5px] uppercase lg:text-[64px] lg:leading-[64px] lg:tracking-normal">
            <span className="lg:hidden">BarbellAI</span>
            <span className="hidden lg:inline">
              Log every set.
              <br />
              <span className="text-accent-bright">See every rep.</span>
            </span>
          </h1>
          <p className="text-[17px] leading-[25px] text-fg-3 lg:text-lg lg:leading-7">
            <span className="lg:hidden">Log sets by voice, track your progress, and check your form on video.</span>
            <span className="hidden lg:inline">
              Track workouts by tapping or by voice, follow your progress, and film a set to get each rep scored —
              analysed on your own device.
            </span>
          </p>
        </div>

        <ul className="flex flex-col gap-3.5 lg:grid lg:max-w-[720px] lg:grid-cols-3 lg:gap-4">
          {FEATURES.map(({ Icon, title, mobile, desktop }) => (
            <li
              key={title}
              className="flex items-center gap-3 text-[15px] lg:flex-col lg:items-start lg:gap-2.5 lg:rounded-card lg:border lg:border-line lg:bg-surface lg:p-4"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-field border border-line bg-surface text-accent-bright lg:size-auto lg:border-0 lg:bg-transparent">
                <Icon size={18} />
              </span>
              <span className="lg:hidden">{mobile}</span>
              <span className="hidden font-semibold lg:block">{title}</span>
              <span className="hidden text-[13px] leading-[19px] text-muted lg:block">{desktop}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Sign-in: pinned to the bottom on mobile, a centred card on desktop. */}
      <section className="flex flex-col lg:flex-1 lg:basis-[440px] lg:items-center lg:justify-center lg:px-10 lg:py-14">
        <div className="flex w-full flex-col gap-3.5 lg:max-w-[400px] lg:gap-6 lg:rounded-[20px] lg:border lg:border-line lg:bg-surface lg:px-8 lg:py-10">
          <div className="hidden flex-col gap-2 lg:flex">
            <h2 className="font-display text-[32px] font-bold uppercase">Welcome</h2>
            <p className="text-[15px] leading-[22px] text-fg-3">
              Sign in to sync your workouts across your phone and computer.
            </p>
          </div>
          <Button variant="light" size="lg" block onClick={handleSignIn} disabled={signingIn} className="h-14 lg:h-[52px]">
            <span
              aria-hidden="true"
              className="flex size-6 items-center justify-center rounded-full border-2 border-canvas text-[13px] font-bold"
            >
              G
            </span>
            {signingIn ? "Signing in…" : "Sign in with Google"}
          </Button>
          {error && (
            <p role="alert" className="text-center text-sm text-pink lg:text-left">
              {error}
            </p>
          )}
          <p className="flex justify-center gap-2 text-center text-xs leading-[18px] text-muted lg:justify-start lg:text-left lg:text-[13px] lg:leading-[19px]">
            <ShieldIcon size={16} className="mt-px hidden shrink-0 lg:block" />
            Your workouts are private to your account. Form-check videos are analysed on your device and never
            uploaded.
          </p>
        </div>
      </section>
    </div>
  );
}
