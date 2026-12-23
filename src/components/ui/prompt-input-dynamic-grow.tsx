import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { GlowButton } from "./glow-button";

export interface PromptInputDynamicGrowProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  busy?: boolean;
  placeholder?: string;
  className?: string;
}

/**
 * Prompt Input dynamic grow (@zochory style): expands smoothly on focus/click
 * with subtle glow, click ripple micro-interaction, and GlowButton send CTA.
 */
export function PromptInputDynamicGrow({
  value,
  onChange,
  onSubmit,
  busy = false,
  placeholder = "Ask us a question",
  className,
}: PromptInputDynamicGrowProps) {
  const prefersReducedMotion = useReducedMotion();
  const [focused, setFocused] = React.useState(false);
  const [rippleKey, setRippleKey] = React.useState(0);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const expanded = focused || value.trim().length > 0;

  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "0px";
    const maxH = expanded ? 120 : 36;
    el.style.height = `${Math.min(maxH, Math.max(expanded ? 46 : 30, el.scrollHeight))}px`;
  }, [value, expanded]);

  const triggerSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    onSubmit(trimmed);
  };

  return (
    <motion.form
      onSubmit={(e) => {
        e.preventDefault();
        triggerSubmit();
      }}
      onPointerDown={() => setRippleKey((k) => k + 1)}
      animate={
        prefersReducedMotion
          ? undefined
          : {
              scale: focused ? 1.01 : 1,
            }
      }
      transition={{ type: "spring", stiffness: 400, damping: 32 }}
      className={cn(
        "jr-prompt-grow",
        expanded && "is-expanded",
        focused && "is-focused",
        className,
      )}
    >
      {/* Click ripple micro-interaction */}
      <AnimatePresence>
        {rippleKey > 0 && !prefersReducedMotion && (
          <motion.span
            key={rippleKey}
            aria-hidden="true"
            initial={{ opacity: 0.3, scale: 0.65 }}
            animate={{ opacity: 0, scale: 1.35 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="jr-prompt-ripple"
          />
        )}
      </AnimatePresence>

      <div className="jr-prompt-inline">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          maxLength={400}
          placeholder={placeholder}
          aria-label="Ask AI question"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              triggerSubmit();
            }
          }}
          className="jr-prompt-textarea"
        />

        <GlowButton
          type="submit"
          aria-label={busy ? "Thinking" : "Send question"}
          disabled={busy || !value.trim()}
          className="jr-prompt-send-circle"
        >
          <ArrowUp size={15} />
        </GlowButton>
      </div>
    </motion.form>
  );
}

export default PromptInputDynamicGrow;
