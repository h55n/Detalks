import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { demoRemainingMs, endDemo } from "@/lib/demo";

/**
 * The demo's always-visible marker. It is not dismissible and it sits above
 * every screen, so no one can mistake a demo session for a real one or for
 * their own account. It also owns the reset: when the clock runs out the
 * session ends and the visitor lands back on the splash screen.
 */
export function DemoBar() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [remaining, setRemaining] = useState(demoRemainingMs());

  useEffect(() => {
    const id = setInterval(() => setRemaining(demoRemainingMs()), 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (remaining > 0) return;
    endDemo();
    queryClient.clear();
    setLocation("/splash");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  const exit = () => {
    endDemo();
    queryClient.clear();
    setLocation("/splash");
  };

  const minutes = Math.max(1, Math.ceil(remaining / 60000));

  return (
    <div className="relative z-[60] flex-shrink-0 border-b border-[#D9C9A6] bg-[#F2E9CE] px-4 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#1C2C1B] px-2 py-[3px] font-sans text-[9px] font-semibold uppercase tracking-[0.16em] text-[#F4C51A]">
            Demo
          </span>
          <span className="font-sans text-[12px] font-medium leading-tight text-[#3D362B]">
            Nothing here is saved
          </span>
        </div>
        <button
          type="button"
          onClick={exit}
          className="min-h-[32px] rounded-full border border-[#1C2C1B]/25 px-3 font-sans text-[11px] font-medium text-[#1C2C1B]"
        >
          Exit demo
        </button>
      </div>
      <p className="mt-[3px] font-sans text-[10px] leading-tight text-[#6B5F4E]">
        Example content, not real members. Clears on refresh or in {minutes} min.
      </p>
    </div>
  );
}
