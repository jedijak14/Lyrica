"use client";

import React, { useEffect, useRef } from "react";
import { attachEditor } from "@braccato/highlight";
import "@braccato/highlight/highlight.css";

interface BraccatoLyricsEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}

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
    // Only attach CSS Custom Highlight API overlay on non-touch desktop environments
    // that natively support `CSS.highlights`, so mobile Safari/Chrome keyboards never glitch.
    const supportsHighlights =
      typeof window !== "undefined" &&
      typeof CSS !== "undefined" &&
      "highlights" in CSS;

    if (!supportsHighlights) return;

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
    <div className="lyrica-bh-wrapper relative w-full rounded-lg bg-[#fcfbf9] border border-[#1c1917]/15 focus-within:border-[#1c1917]/45 transition-colors overflow-hidden">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        rows={8}
        className="w-full min-h-[180px] max-h-[280px] p-3 text-base sm:text-[12.5px] font-mono leading-relaxed bg-transparent text-[#1c1917] focus:outline-none resize-y"
      />
    </div>
  );
}
