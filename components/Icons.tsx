type IconName =
  | "loop"
  | "arrow"
  | "share"
  | "search"
  | "chevron"
  | "trend"
  | "check"
  | "alert"
  | "close"
  | "layers";
const paths: Record<IconName, React.ReactNode> = {
  loop: (
    <>
      <path d="M4 11a7 7 0 0 1 7-7h8m-4-3 4 3-4 4M20 13a7 7 0 0 1-7 7H5m4 3-4-3 4-4" />
    </>
  ),
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  share: (
    <>
      <path d="M12 15V3m-4 4 4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  chevron: <path d="m8 10 4 4 4-4" />,
  trend: <path d="m3 16 6-6 4 3 7-8m-5 0h5v5" />,
  check: <path d="m5 12 4 4 10-10" />,
  alert: (
    <>
      <path d="m10.3 4-7.8 14a1.7 1.7 0 0 0 1.5 2.5h16a1.7 1.7 0 0 0 1.5-2.5L13.7 4a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4m0 3v.1" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  layers: (
    <>
      <path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5m-18 5 9 5 9-5" />
    </>
  ),
};
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
