"use client";

import { signInWithPopup } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { auth, googleProvider } from "@/lib/firebase/client";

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
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">Gym Tracker</h1>
        <p className="mt-2 text-sm text-gray-500">
          Log sets, track progress, and speak your workouts instead of typing them.
        </p>
      </div>
      <button
        onClick={handleSignIn}
        disabled={signingIn}
        className="rounded-full bg-black px-6 py-3 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {signingIn ? "Signing in…" : "Sign in with Google"}
      </button>
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  );
}
