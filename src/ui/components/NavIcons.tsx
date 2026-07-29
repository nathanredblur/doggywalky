import type { SVGProps } from "react";

// Thin line icons drawn with currentColor, matching the app's line-icon style.
// Purely decorative — the nav labels carry the accessible name — so aria-hidden.
function Svg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    />
  );
}

export function PawIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <ellipse cx="6" cy="10" rx="1.7" ry="2.2" />
      <ellipse cx="9.6" cy="7.4" rx="1.7" ry="2.4" />
      <ellipse cx="14.4" cy="7.4" rx="1.7" ry="2.4" />
      <ellipse cx="18" cy="10" rx="1.7" ry="2.2" />
      <path d="M12 12.4c-2.5 0-4.5 1.8-4.5 4 0 1.4 1 2.3 2.3 2.3 1 0 1.5-.5 2.2-.5s1.2.5 2.2.5c1.3 0 2.3-.9 2.3-2.3 0-2.2-2-4-4.5-4Z" />
    </Svg>
  );
}

export function ClientesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 18.5c0-2.8 2.4-4.8 5.5-4.8s5.5 2 5.5 4.8" />
      <path d="M16 5.6a3 3 0 0 1 0 5.3" />
      <path d="M17.2 13.8c2.2.3 3.8 2 3.8 4.5" />
    </Svg>
  );
}

export function BalanceIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <line x1="3.5" y1="19.5" x2="20.5" y2="19.5" />
      <line x1="6" y1="19.5" x2="6" y2="12.5" />
      <line x1="12" y1="19.5" x2="12" y2="7" />
      <line x1="18" y1="19.5" x2="18" y2="10" />
    </Svg>
  );
}

export function AjustesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
      <circle cx="10" cy="7" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="8" cy="17" r="2" />
    </Svg>
  );
}
