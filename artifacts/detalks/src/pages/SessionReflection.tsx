import { MoodFace } from "@/components/MoodFace";
import { useState } from "react";
import { useLocation } from "wouter";
import { AnimatedPage } from "@/components/AnimatedPage";
import { ArrowLeft } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { MOODS } from "@/lib/content";
import { useDemoActive } from "@/lib/demo";

export default function SessionReflection({ id }: { id: string }) {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [mood, setMood] = useState<number | null>(null);
  const demo = useDemoActive();

  const saveMutation = useMutation({
    mutationFn: () =>
      api.endSession(id, {
        ...(mood ? { postMood: mood } : {}),
        ...(note.trim() ? { reflection: note.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      setLocation("/progress");
    },
  });

  return (
    <AnimatedPage className="flex flex-col h-full bg-background overflow-y-auto pb-8">
      <header className="px-6 pt-10 pb-6">
        <button aria-label="Back"
          onClick={() => setLocation("/progress")}
          className="p-2 -ml-2 mb-6 min-h-[44px] min-w-[44px] flex items-center"
        >
          <ArrowLeft className="w-5 h-5 text-foreground/70" strokeWidth={1.5} />
        </button>
        <p className="font-sans text-[11px] font-medium text-[#8C7B6A] uppercase tracking-[0.18em] mb-2">
          After the session
        </p>
        <h1 className="font-serif text-[28px] text-foreground font-normal leading-[1.25]">
          Take what you need from it.
        </h1>
      </header>

      <div className="px-6 space-y-8 flex-1">
        <section>
          <p className="font-sans text-[14px] font-medium text-foreground mb-3">
            What's one thing you want to remember?
          </p>
          <input
            aria-label="Session reflection"
            maxLength={1000}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="A thought, a feeling, a reminder…"
            className="w-full bg-card border border-border/60 rounded-[14px] px-4 py-4 font-sans text-[15px] text-foreground placeholder:text-[#8C7B6A] outline-none min-h-[56px]"
          />
        </section>

        <section>
          <p className="font-sans text-[14px] font-medium text-foreground mb-4">How are you feeling now?</p>
          <div className="flex justify-between">
            {MOODS.map((m) => (
              <div key={m.id} className="flex flex-col items-center">
                <button
                  onClick={() => setMood(mood === m.id ? null : m.id)}
                  className={`w-[52px] h-[52px] rounded-full flex items-center justify-center mb-2 transition-all duration-300 text-[24px] leading-none active:scale-95 ${
                    mood === m.id ? "bg-foreground/[0.06] ring-1 ring-foreground/30 scale-105" : "bg-foreground/[0.025]"
                  }`}
                  aria-label={m.label}
                >
                  <MoodFace mood={m.id} />
                </button>
                <span className={`font-sans text-[11px] ${mood === m.id ? "text-foreground" : "text-[#8C7B6A]"}`}>
                  {m.label}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="px-6 pt-8 flex flex-col gap-3">
        {saveMutation.isError && <p role="alert" className="text-[14px] text-destructive">Could not save. Your reflection is still here. Try again.</p>}
        <button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="w-full bg-foreground text-background disabled:opacity-40 font-sans text-[14px] font-medium py-4 rounded-[14px] min-h-[52px]"
        >
          {demo ? "Save for this session" : "Save to my journey"}
        </button>
        {demo && (
          <p className="font-sans text-[11px] text-center text-[#6B5F4E] leading-snug">
            Demo: this reflection is kept only until you leave the demo.
          </p>
        )}
        <button
          onClick={() => setLocation("/progress")}
          className="w-full text-[#8C7B6A] font-sans text-[14px] py-3 min-h-[44px]"
        >
          Skip
        </button>
      </div>
    </AnimatedPage>
  );
}
