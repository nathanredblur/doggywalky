// DogWalks brand mark: a white paw print on the primary (#ff385c) rounded
// squircle — the same artwork used for the favicon and PWA icons. Kept in sync
// with public/favicon.svg by hand (both are simple, static shapes).

interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 40, className }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      role="img"
      aria-label="DogWalks"
      {...(className !== undefined && { className })}
    >
      <rect width="512" height="512" rx="112" fill="#ff385c" />
      <g fill="#ffffff">
        <ellipse cx="150" cy="250" rx="38" ry="50" />
        <ellipse cx="216" cy="196" rx="36" ry="52" />
        <ellipse cx="296" cy="196" rx="36" ry="52" />
        <ellipse cx="362" cy="250" rx="38" ry="50" />
        <ellipse cx="256" cy="354" rx="106" ry="90" />
      </g>
    </svg>
  );
}
