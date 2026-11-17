import type { ReactElement } from "react";

export type IconName =
  | "folder"
  | "search"
  | "plus"
  | "edit"
  | "save"
  | "refresh"
  | "check"
  | "x"
  | "close"
  | "arrow"
  | "chevron"
  | "alert-circle"
  | "users"
  | "calendar"
  | "clipboard"
  | "chevron-down"
  | "chevron-right"
  | "clock"
  | "building"
  | "chart"
  | "filter"
  | "loader"
  | "arrow-left"
  | "arrow-right"
  | "more-horizontal"
  | "settings"
  | "trash"
  | "eye"
  | "file-text"
  | "briefcase"
  | "tasks"
  | "grid"
  | "key"
  | "copy"
  | "file-spreadsheet"
  | "bell";

const iconPaths: Record<IconName, string> = {
  folder: "M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9H3z",
  search: "M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16M21 21l-4.35-4.35",
  plus: "M12 5v14M5 12h14",
  edit: "M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z",
  save: "M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2ZM17 21v-8H7v8M7 3v5h8",
  refresh: "M20 7v5h-5M4 17v-5h5M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2",
  check: "m5 12 4 4L19 6",
  x: "M18 6 6 18M6 6l12 12",
  close: "M18 6 6 18M6 6l12 12",
  "alert-circle": "M12 8v4m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  users: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 8v6m3-3h-6",
  calendar: "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2",
  clipboard: "M9 4h6M9 2h6a1 1 0 0 1 1 1v3H8V3a1 1 0 0 1 1-1ZM5 4H4v18h16V4h-1",
  chevron: "m6 9 6 6 6-6",
  "chevron-down": "m6 9 6 6 6-6",
  "chevron-right": "m9 18 6-6-6-6",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2",
  building: "M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M8 9v.01M8 12v.01M8 15v.01M8 18v.01M16 13v.01M16 16v.01M16 19v.01",
  chart: "M3 3v18h18M18 17V9M13 17V5M8 17v-3",
  filter: "M4 4h16l-6 7v6l-4 3v-9z",
  loader: "M21 12a9 9 0 1 1-6.2-8.6",
  arrow: "M5 12h14m-7-7 7 7-7 7",
  "arrow-left": "M19 12H5m7 7-7-7 7-7",
  "arrow-right": "M5 12h14m-7-7 7 7-7 7",
  "more-horizontal": "M12 5h.01M12 12h.01M12 19h.01",
  settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-1.5 2.6-.08-.02a1.65 1.65 0 0 0-1.76.4l-.06.06h-3l-.03-.08a1.65 1.65 0 0 0-1.3-1.2l-.08-.02-1.5-2.6.06-.06A1.65 1.65 0 0 0 11 14.2v-.08l-1.5-2.6.06-.06a1.65 1.65 0 0 0 .33-1.82l-.03-.08 1.5-2.6.08.02a1.65 1.65 0 0 0 1.76-.4l.06-.06h3l.03.08a1.65 1.65 0 0 0 1.3 1.2l.08.02 1.5 2.6-.06.06a1.65 1.65 0 0 0-.33 1.82Z",
  trash: "M3 6h18M8 6V4h8v2m-9 0 1 15h8l1-15M10 11v6m4-6v6",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  "file-text": "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8",
  briefcase: "M3 7h18v14H3zM8 7V4h8v3M3 12h18",
  tasks: "M9 11l2 2L15 9M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01",
  grid: "M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  key: "M13 15.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0M21 2l-9.6 9.6M15.5 7.5l3 3L22 7l-3-3",
  copy: "M8 10a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2",
  "file-spreadsheet": "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z M14 2v4a2 2 0 0 0 2 2h4 M8 13h2 m4 0h2 m-8 4h2 m4 0h2",

};

export function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
  className?: string;
}): ReactElement {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}