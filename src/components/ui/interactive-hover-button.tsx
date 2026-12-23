import * as React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InteractiveHoverButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text?: string;
  hoverText?: string;
  children?: React.ReactNode;
}

/**
 * Interactive Hover Button (@dillionverma / Magic UI style): dot expands into
 * accent fill while label slides and reveals an arrow on hover.
 */
export function InteractiveHoverButton({
  text,
  hoverText,
  children,
  className,
  type = "button",
  ...props
}: InteractiveHoverButtonProps) {
  const label = text ?? children;
  const reveal = hoverText ?? label;

  return (
    <button
      type={type}
      className={cn("jr-ihb", className)}
      {...props}
    >
      <span className="jr-ihb-dot" aria-hidden="true" />
      <span className="jr-ihb-default">{label}</span>
      <span className="jr-ihb-hover" aria-hidden="true">
        <span>{reveal}</span>
        <ArrowRight size={14} className="jr-ihb-arrow" />
      </span>
    </button>
  );
}

export default InteractiveHoverButton;
