import type { ReactNode } from "react";

/** The console's own line icons: one box, one stroke, the colour of the words beside them. */
function Icon({ size = 18, children }: { size?: number; children: ReactNode }) {
  return <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">{children}</svg>;
}

export const HouseIcon = () => <Icon><path d="M3.5 11.5L12 4L20.5 11.5M5.5 10V19.5H18.5V10M10 19.5V15H14V19.5" /></Icon>;
export const ReviewsIcon = () => (
  <Icon><path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20" /><path d="M4 6.5L5.2 7.7L7.2 5.5M4 12L5.2 13.2L7.2 11M4 17.5L5.2 18.7L7.2 16.5" /></Icon>
);
export const CalendarIcon = () => (
  <Icon><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10H20M8.5 3.5V7M15.5 3.5V7" /></Icon>
);
export const GridIcon = () => (
  <Icon>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.75" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.75" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.75" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.75" />
  </Icon>
);
export const PeopleIcon = () => (
  <Icon><circle cx="9" cy="8.5" r="3.25" /><path d="M3 19.5C3 16.5 5.7 14.5 9 14.5C12.3 14.5 15 16.5 15 19.5" /><path d="M15.5 5.6A3.25 3.25 0 0 1 15.5 11.4M17.5 14.9C19.6 15.5 21 17.2 21 19.5" /></Icon>
);
export const CoinIcon = () => (
  <Icon><circle cx="12" cy="12" r="8" /><path d="M14.5 9.25C14.1 8.5 13.2 8 12 8C10.5 8 9.5 8.8 9.5 9.9C9.5 12.4 14.5 11.3 14.5 14C14.5 15.2 13.4 16 12 16C10.7 16 9.8 15.4 9.4 14.6M12 6.5V8M12 16V17.5" /></Icon>
);
export const ShieldIcon = () => <Icon><path d="M12 3.5L19.5 6.5V11.5C19.5 16 16.5 19.3 12 20.5C7.5 19.3 4.5 16 4.5 11.5V6.5L12 3.5Z" /></Icon>;
export const FlagIcon = () => <Icon><path d="M5.5 20.5V4.5M5.5 5H17L14.5 9.5L17 14H5.5" /></Icon>;
export const DownIcon = () => <Icon size={14}><path d="M6 9.5L12 15.5L18 9.5" /></Icon>;
export const SearchIcon = () => <Icon size={16}><circle cx="11" cy="11" r="6.5" /><path d="M16 16L20 20" /></Icon>;
export const PanelIcon = () => <Icon><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M9.5 4V20" /></Icon>;
export const UpDownIcon = () => <Icon size={16}><path d="M7 9.5L12 5L17 9.5M7 14.5L12 19L17 14.5" /></Icon>;
export const CheckIcon = () => <Icon size={16}><path d="M5 12.5L10 17.5L19 7.5" /></Icon>;
export const RightIcon = () => <Icon size={14}><path d="M5.5 12H18.5M13.5 7L18.5 12L13.5 17" /></Icon>;
export const LeftIcon = () => <Icon size={14}><path d="M18.5 12H5.5M10.5 7L5.5 12L10.5 17" /></Icon>;
export const OutIcon = () => <Icon size={14}><path d="M7.5 16.5L16.5 7.5M9.5 7.5H16.5V14.5" /></Icon>;
export const SignOutIcon = () => (
  <Icon><path d="M10.5 4H6A2.5 2.5 0 0 0 3.5 6.5V17.5A2.5 2.5 0 0 0 6 20H10.5" /><path d="M8.5 12H20.5M15.5 7L20.5 12L15.5 17" /></Icon>
);
export const GearIcon = () => (
  <Icon>
    <path d="M10 6L10.5 3H13.5L14 6A6.5 6.5 0 0 1 16 7.5L19 6L20.5 9L18 10.5A6.5 6.5 0 0 1 18 13.5L20.5 15L19 18L16 16.5A6.5 6.5 0 0 1 14 18L13.5 21H10.5L10 18A6.5 6.5 0 0 1 8 16.5L5 18L3.5 15L6 13.5A6.5 6.5 0 0 1 6 10.5L3.5 9L5 6L8 7.5A6.5 6.5 0 0 1 10 6Z" />
    <circle cx="12" cy="12" r="2.5" />
  </Icon>
);
export const CloseIcon = () => <Icon size={12}><path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" /></Icon>;
export const PlusIcon = () => <Icon><path d="M12 5.5V18.5M5.5 12H18.5" /></Icon>;
export const ThumbIcon = ({ down = false }: { down?: boolean }) => (
  <svg className="icon" aria-hidden="true" width={16} height={16} viewBox="0 0 24 24" transform={down ? "scale(1 -1)" : undefined}>
    <path d="M8 20.5H5.5A1.5 1.5 0 0 1 4 19V12A1.5 1.5 0 0 1 5.5 10.5H8M8 20.5V10.5M8 20.5H16.6A2 2 0 0 0 18.6 18.9L19.9 12.9A2 2 0 0 0 17.9 10.5H14V6.5A2.5 2.5 0 0 0 11.5 4L8 10.5" />
  </svg>
);
export const CopyIcon = () => <Icon size={16}><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V6.5A2 2 0 0 0 13.5 4.5H6.5A2 2 0 0 0 4.5 6.5V13.5A2 2 0 0 0 6.5 15.5H8.5" /></Icon>;

/** GitHub's own mark, filled as GitHub draws it, beside the words that sign in with GitHub. */
export const GitHubMark = () => (
  <svg className="icon-mark" aria-hidden="true" width={18} height={18} viewBox="0 0 16 16">
    <path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

