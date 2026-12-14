import { useState } from "react";
import { useLocation } from "wouter";
import { AnimatedPage } from "@/components/AnimatedPage";
import { ArrowLeft, ArrowUp, Heart } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAppContext } from "@/context/AppContext";
import { circleName, timeAgo } from "@/lib/content";
import { CareCard } from "@/components/CareCard";
import { useDemoActive } from "@/lib/demo";

export default function CommunityCircle({ id }: { id: string }) {
  const [, setLocation] = useLocation();
  const { user } = useAppContext();
  const queryClient = useQueryClient();
  const [inputValue, setInputValue] = useState("");
  const demo = useDemoActive();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["circle", id],
    queryFn: () => api.circlePosts(id),
  });

  const postMutation = useMutation({
    mutationFn: (content: string) => api.createCirclePost(id, content),
    onSuccess: () => {
      setInputValue("");
      queryClient.invalidateQueries({ queryKey: ["circle", id] });
      queryClient.invalidateQueries({ queryKey: ["circles"] });
    },
  });

  const likeMutation = useMutation({
    mutationFn: (postId: string) => api.toggleLike(postId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["circle", id] }),
  });

  const posts = data?.posts ?? [];

  const share = () => {
    const content = inputValue.trim();
    if (!content || postMutation.isPending) return;
    postMutation.mutate(content);
  };

  return (
    <AnimatedPage className="flex flex-col h-full bg-background">
      <header className="px-6 pt-10 pb-4">
        <button aria-label="Back"
          onClick={() => setLocation("/talk")}
          className="p-2 -ml-2 mb-4 min-h-[44px] min-w-[44px] flex items-center"
        >
          <ArrowLeft className="w-5 h-5 text-foreground/70" strokeWidth={1.5} />
        </button>
        <div className="flex items-start justify-between">
          <div>
            <p className="font-sans text-[11px] font-medium text-[#8C7B6A] uppercase tracking-[0.18em] mb-1">
              Circle
            </p>
            <h1 className="font-serif text-[26px] text-foreground font-normal leading-[1.20]">
              {circleName(id)}
            </h1>
            <p className="font-sans text-[12px] text-[#8C7B6A] mt-1">
              {demo ? `${posts.length} posts · demo only` : `${posts.length} voices · Anonymous`}
            </p>
          </div>
          <div className="mt-2 text-right">
            <p className="font-sans text-[11px] text-[#8C7B6A]">Your alias</p>
            <p className="font-sans text-[12px] font-medium text-foreground">{user?.alias}</p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 pb-32 space-y-4">
        {demo && (
          <div className="rounded-[18px] border border-[#D9C9A6] bg-[#F2E9CE]/70 p-4">
            <p className="font-sans text-[12px] font-medium text-[#3D362B] mb-1">This circle is a demo</p>
            <p className="font-sans text-[12px] leading-relaxed text-[#5A5040]">
              The posts below are examples we wrote to show the format. No student wrote them. Anything you post
              stays in this browser session and nobody else sees it.
            </p>
          </div>
        )}
        {isLoading && <p role="status">Loading circle...</p>}
        {isError && <div role="alert"><p>Could not load this circle.</p><button onClick={() => refetch()} className="min-h-[44px] underline">Try again</button></div>}
        {!isLoading && !isError && posts.length === 0 && (
          <p className="font-sans text-[14px] text-[#8C7B6A] italic pt-4">
            Nobody has spoken here yet. The first voice is often the bravest.
          </p>
        )}
        {posts.map((post) => (
          <div
            key={post.id}
            className="bg-card rounded-[20px] p-5 border border-border/60"
            style={{ boxShadow: "rgba(100,70,30,0.05) 0px 4px 16px" }}
          >
            <div className="flex justify-between items-center mb-3">
              <span className="flex items-center gap-2">
                <span className="font-sans text-[13px] font-medium text-foreground/70">{post.alias}</span>
                {post.demoExample && (
                  <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 font-sans text-[10px] uppercase tracking-[0.12em] text-[#6B5F4E]">
                    Example
                  </span>
                )}
              </span>
              <span className="font-sans text-[12px] text-[#8C7B6A]">
                {post.demoExample ? "sample" : timeAgo(post.createdAt)}
              </span>
            </div>
            <p className="font-sans text-[15px] text-foreground leading-[1.70] mb-4">
              "{post.content}"
            </p>
            <button
              disabled={!user?.emailVerified || likeMutation.isPending}
              aria-label={post.likedByMe ? "Remove reaction" : "React to post"}
              onClick={() => likeMutation.mutate(post.id)}
              className="flex items-center gap-2 transition-all min-h-[44px] disabled:opacity-40"
            >
              <Heart
                className={`w-[18px] h-[18px] transition-all ${post.likedByMe ? "fill-primary text-primary" : "text-[#8C7B6A]"}`}
                strokeWidth={1.5}
              />
              <span className={`font-sans text-[13px] ${post.likedByMe ? "text-primary" : "text-[#8C7B6A]"}`}>
                {post.likes} resonated
              </span>
            </button>
          </div>
        ))}
      </div>

      <div className="absolute bottom-0 left-0 right-0 bg-card/90 backdrop-blur-md border-t border-border/60 p-4 pb-8">
        {!user?.emailVerified && <button className="text-[14px] text-primary underline min-h-[44px]" onClick={() => setLocation("/profile")}>Verify your email to join this circle</button>}
        <div className="flex items-end gap-3">
          <textarea
            aria-label="Your circle post"
            maxLength={1000}
            placeholder="Share a thought with the circle…"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            className="flex-1 bg-background/80 border border-border/60 rounded-[14px] px-4 py-3 font-sans text-[14px] text-foreground placeholder:text-[#8C7B6A] resize-none max-h-[100px] outline-none"
            rows={1}
          />
          <button
            onClick={share}
            disabled={!user?.emailVerified || !inputValue.trim() || postMutation.isPending}
            aria-label="Share to the circle" className="w-11 h-11 rounded-full bg-foreground disabled:opacity-30 flex items-center justify-center flex-shrink-0 active:scale-95 transition-transform"
          >
            <ArrowUp className="w-4 h-4 text-background" strokeWidth={2} />
          </button>
        </div>
        {postMutation.isError && (
          <CareCard
            className="mt-3 max-h-[50vh] overflow-y-auto"
            showDisha
            message={
              postMutation.error instanceof Error
                ? postMutation.error.message
                : "Could not post. Try again."
            }
          />
        )}
        <p className="font-sans text-[11px] text-[#8C7B6A] mt-2 px-1">
          {demo
            ? "Demo circle: your post is screened by Kavach, then kept only in this browser session. Nobody else sees it."
            : `Posted under your alias ${user?.alias}, not your name. Posts are visible to other members and sent to Groq for automated safety screening. Avoid identifying details. This is not a human-moderated crisis service.`}
        </p>
      </div>
    </AnimatedPage>
  );
}
