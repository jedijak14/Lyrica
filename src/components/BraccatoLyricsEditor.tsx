"use client";

import React, { useEffect, useRef } from "react";
import { attachEditor } from "@braccato/highlight";
import "@braccato/highlight/highlight.css";

interface BraccatoLyricsEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}

/**
 * Syntax-highlighted lyric editor powered by `@braccato/highlight`.
 * Highlights TTML tags, LRC timestamps, Enhanced `<mm:ss.xx>` word stamps, SRT cues, and QRC tokens.
 */
export function BraccatoLyricsEditor({
  value,
  onChange,
  placeholder,
}: BraccatoLyricsEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const editorHandleRef = useRef<ReturnType<typeof attachEditor> | null>(null);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    try {
      const handle = attachEditor(ta);
      editorHandleRef.current = handle;
      handle.refresh();
      return () => {
        handle.destroy();
        editorHandleRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    editorHandleRef.current?.refresh();
  }, [value]);

  return (
    <div className="lyrica-bh-wrapper relative w-full rounded-xl bg-zinc-950/90 border border-white/10 focus-within:border-white/30 transition-colors overflow-hidden">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        rows={8}
        className="w-full min-h-[190px] max-h-[300px] p-3.5 text-xs sm:text-[13px] font-mono leading-relaxed bg-transparent text-zinc-100 focus:outline-none resize-y"
      />
    </div>
  );
}
