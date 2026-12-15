import type { ReactNode } from "react";

const paths = {
  plus: <path d="M12 4v16M4 12h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  right: <path d="M3 12h17M14 5l7 7-7 7" />,
  left: <path d="M21 12H4M10 5l-7 7 7 7" />,
  up: <path d="M12 21V4M5 11l7-7 7 7" />,
  down: <path d="M12 3v17M5 13l7 7 7-7" />,
  download: <path d="M12 3v12M6 10l6 6 6-6M4 21h16" />,
  upload: <path d="M12 17V5M6 10l6-6 6 6M4 21h16" />,
  copy: (
    <>
      <path d="M9 9h11v11H9z" />
      <path d="M5 15V4h11" />
    </>
  ),
  trash: <path d="M4 7h16M10 3h4M6 7l1 14h10l1-14M10 11v6M14 11v6" />,
  image: (
    <>
      <path d="M3 4h18v16H3z" />
      <path d="M3 16l5-5 4 4 3-3 6 6M15 9h.01" />
    </>
  ),
  chevron: <path d="M5 9l7 7 7-7" />,
  check: <path d="M4 12l5 5L20 6" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  reset: <path d="M20 12a8 8 0 1 1-3-6.2M20 3v5h-5" />,
  text: <path d="M4 9h16M4 15h10" />,
  paragraph: <path d="M4 5h16M4 10h16M4 15h16M4 20h9" />,
  radio: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle
        cx="12"
        cy="12"
        r="3.5"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  checkbox: (
    <>
      <path d="M4 4h16v16H4z" />
      <path d="M8 12l3 3 5-6" />
    </>
  ),
  dropdown: (
    <>
      <path d="M3 5h18v14H3z" />
      <path d="M8 11l4 4 4-4" />
    </>
  ),
  scale: <path d="M3 12h18M7 8v8M12 5v14M17 9v6" />,
  starline: <path d="M12 2l3 7 7 .6-5.3 4.7 1.7 7.2L12 17.8 5.6 21.5l1.7-7.2L2 9.6 9 9z" />,
  mail: (
    <>
      <path d="M3 5h18v14H3z" />
      <path d="M3 5l9 8 9-8" />
    </>
  ),
  calendar: (
    <>
      <path d="M3 5h18v16H3z" />
      <path d="M3 10h18M8 2v6M16 2v6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  grid: <path d="M3 3h18v18H3zM12 3v18M3 12h18" />,
  gridm: (
    <>
      <path d="M3 3h18v18H3zM12 3v18M3 12h18" />
      <path d="M5.5 7.5l1.5 1.5 3-3.5" />
    </>
  ),
  section: <path d="M5 4v16M19 4v16M5 12h14" />,
  star: (
    <path
      d="M12 2l3 7 7 .6-5.3 4.7 1.7 7.2L12 17.8 5.6 21.5l1.7-7.2L2 9.6 9 9z"
      fill="currentColor"
    />
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

type IconProps = {
  name: IconName;
  size?: number;
};

export default function Icon({ name, size = 18 }: IconProps) {
  return (
    <svg
      className="i"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden
    >
      {paths[name]}
    </svg>
  );
}
