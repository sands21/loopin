"use client";

import { MouseEvent, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ChevronUpIcon } from "@heroicons/react/24/outline";
import { ChevronUpIcon as ChevronUpSolid } from "@heroicons/react/24/solid";

import { useUser } from "@/app/hooks/useUser";
import { getUserVote, voteOnPost, voteOnThread } from "@/lib/utils";

interface VoteButtonsProps {
  threadId?: string;
  postId?: string;
  upvotes: number;
  downvotes: number;
  vote_score: number;
  className?: string;
}

export default function VoteButtons({
  threadId,
  postId,
  upvotes,
  className = "",
}: VoteButtonsProps) {
  const { user } = useUser();
  const [hasUpvoted, setHasUpvoted] = useState(false);
  const [count, setCount] = useState(upvotes);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    async function loadUserVote() {
      if (!user || (!threadId && !postId)) return;
      setHasUpvoted((await getUserVote(threadId, postId)) === 1);
    }
    loadUserVote();
  }, [user, threadId, postId]);

  useEffect(() => setCount(upvotes), [upvotes]);

  const handleVote = async (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!user || isLoading) return;

    const previous = hasUpvoted;
    setHasUpvoted(!previous);
    setCount((current) => Math.max(0, current + (previous ? -1 : 1)));
    setIsLoading(true);

    try {
      const result = threadId
        ? await voteOnThread(threadId, 1)
        : postId
          ? await voteOnPost(postId, 1)
          : null;
      if (result) {
        setHasUpvoted(result.hasUpvoted);
        setCount(result.upvoteCount);
      }
    } catch {
      setHasUpvoted(previous);
      setCount(upvotes);
    } finally {
      setIsLoading(false);
    }
  };

  if (!user) {
    return (
      <div className={`flex flex-col items-center space-y-1 ${className}`}>
        <ChevronUpIcon className="h-5 w-5 text-gray-400" />
        <span className="text-sm font-medium text-gray-600">{count}</span>
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center space-y-1 ${className}`}>
      <motion.button
        type="button"
        aria-label={hasUpvoted ? "Remove upvote" : "Upvote"}
        aria-pressed={hasUpvoted}
        onClick={handleVote}
        disabled={isLoading}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.96 }}
        className={`flex items-center justify-center rounded p-1 transition-colors ${
          hasUpvoted
            ? "bg-blue-50 text-blue-700"
            : "text-gray-500 hover:bg-blue-50 hover:text-blue-700"
        } ${isLoading ? "cursor-not-allowed opacity-50" : ""}`}
      >
        {hasUpvoted ? (
          <ChevronUpSolid className="h-5 w-5" />
        ) : (
          <ChevronUpIcon className="h-5 w-5" />
        )}
      </motion.button>
      <span className="text-sm font-medium text-gray-600">{count}</span>
    </div>
  );
}
