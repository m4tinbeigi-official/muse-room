import { useEffect, useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Room = ApiResponse<typeof api, "getRoom">;
type Agent = Room["agents"][number];
type Person = Room["people"][number];
type Project = Room["projects"][number];
type MuseStatus = Agent["status"];

const MUSE_STATUS: Record<MuseStatus, { label: string; color: string }> = {
  working: { label: "در حال کار", color: "#22a06b" },
  waiting: { label: "منتظر", color: "#e8830c" },
  idle: { label: "استراحت", color: "#8aa5bd" },
  done: { label: "تمام شد", color: "#0082fb" },
};
const PERSON_STATUS: Record<Person["status"], { label: string; color: string }> = {
  connected: { label: "متصل", color: "#22a06b" },
  busy: { label: "مشغول", color: "#e8830c" },
  offline: { label: "آفلاین", color: "#8aa5bd" },
};
const PROJECT_STATUS: Record<Project["status"], { label: string; color: string }> = {
  active: { label: "فعال", color: "#22a06b" },
  paused: { label: "متوقف", color: "#e8830c" },
  done: { label: "تمام‌شده", color: "#0082fb" },
};
const PALETTE = ["#0082fb", "#22a06b", "#e8830c", "#d94f70", "#7c5cd6", "#0e9594"];

const SHARE_PROMPT =
  "یک اسپیس به اسم «اتاق کار میوز» برایم بساز: یک اتاق گرافیکی و زنده که نشان بدهد تو (میوز اصلی) الان دقیقاً چه کاری انجام می‌دهی، هر ساب‌ایجنتی که می‌سازی سر کدام پروژه و مشغول چه کاری است، پروژه‌ها چقدر پیشرفت کرده‌اند و من با چه کسانی در ارتباطم. همه داده‌ها از داخل خود اسپیس قابل ویرایش باشند، یک تایم‌لاین از فعالیت‌ها داشته باشد و هر ساعت به‌صورت خودکار وضعیت واقعی الان را در آن به‌روز کنی. هیچ داده شخصی‌ای داخل کد نباشد تا بتوانم روی گیت‌هاب پابلیک منتشرش کنم و بقیه هم برای خودشان راهش بیندازند.";

type RoomTheme = "muse" | "portal" | "night";
const THEMES: Record<RoomTheme, { label: string; accent: string; vars: CSSProperties }> = {
  muse: { label: "آبی میوز", accent: "#0082fb", vars: {} },
  portal: {
    label: "پورتال سبز",
    accent: "#22c55e",
    vars: {
      "--wall-top": "#b9f2d0",
      "--wall-bottom": "#e4fbe9",
      "--floor": "#d8c49a",
      "--desk": "#8a6a3b",
      "--desk-top": "#a37f47",
    } as CSSProperties,
  },
  night: {
    label: "شب",
    accent: "#7c5cd6",
    vars: {
      "--wall-top": "#1d2a52",
      "--wall-bottom": "#2c3a6e",
      "--floor": "#5d4630",
      "--floor-line": "#4a3826",
      "--desk": "#6b4c2a",
      "--desk-top": "#855e34",
    } as CSSProperties,
  },
};

type Selection =
  | { kind: "main" }
  | { kind: "agent"; id: number }
  | { kind: "person"; id: number }
  | { kind: "project"; id: number };

type EditorState = { kind: "agent" | "person" | "project"; id: number | null } | null;

const faNum = (n: number) => n.toLocaleString("fa-IR");

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  });
}

function relativeTime(iso: string, now: number): string {
  const diffMin = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return "همین الان";
  if (diffMin < 60) return `${faNum(diffMin)} دقیقه پیش`;
  const hours = Math.floor(diffMin / 60);
  if (hours < 24) return `${faNum(hours)} ساعت پیش`;
  return `${faNum(Math.floor(hours / 24))} روز پیش`;
}

/** Live Tehran clock: drives the window sky, wall clock and lamp. */
function useTehranClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(t);
  }, []);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(now));
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 12) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const label = new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(now));
  const daypart: "day" | "sunset" | "night" =
    hour >= 7 && hour < 18 ? "day" : hour >= 18 && hour < 20 ? "sunset" : "night";
  return { now, hour, minute, label, daypart };
}

/** The Muse creature: cream blob, pale face, dot eyes, pink cheeks. */
function MuseFigure({
  accent,
  working,
  sleeping,
}: {
  accent: string;
  working: boolean;
  sleeping?: boolean;
}) {
  return (
    <svg viewBox="0 0 100 100" className="block h-auto w-full" role="img" aria-label="کاراکتر میوز">
      <g className={working ? "muse-bob" : undefined}>
        <ellipse cx="30" cy="94" rx="11" ry="5" fill="#f3d9ae" />
        <ellipse cx="70" cy="94" rx="11" ry="5" fill="#f3d9ae" />
        <path
          d="M50 6c24 0 40 17 40 42 0 27-17 46-40 46S10 75 10 48C10 23 26 6 50 6Z"
          fill="#fff3e0"
        />
        <circle cx="50" cy="8" r="6" fill={accent} />
        <ellipse cx="50" cy="52" rx="27" ry="24" fill="#fffaf2" />
        {sleeping ? (
          <g fill="none" stroke="#16324f" strokeWidth="2.6" strokeLinecap="round">
            <path d="M35 50q5 4 10 0" />
            <path d="M55 50q5 4 10 0" />
          </g>
        ) : (
          <g className="muse-eyes" fill="#16324f">
            <circle cx="40" cy="50" r="3.4" />
            <circle cx="60" cy="50" r="3.4" />
          </g>
        )}
        <path d="M44 60q6 5 12 0" fill="none" stroke="#16324f" strokeWidth="2.6" strokeLinecap="round" />
        <ellipse cx="31" cy="60" rx="6" ry="3.6" fill="#ffb3c1" />
        <ellipse cx="69" cy="60" rx="6" ry="3.6" fill="#ffb3c1" />
        <ellipse cx="13" cy="68" rx="6" ry="10" fill="#ffe7c4" transform="rotate(18 13 68)" />
        <ellipse cx="87" cy="68" rx="6" ry="10" fill="#ffe7c4" transform="rotate(-18 87 68)" />
      </g>
    </svg>
  );
}

type PersonLook = Person["look"];
const LOOK_LABEL: Record<PersonLook, string> = {
  none: "ساده",
  hat: "کلاه",
  glasses: "عینک",
  headphones: "هدفون",
  bow: "پاپیون",
  cap: "کلاه کپ",
  scarf: "شال",
  star: "ستاره",
};
const AUTO_LOOKS: PersonLook[] = ["hat", "glasses", "headphones", "bow", "cap", "scarf", "star"];

/** A connected person's character: Muse creature with its own accessory + color. */
function PersonFigure({
  look,
  color,
  status,
}: {
  look: PersonLook;
  color: string;
  status: Person["status"];
}) {
  return (
    <span className="relative block" aria-hidden="true">
      <MuseFigure accent={color} working={status === "connected"} sleeping={status === "offline"} />
      <svg viewBox="0 0 100 100" className="absolute inset-0 block h-full w-full">
        {look === "hat" && (
          <g>
            <ellipse cx="50" cy="16" rx="30" ry="7" fill={color} />
            <path d="M34 16c0-10 7-16 16-16s16 6 16 16Z" fill={color} />
            <rect x="34" y="12" width="32" height="5" fill="#16324f" opacity="0.25" />
          </g>
        )}
        {look === "cap" && (
          <g>
            <path d="M28 20c2-12 11-18 22-18s20 6 22 18Z" fill={color} />
            <ellipse cx="72" cy="21" rx="14" ry="4.5" fill={color} />
            <circle cx="50" cy="3" r="3.5" fill="#16324f" opacity="0.3" />
          </g>
        )}
        {look === "glasses" && (
          <g fill="none" stroke="#16324f" strokeWidth="3">
            <circle cx="40" cy="50" r="9" fill="#ffffff" fillOpacity="0.18" />
            <circle cx="60" cy="50" r="9" fill="#ffffff" fillOpacity="0.18" />
            <path d="M49 50h2M31 48l-9-3M69 48l9-3" />
          </g>
        )}
        {look === "headphones" && (
          <g>
            <path d="M24 52c0-24 12-38 26-38s26 14 26 38" fill="none" stroke={color} strokeWidth="6" />
            <rect x="16" y="46" width="13" height="22" rx="6" fill={color} />
            <rect x="71" y="46" width="13" height="22" rx="6" fill={color} />
          </g>
        )}
        {look === "bow" && (
          <g fill={color}>
            <path d="M72 12 58 4v16Z" />
            <path d="M72 12l14-8v16Z" />
            <circle cx="72" cy="12" r="5" fill="#16324f" opacity="0.25" />
          </g>
        )}
        {look === "scarf" && (
          <g>
            <path d="M28 76q22 10 44 0l-3 10q-19 8-38 0Z" fill={color} />
            <rect x="60" y="82" width="10" height="16" rx="4" fill={color} />
          </g>
        )}
        {look === "star" && (
          <path
            d="M74 2l3.2 7.4 8 .8-6 5.4 1.8 7.8L74 19.4l-7 4-1.8-7.8-6-5.4 8-.8Z"
            fill="#ffd94d"
            stroke="#e8a90c"
            strokeWidth="1.6"
          />
        )}
      </svg>
    </span>
  );
}

/**
 * The owner standing in the room. Rick Sanchez gets his own figure
 * (spiky icy-blue hair, unibrow, lab coat); anyone else gets a friendly
 * generic owner figure, so forks stay personal without hard-coded data.
 */
function OwnerFigure({ ownerName, accent }: { ownerName: string; accent: string }) {
  const isRick = /ریک|rick/i.test(ownerName);
  if (!isRick) {
    return (
      <svg viewBox="0 0 80 130" className="block h-auto w-full" role="img" aria-label={`کاراکتر ${ownerName || "صاحب اتاق"}`}>
        <circle cx="40" cy="24" r="17" fill="#ffd9b3" />
        <path d="M23 22c1-12 8-19 17-19s16 7 17 19c-6-7-11-9-17-9s-11 2-17 9Z" fill="#5a3a1a" />
        <circle cx="34" cy="25" r="2.2" fill="#16324f" />
        <circle cx="46" cy="25" r="2.2" fill="#16324f" />
        <path d="M35 32q5 4 10 0" fill="none" stroke="#16324f" strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="29" cy="31" rx="4" ry="2.4" fill="#ffb3c1" />
        <ellipse cx="51" cy="31" rx="4" ry="2.4" fill="#ffb3c1" />
        <path d="M24 46q16-7 32 0l4 34H20Z" fill={accent} />
        <path d="M24 50 12 74M56 50l12 24" stroke={accent} strokeWidth="9" strokeLinecap="round" />
        <rect x="27" y="80" width="10" height="38" rx="4" fill="#35536e" />
        <rect x="43" y="80" width="10" height="38" rx="4" fill="#35536e" />
        <ellipse cx="30" cy="122" rx="8" ry="4" fill="#16324f" />
        <ellipse cx="50" cy="122" rx="8" ry="4" fill="#16324f" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 140" className="block h-auto w-full" role="img" aria-label="کاراکتر ریک سانچز">
      {/* spiky icy-blue hair */}
      <path
        d="M40 2l4 12 10-9-2 13 13-6-7 12 12 1-11 7 9 7-13 1 5 10-12-5-2 11-6-10-6 10-2-11-12 5 5-10-13-1 9-7-11-7 12-1-7-12 13 6-2-13 10 9Z"
        fill="#a8dcff"
      />
      {/* long pale face */}
      <path d="M27 26h26l-2 30q-1 10-11 10t-11-10Z" fill="#ffe8d6" />
      {/* unibrow + half-lidded eyes */}
      <rect x="29" y="36" width="22" height="4" rx="2" fill="#a8dcff" />
      <circle cx="35" cy="45" r="2.4" fill="#16324f" />
      <circle cx="45" cy="45" r="2.4" fill="#16324f" />
      <path d="M31 42h8M41 42h8" stroke="#e8c39a" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M36 57q4 2.4 8 0" fill="none" stroke="#b07a45" strokeWidth="2" strokeLinecap="round" />
      {/* lab coat over teal shirt */}
      <path d="M26 68l14 8 14-8 6 46H20Z" fill="#ffffff" />
      <path d="M33 70h14l-2 34H35Z" fill="#14b8a6" />
      <path d="M26 70 12 96M54 70l14 26" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" />
      <circle cx="12" cy="98" r="4.5" fill="#ffe8d6" />
      <circle cx="68" cy="98" r="4.5" fill="#ffe8d6" />
      {/* brown trousers + belt + shoes */}
      <rect x="32" y="104" width="16" height="5" fill="#5a3a1a" />
      <rect x="28" y="109" width="10" height="24" rx="3" fill="#8a6238" />
      <rect x="42" y="109" width="10" height="24" rx="3" fill="#8a6238" />
      <ellipse cx="31" cy="136" rx="8" ry="3.6" fill="#16324f" />
      <ellipse cx="49" cy="136" rx="8" ry="3.6" fill="#16324f" />
    </svg>
  );
}

function StatusDot({ color, working }: { color: string; working?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full ${working ? "status-working" : ""}`}
      style={{ width: "0.55em", height: "0.55em", backgroundColor: color }}
      aria-hidden="true"
    />
  );
}

function Desk({
  name,
  plate,
  task,
  status,
  accent,
  main,
  selected,
  style,
  onSelect,
}: {
  name: string;
  plate: string;
  task?: string;
  status: MuseStatus;
  accent: string;
  main?: boolean;
  selected: boolean;
  style: CSSProperties;
  onSelect: () => void;
}) {
  const st = MUSE_STATUS[status];
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`${main ? "میوز اصلی" : "ساب‌ایجنت"} ${name}، ${st.label}${task ? `، ${task}` : ""}`}
      aria-pressed={selected}
      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-3xl p-[1cqw] text-center transition-transform active:scale-[0.98]"
      style={{
        ...style,
        outline: selected ? "0.45cqw solid var(--accent)" : "none",
        outlineOffset: "0.4cqw",
      }}
    >
      {/* thought bubble: what this Muse is doing right now */}
      {!main && task && (
        <span
          className="bubble-pop absolute left-1/2 z-20 block w-[108%] -translate-x-1/2 rounded-[1.8cqw] bg-white/95 px-[1.6cqw] py-[1cqw] font-bold leading-snug text-[#16324f] shadow-md"
          style={{ bottom: "102%", fontSize: "2.25cqw" }}
          aria-hidden="true"
        >
          <span className="line-clamp-2">{task}</span>
          <span
            className="absolute left-1/2 -translate-x-1/2 rounded-full bg-white/95"
            style={{ bottom: "-1.5cqw", width: "1.5cqw", height: "1.5cqw" }}
          />
          <span
            className="absolute left-1/2 -translate-x-1/2 rounded-full bg-white/90"
            style={{ bottom: "-2.7cqw", width: "0.9cqw", height: "0.9cqw" }}
          />
        </span>
      )}
      {status === "idle" && (
        <span
          className="zzz absolute z-20 font-black text-[#5b7a99]"
          style={{ right: "6%", top: "-4%", fontSize: main ? "4cqw" : "3.4cqw" }}
          aria-hidden="true"
        >
          Zzz
        </span>
      )}
      {(status === "waiting" || status === "done") && (
        <span
          className="float-slow absolute z-20 flex items-center justify-center rounded-full font-black text-white shadow-md"
          style={{
            right: "2%",
            top: "-2%",
            width: main ? "5cqw" : "4.4cqw",
            height: main ? "5cqw" : "4.4cqw",
            fontSize: main ? "3.2cqw" : "2.8cqw",
            backgroundColor: st.color,
          }}
          aria-hidden="true"
        >
          {status === "waiting" ? "!" : "✓"}
        </span>
      )}
      <div className="relative mx-auto" style={{ width: main ? "58%" : "62%" }}>
        <div style={{ transform: "translateY(16%)" }}>
          <MuseFigure accent={accent} working={status === "working"} sleeping={status === "idle"} />
        </div>
        {/* laptop with live screen */}
        <div
          className="absolute overflow-hidden rounded-[0.8cqw] border-[0.35cqw] border-[#16324f] bg-[#dff1ff]"
          style={{ right: "-14%", bottom: "2%", width: "38%", aspectRatio: "4/3" }}
          aria-hidden="true"
        >
          <div className="m-[8%] h-[14%] rounded-full" style={{ backgroundColor: accent }} />
          <div
            className={`mx-[8%] mt-[10%] h-[10%] w-[70%] rounded-full bg-[#9fc8ea] ${status === "working" ? "screen-line" : ""}`}
          />
          <div
            className={`mx-[8%] mt-[8%] h-[10%] w-[50%] rounded-full bg-[#9fc8ea] ${status === "working" ? "screen-line" : ""}`}
            style={{ animationDelay: "0.5s" }}
          />
          <div
            className={`mx-[8%] mt-[8%] h-[10%] w-[60%] rounded-full bg-[#9fc8ea] ${status === "working" ? "screen-line" : ""}`}
            style={{ animationDelay: "1s" }}
          />
        </div>
      </div>
      <div
        className="relative rounded-t-[1cqw]"
        style={{ height: "1.4cqw", backgroundColor: "var(--desk-top)" }}
        aria-hidden="true"
      />
      <div
        className="relative flex items-center justify-center rounded-b-[1.2cqw] px-[1cqw]"
        style={{ height: main ? "8cqw" : "7.4cqw", backgroundColor: "var(--desk)" }}
      >
        <span
          className="max-w-full truncate rounded-full bg-white/90 text-center font-bold leading-tight text-[#5a3a1a]"
          style={{ fontSize: main ? "2.9cqw" : "2.6cqw", padding: "0.3cqw 1.6cqw" }}
        >
          {plate}
        </span>
      </div>
      <div className="mt-[1.2cqw] flex justify-center">
        <span
          className="inline-flex max-w-full items-center gap-[0.8cqw] rounded-full bg-white/85 text-center font-bold leading-tight text-[#16324f]"
          style={{ fontSize: main ? "3.3cqw" : "2.9cqw", padding: "0.4cqw 1.8cqw" }}
        >
          <StatusDot color={st.color} working={status === "working"} />
          <span className="line-clamp-2">{name}</span>
        </span>
      </div>
    </button>
  );
}

const AGENT_SLOTS: CSSProperties[] = [
  { left: "14.5%", top: "68%", width: "23%" },
  { left: "85.5%", top: "68%", width: "23%" },
  { left: "14%", top: "42%", width: "20%" },
  { left: "86%", top: "42%", width: "20%" },
];

const SKY: Record<string, string> = {
  day: "linear-gradient(to bottom, #8fd4ff, #e6f6ff)",
  sunset: "linear-gradient(to bottom, #ff9a5c, #ffd9a0)",
  night: "linear-gradient(to bottom, #101d42, #2c3a6e)",
};

function Scene({
  room,
  selection,
  onSelect,
  theme,
  clock,
}: {
  room: Room;
  selection: Selection;
  onSelect: (s: Selection) => void;
  theme: RoomTheme;
  clock: ReturnType<typeof useTehranClock>;
}) {
  const s = room.settings;
  const museName = s?.museName ?? "میوز";
  const museStatus: MuseStatus = s?.museStatus ?? "idle";
  const museTask = s?.museTask || "هنوز چیزی ثبت نشده";
  const accent = THEMES[theme].accent;
  const lampOn = clock.daypart !== "day" || theme === "night";
  const hourAngle = ((clock.hour % 12) + clock.minute / 60) * 30;
  const minuteAngle = clock.minute * 6;

  return (
    <div
      className="relative w-full overflow-hidden rounded-3xl border border-[var(--border)] shadow-md"
      style={{
        aspectRatio: "4 / 3.7",
        containerType: "inline-size",
        background:
          "linear-gradient(to bottom, var(--wall-top), var(--wall-bottom) 68%, var(--floor) 68%)",
        ...THEMES[theme].vars,
      }}
    >
      {/* floor planks + perspective sheen */}
      <div
        className="absolute inset-x-0 bottom-0"
        style={{
          height: "32%",
          background:
            "repeating-linear-gradient(to left, transparent 0 11%, var(--floor-line) 11% calc(11% + 2px)), linear-gradient(to bottom, rgba(255,255,255,0.22), transparent 45%)",
          opacity: 0.6,
        }}
        aria-hidden="true"
      />
      {/* rug */}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-[50%]"
        style={{
          bottom: "1.5%",
          width: "66%",
          height: "14%",
          background: `radial-gradient(ellipse at center, ${accent}33 0 55%, ${accent}1f 56% 78%, ${accent}12 79%)`,
        }}
        aria-hidden="true"
      />
      {/* string lights */}
      <div className="absolute inset-x-[3%] top-[1.2%] flex justify-between" aria-hidden="true">
        {PALETTE.concat(PALETTE).map((c, i) => (
          <span
            key={i}
            className="twinkle rounded-full"
            style={{
              width: "1.5cqw",
              height: "1.5cqw",
              backgroundColor: c,
              boxShadow: lampOn ? `0 0 2.2cqw ${c}` : "none",
              animationDelay: `${i * 0.35}s`,
              transform: `translateY(${Math.sin((i / 11) * Math.PI) * 1.6}cqw)`,
            }}
          />
        ))}
      </div>

      {/* window with Tehran sky */}
      <div
        className="absolute overflow-hidden rounded-[1.6cqw] border-[0.7cqw] border-white/90 shadow-inner"
        style={{
          left: "4.5%",
          top: "6%",
          width: "17%",
          aspectRatio: "1/1.15",
          background: SKY[clock.daypart],
        }}
        role="img"
        aria-label={`پنجره اتاق، ساعت تهران ${clock.label}`}
      >
        {clock.daypart === "day" && (
          <>
            <div className="absolute rounded-full bg-[#ffd94d] shadow-[0_0_3cqw_#ffd94d]" style={{ left: "12%", top: "10%", width: "26%", aspectRatio: "1" }} />
            <div className="float-slow absolute rounded-full bg-white/90" style={{ right: "8%", top: "22%", width: "42%", height: "13%" }} />
            <div className="float-slow absolute rounded-full bg-white/80" style={{ left: "10%", top: "52%", width: "34%", height: "11%", animationDelay: "1.4s" }} />
          </>
        )}
        {clock.daypart === "sunset" && (
          <div className="absolute rounded-full bg-[#ff7a3c] shadow-[0_0_3.5cqw_#ff9a5c]" style={{ left: "30%", bottom: "14%", width: "34%", aspectRatio: "1" }} />
        )}
        {clock.daypart === "night" && (
          <>
            <div className="absolute rounded-full bg-[#f5f0d8] shadow-[0_0_2.5cqw_#f5f0d8]" style={{ right: "14%", top: "10%", width: "24%", aspectRatio: "1" }} />
            {[
              [16, 18], [38, 34], [20, 58], [58, 62], [76, 44], [44, 78],
            ].map(([x, y], i) => (
              <span
                key={i}
                className="twinkle absolute rounded-full bg-white"
                style={{ left: `${x}%`, top: `${y}%`, width: "0.8cqw", height: "0.8cqw", animationDelay: `${i * 0.45}s` }}
              />
            ))}
          </>
        )}
        <div className="absolute inset-y-0 left-1/2 w-[0.6cqw] -translate-x-1/2 bg-white/90" />
        <div className="absolute inset-x-0 top-1/2 h-[0.6cqw] -translate-y-1/2 bg-white/90" />
      </div>

      {/* wall clock (Tehran) */}
      <div
        className="absolute rounded-full border-[0.6cqw] border-white bg-white/95 shadow-md"
        style={{ left: "23.5%", top: "6.5%", width: "9cqw", height: "9cqw" }}
        role="img"
        aria-label={`ساعت دیواری تهران: ${clock.label}`}
      >
        <span
          className="absolute left-1/2 top-1/2 origin-bottom rounded-full bg-[#16324f]"
          style={{ width: "0.55cqw", height: "2.6cqw", transform: `translate(-50%,-100%) rotate(${hourAngle}deg)` }}
        />
        <span
          className="absolute left-1/2 top-1/2 origin-bottom rounded-full"
          style={{ width: "0.45cqw", height: "3.6cqw", backgroundColor: accent, transform: `translate(-50%,-100%) rotate(${minuteAngle}deg)` }}
        />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#16324f]" style={{ width: "1cqw", height: "1cqw" }} />
      </div>

      {/* whiteboard: top projects with progress */}
      {room.projects.length > 0 && (
        <div
          className="absolute rounded-[1.2cqw] border-[0.5cqw] border-[#b9c9d6] bg-white/95 p-[1.2cqw] shadow-sm"
          style={{ left: "34%", top: "5.5%", width: "24%" }}
          aria-hidden="true"
        >
          <p className="font-black leading-none text-[#16324f]" style={{ fontSize: "2.3cqw" }}>
            پروژه‌ها
          </p>
          {room.projects.slice(0, 3).map((p) => (
            <div key={p.id} className="mt-[1cqw]">
              <div className="flex items-center justify-between gap-[1cqw]">
                <span className="truncate font-bold leading-tight text-[#35536e]" style={{ fontSize: "2cqw" }}>
                  {p.name}
                </span>
                <span className="shrink-0 font-black leading-tight" style={{ fontSize: "2cqw", color: PROJECT_STATUS[p.status].color }}>
                  {faNum(p.progress)}٪
                </span>
              </div>
              <div className="mt-[0.4cqw] overflow-hidden rounded-full bg-[#e2eef7]" style={{ height: "1cqw" }}>
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${p.progress}%`, backgroundColor: PROJECT_STATUS[p.status].color }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* connected people: their characters on the wall shelf */}
      {room.people.length > 0 && (
        <div className="absolute" style={{ right: "2.5%", top: "4.5%", width: "37%" }}>
          <div className="flex items-start justify-center gap-[1.2cqw]" dir="rtl">
            {room.people.slice(0, 3).map((p, i) => {
              const look = p.look === "none" ? (AUTO_LOOKS[i % AUTO_LOOKS.length] ?? "hat") : p.look;
              const color = p.color && p.color.toUpperCase() !== "#0082FB"
                ? p.color
                : (PALETTE[(i + 2) % PALETTE.length] ?? "#0082fb");
              const selected = selection.kind === "person" && selection.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelect({ kind: "person", id: p.id })}
                  aria-label={`کاراکتر ${p.name}${p.museName ? `، میوزش ${p.museName}` : ""}، ${PERSON_STATUS[p.status].label}`}
                  aria-pressed={selected}
                  className="rounded-[1.4cqw] p-[0.5cqw] text-center transition-transform active:scale-95"
                  style={{
                    width: "11.8cqw",
                    outline: selected ? "0.45cqw solid var(--accent)" : "none",
                    outlineOffset: "0.3cqw",
                  }}
                >
                  <span className="float-slow block" style={{ animationDelay: `${i * 0.7}s` }}>
                    <PersonFigure look={look} color={color} status={p.status} />
                  </span>
                  <span
                    className="mt-[0.4cqw] flex items-center justify-center gap-[0.6cqw] rounded-full bg-white/90 font-bold leading-tight text-[#16324f] shadow-sm"
                    style={{ fontSize: "2cqw", padding: "0.35cqw 0.8cqw", minHeight: "6.2cqw" }}
                  >
                    <StatusDot color={PERSON_STATUS[p.status].color} working={p.status === "connected"} />
                    <span className="line-clamp-2">{p.name}</span>
                  </span>
                  {p.museName && (
                    <span
                      className="mt-[0.4cqw] block truncate rounded-full font-bold leading-tight text-white shadow-sm"
                      style={{ fontSize: "1.9cqw", padding: "0.25cqw 0.8cqw", backgroundColor: color }}
                    >
                      {p.museName}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {/* shelf plank under the characters */}
          <div
            className="mx-auto rounded-full shadow-sm"
            style={{ height: "1cqw", width: "96%", backgroundColor: "var(--desk)" }}
            aria-hidden="true"
          />
          {room.people.length > 3 && (
            <p
              className="mt-[0.8cqw] text-center font-bold text-[#35536e]"
              style={{ fontSize: "2.2cqw" }}
            >
              +{faNum(room.people.length - 3)} نفر دیگه پایین
            </p>
          )}
        </div>
      )}

      {/* plant */}
      <div className="absolute" style={{ right: "2.5%", bottom: "4%", width: "9%" }} aria-hidden="true">
        <svg viewBox="0 0 60 80" className="block h-auto w-full">
          <g className="sway">
            <path d="M30 52C18 40 12 26 14 10c12 4 18 16 16 42Z" fill="#22a06b" />
            <path d="M30 52c12-12 18-26 16-42-12 4-18 16-16 42Z" fill="#2fbf82" />
            <path d="M30 54c-2-16 0-30 6-42 6 12 4 28-6 42Z" fill="#178a57" />
          </g>
          <path d="M14 54h32l-4 22H18Z" fill="#c96f4a" />
          <rect x="12" y="50" width="36" height="6" rx="3" fill="#b25a38" />
        </svg>
      </div>

      {/* floor lamp */}
      <div className="absolute" style={{ left: "3%", bottom: "3%", width: "8%" }} aria-hidden="true">
        {lampOn && (
          <div
            className="lamp-glow absolute left-1/2 top-0 -translate-x-1/2 rounded-full"
            style={{
              width: "16cqw",
              height: "16cqw",
              background: "radial-gradient(circle, rgba(255,214,120,0.75), transparent 65%)",
            }}
          />
        )}
        <svg viewBox="0 0 50 90" className="relative block h-auto w-full">
          <path d="M14 26 25 4l11 22Z" fill={lampOn ? "#ffd678" : "#e8eef4"} />
          <rect x="23.6" y="26" width="2.8" height="54" fill="#7a8a99" />
          <ellipse cx="25" cy="84" rx="13" ry="4" fill="#7a8a99" />
        </svg>
      </div>

      {/* portal halo behind the main Muse */}
      <div
        className="portal-spin absolute left-1/2 rounded-full"
        style={{
          top: "63%",
          width: "34cqw",
          height: "34cqw",
          transform: "translate(-50%,-50%)",
          background: `conic-gradient(from 0deg, transparent 0deg, ${accent}55 60deg, transparent 130deg, #22c55e44 200deg, transparent 270deg, ${accent}44 330deg, transparent 360deg)`,
          WebkitMask: "radial-gradient(circle, transparent 58%, black 60%, black 78%, transparent 80%)",
          mask: "radial-gradient(circle, transparent 58%, black 60%, black 78%, transparent 80%)",
        }}
        aria-hidden="true"
      />

      {/* speech bubble: what the main Muse is doing */}
      <div
        className="bubble-pop absolute left-1/2 z-10 -translate-x-1/2 rounded-[2.4cqw] bg-white px-[2.6cqw] py-[1.6cqw] text-center shadow-lg"
        style={{ top: "24.5%", width: "44%" }}
        role="status"
        aria-label={`کار فعلی میوز اصلی: ${museTask}`}
      >
        <p className="font-bold leading-snug text-[#16324f]" style={{ fontSize: "3.15cqw" }}>
          {museTask}
          {museStatus === "working" && (
            <span className="mr-[0.8cqw] inline-flex gap-[0.5cqw]" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="typing-dot inline-block rounded-full"
                  style={{ width: "0.9cqw", height: "0.9cqw", backgroundColor: accent, animationDelay: `${i * 0.18}s` }}
                />
              ))}
            </span>
          )}
        </p>
        <div
          className="absolute left-1/2 -translate-x-1/2 rotate-45 bg-white"
          style={{ bottom: "-1.1cqw", width: "2.4cqw", height: "2.4cqw" }}
          aria-hidden="true"
        />
      </div>

      {/* the owner, standing in the room */}
      {s?.ownerName && (
        <button
          type="button"
          onClick={() => onSelect({ kind: "main" })}
          aria-label={`کاراکتر ${s.ownerName}، صاحب اتاق`}
          className="absolute z-10 -translate-x-1/2 text-center transition-transform active:scale-[0.98]"
          style={{ left: "31.5%", top: "37%", width: "9.5%" }}
        >
          <span className="float-slow block" style={{ animationDelay: "0.4s" }}>
            <OwnerFigure ownerName={s.ownerName} accent={accent} />
          </span>
          <span
            className="mt-[0.6cqw] inline-block whitespace-nowrap rounded-full bg-[#16324f]/85 font-bold leading-tight text-white shadow-md"
            style={{ fontSize: "2.35cqw", padding: "0.4cqw 1.4cqw" }}
          >
            {s.ownerName}
          </span>
        </button>
      )}

      {/* subagent desks */}
      {room.agents.slice(0, 4).map((a, i) => (
        <Desk
          key={a.id}
          name={a.name}
          plate={a.project || "بدون پروژه"}
          task={a.task}
          status={a.status}
          accent={a.color}
          selected={selection.kind === "agent" && selection.id === a.id}
          style={AGENT_SLOTS[i] ?? AGENT_SLOTS[0]!}
          onSelect={() => onSelect({ kind: "agent", id: a.id })}
        />
      ))}
      {/* main Muse desk */}
      <Desk
        main
        name={museName}
        plate={s?.ownerName ? `میز ${museName}` : "میز اصلی"}
        status={museStatus}
        accent={accent}
        selected={selection.kind === "main"}
        style={{ left: "50%", top: "69%", width: "33%" }}
        onSelect={() => onSelect({ kind: "main" })}
      />
      {room.agents.length === 0 && (
        <p
          className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/75 font-medium text-[#5b7a99] shadow-sm"
          style={{ bottom: "2.5%", fontSize: "2.8cqw", padding: "0.5cqw 2.4cqw" }}
        >
          ساب‌ایجنتی سر کار نیست
        </p>
      )}
      {room.agents.length > 4 && (
        <p
          className="absolute whitespace-nowrap rounded-full bg-white/85 font-bold text-[#16324f] shadow-sm"
          style={{ right: "3%", bottom: "2.5%", fontSize: "2.7cqw", padding: "0.5cqw 2.2cqw" }}
        >
          +{faNum(room.agents.length - 4)} ساب‌ایجنت دیگه پایین
        </p>
      )}
    </div>
  );
}

function Pill({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold"
      style={{ backgroundColor: `${color}1f`, color }}
    >
      <StatusDot color={color} />
      {label}
    </span>
  );
}

function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <div
      className="h-2 overflow-hidden rounded-full bg-[var(--border)]/50"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`پیشرفت ${faNum(value)} درصد`}
    >
      <div
        className="progress-shimmer h-full rounded-full transition-all duration-700"
        style={{
          width: `${value}%`,
          backgroundImage: `linear-gradient(90deg, ${color}, ${color}b3, ${color})`,
        }}
      />
    </div>
  );
}

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "mb-1 block text-sm font-bold text-[var(--dim)]";

function MainForm({
  initial,
  saving,
  onSave,
}: {
  initial: { ownerName: string; museName: string; museStatus: MuseStatus; museTask: string };
  saving: boolean;
  onSave: (v: typeof initial) => void;
}) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState("");
  return (
    <form
      className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.museName.trim()) {
          setError("اسم میوز رو بنویس.");
          return;
        }
        setError("");
        onSave({ ...v, museName: v.museName.trim() });
      }}
    >
      <div>
        <label className={labelCls} htmlFor="owner-name">اسم تو</label>
        <input
          {...FIELDS.updateMuse.ownerName}
          id="owner-name"
          className={inputCls}
          value={v.ownerName}
          onChange={(e) => setV({ ...v, ownerName: e.target.value })}
          placeholder="مثلاً ریک سانچز"
        />
      </div>
      <div>
        <label className={labelCls} htmlFor="muse-name">اسم میوز اصلی</label>
        <input
          {...FIELDS.updateMuse.museName}
          id="muse-name"
          className={inputCls}
          value={v.museName}
          onChange={(e) => setV({ ...v, museName: e.target.value })}
          placeholder="میوز"
        />
      </div>
      <div>
        <label className={labelCls} htmlFor="muse-status">وضعیت</label>
        <select
          id="muse-status"
          className={inputCls}
          value={v.museStatus}
          onChange={(e) => setV({ ...v, museStatus: e.target.value as MuseStatus })}
        >
          {Object.entries(MUSE_STATUS).map(([value, s]) => (
            <option key={value} value={value}>{s.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor="muse-task">الان داره چه کار می‌کنه؟</label>
        <input
          {...FIELDS.updateMuse.museTask}
          id="muse-task"
          className={inputCls}
          value={v.museTask}
          onChange={(e) => setV({ ...v, museTask: e.target.value })}
          placeholder="یک جمله کوتاه"
        />
      </div>
      {error && <p className="text-sm font-bold text-red-500 sm:col-span-2" role="alert">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="rounded-xl bg-[var(--accent)] px-4 py-2 font-bold text-[var(--on-accent)] disabled:opacity-50 sm:col-span-2"
      >
        {saving ? "در حال ذخیره…" : "ذخیره میوز اصلی"}
      </button>
    </form>
  );
}

/** First-run setup so anyone can launch their own room in under a minute. */
function SetupWizard({
  saving,
  onSave,
}: {
  saving: boolean;
  onSave: (v: {
    ownerName: string;
    museName: string;
    museTask: string;
    projectName: string;
    person: string;
    personMuse: string;
  }) => void;
}) {
  const [v, setV] = useState({
    ownerName: "",
    museName: "میوز",
    museTask: "",
    projectName: "",
    person: "",
    personMuse: "",
  });
  const [error, setError] = useState("");
  return (
    <form
      className="grid gap-4 rounded-3xl border-2 border-[var(--accent)] bg-[var(--surface)] p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.museName.trim()) {
          setError("اسم میوزت رو بنویس تا اتاق ساخته بشه.");
          return;
        }
        setError("");
        onSave({ ...v, museName: v.museName.trim() });
      }}
    >
      <div>
        <h2 className="text-xl font-black">اتاق کار خودت رو بساز</h2>
        <p className="mt-1 text-sm leading-7 text-[var(--dim)]">
          سه قدم کوتاهه؛ بعدش میوزت هر ساعت وضعیت واقعی رو خودش به‌روز می‌کنه و
          همه‌چیز از همین صفحه قابل ویرایشه.
        </p>
      </div>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 font-black">۱. تو و میوزت</legend>
        <div>
          <label className={labelCls} htmlFor="setup-owner">اسم تو</label>
          <input
            {...FIELDS.seedRoom.ownerName}
            id="setup-owner"
            className={inputCls}
            value={v.ownerName}
            onChange={(e) => setV({ ...v, ownerName: e.target.value })}
            placeholder="اسمت"
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="setup-muse">اسم میوزت</label>
          <input
            {...FIELDS.seedRoom.museName}
            id="setup-muse"
            className={inputCls}
            value={v.museName}
            onChange={(e) => setV({ ...v, museName: e.target.value })}
            placeholder="میوز"
          />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="setup-task">الان داره چه کار می‌کنه؟</label>
          <input
            {...FIELDS.seedRoom.museTask}
            id="setup-task"
            className={inputCls}
            value={v.museTask}
            onChange={(e) => setV({ ...v, museTask: e.target.value })}
            placeholder="یک جمله کوتاه"
          />
        </div>
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 font-black">۲. اولین پروژه (اختیاری)</legend>
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="setup-project">اسم پروژه</label>
          <input
            {...FIELDS.seedRoom.projects.name}
            id="setup-project"
            className={inputCls}
            value={v.projectName}
            onChange={(e) => setV({ ...v, projectName: e.target.value })}
            placeholder="پروژه‌ای که الان روش کار می‌کنید"
          />
        </div>
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 font-black">۳. اولین آدم متصل (اختیاری)</legend>
        <div>
          <label className={labelCls} htmlFor="setup-person">اسم شخص</label>
          <input
            {...FIELDS.seedRoom.people.name}
            id="setup-person"
            className={inputCls}
            value={v.person}
            onChange={(e) => setV({ ...v, person: e.target.value })}
            placeholder="با کی در ارتباطی؟"
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="setup-person-muse">اسم میوزش</label>
          <input
            {...FIELDS.seedRoom.people.museName}
            id="setup-person-muse"
            className={inputCls}
            value={v.personMuse}
            onChange={(e) => setV({ ...v, personMuse: e.target.value })}
            placeholder="مثلاً Archer"
          />
        </div>
      </fieldset>
      {error && <p className="text-sm font-bold text-red-500" role="alert">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-black text-[var(--on-accent)] disabled:opacity-50"
      >
        {saving ? "در حال ساختن اتاق…" : "ساختن اتاق من"}
      </button>
    </form>
  );
}

type EditorValues = Record<string, string>;

const EDITOR_CONFIG = {
  agent: {
    title: "ساب‌ایجنت",
    fields: [
      { key: "name", label: "اسم", placeholder: "مثلاً ساب‌ایجنت مالی" },
      { key: "project", label: "پروژه", placeholder: "سر کدوم پروژه‌ست؟" },
      { key: "task", label: "الان داره چه کار می‌کنه؟", placeholder: "یک جمله کوتاه" },
    ],
    statuses: MUSE_STATUS,
  },
  person: {
    title: "آدم متصل",
    fields: [
      { key: "name", label: "اسم", placeholder: "اسم شخص" },
      { key: "museName", label: "اسم میوزش", placeholder: "مثلاً Archer" },
      { key: "note", label: "یادداشت", placeholder: "در چه موردی در ارتباطید؟" },
    ],
    statuses: PERSON_STATUS,
  },
  project: {
    title: "پروژه",
    fields: [
      { key: "name", label: "اسم پروژه", placeholder: "اسم پروژه" },
      { key: "note", label: "یادداشت", placeholder: "یک خط توضیح" },
    ],
    statuses: PROJECT_STATUS,
  },
} as const;

function Editor({
  kind,
  initial,
  saving,
  onSave,
  onCancel,
}: {
  kind: "agent" | "person" | "project";
  initial: EditorValues;
  saving: boolean;
  onSave: (v: EditorValues) => void;
  onCancel: () => void;
}) {
  const config = EDITOR_CONFIG[kind];
  const [v, setV] = useState<EditorValues>(initial);
  const [error, setError] = useState("");
  const fieldProps = (key: string) => {
    if (kind === "agent") {
      if (key === "name") return FIELDS.saveAgent.name;
      if (key === "project") return FIELDS.saveAgent.project;
      return FIELDS.saveAgent.task;
    }
    if (kind === "person") {
      if (key === "name") return FIELDS.savePerson.name;
      if (key === "museName") return FIELDS.savePerson.museName;
      return FIELDS.savePerson.note;
    }
    return key === "name" ? FIELDS.saveProject.name : FIELDS.saveProject.note;
  };
  return (
    <form
      className="grid gap-3 rounded-2xl border-2 border-[var(--accent)] bg-[var(--surface)] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.name?.trim()) {
          setError("اسم رو بنویس.");
          return;
        }
        setError("");
        onSave({ ...v, name: v.name.trim() });
      }}
    >
      <h3 className="font-black">{initial.id ? `ویرایش ${config.title}` : `${config.title} جدید`}</h3>
      {config.fields.map((f) => (
        <div key={f.key}>
          <label className={labelCls} htmlFor={`editor-${f.key}`}>{f.label}</label>
          <input
            {...fieldProps(f.key)}
            id={`editor-${f.key}`}
            className={inputCls}
            value={v[f.key] ?? ""}
            onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
            placeholder={f.placeholder}
          />
        </div>
      ))}
      <div>
        <label className={labelCls} htmlFor="editor-status">وضعیت</label>
        <select
          id="editor-status"
          className={inputCls}
          value={v.status ?? Object.keys(config.statuses)[0]}
          onChange={(e) => setV({ ...v, status: e.target.value })}
        >
          {Object.entries(config.statuses).map(([value, s]) => (
            <option key={value} value={value}>{s.label}</option>
          ))}
        </select>
      </div>
      {kind === "project" && (
        <div>
          <label className={labelCls} htmlFor="editor-progress">
            پیشرفت: {faNum(Number(v.progress ?? 0))}٪
          </label>
          <input
            {...FIELDS.saveProject.progress}
            id="editor-progress"
            type="range"
            className="w-full accent-[var(--accent)]"
            value={v.progress ?? "0"}
            onChange={(e) => setV({ ...v, progress: e.target.value })}
          />
        </div>
      )}
      {kind === "person" && (
        <div>
          <label className={labelCls} htmlFor="editor-look">ظاهر کاراکترش توی اتاق</label>
          <select
            id="editor-look"
            className={inputCls}
            value={v.look ?? "none"}
            onChange={(e) => setV({ ...v, look: e.target.value })}
          >
            {Object.entries(LOOK_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
      )}
      {(kind === "agent" || kind === "person") && (
        <div>
          <span className={labelCls}>{kind === "agent" ? "رنگ میز" : "رنگ کاراکتر"}</span>
          <div className="flex gap-2">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`رنگ ${c}`}
                aria-pressed={(v.color ?? PALETTE[0]) === c}
                onClick={() => setV({ ...v, color: c })}
                className="h-9 w-9 rounded-full"
                style={{
                  backgroundColor: c,
                  outline: (v.color ?? PALETTE[0]) === c ? "3px solid var(--text)" : "none",
                  outlineOffset: 2,
                }}
              />
            ))}
          </div>
        </div>
      )}
      {error && <p className="text-sm font-bold text-red-500" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-2 font-bold text-[var(--on-accent)] disabled:opacity-50"
        >
          {saving ? "در حال ذخیره…" : "ذخیره"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-[var(--border)] px-4 py-2 font-bold"
        >
          انصراف
        </button>
      </div>
    </form>
  );
}

const ACTIVITY_COLOR: Record<Room["activity"][number]["kind"], string> = {
  muse: "#0082fb",
  agent: "#22a06b",
  person: "#d94f70",
  project: "#e8830c",
  system: "#8aa5bd",
};

export function App() {
  const queryClient = useQueryClient();
  const clock = useTehranClock();
  const room = useQuery({
    queryKey: ["room"],
    queryFn: () => api.getRoom({}),
    refetchInterval: 10000,
  });
  const [selection, setSelection] = useState<Selection>({ kind: "main" });
  const [editMode, setEditMode] = useState(false);
  const [present, setPresent] = useState(false);
  const [editor, setEditor] = useState<EditorState>(null);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState<RoomTheme>(() => {
    try {
      const saved = localStorage.getItem("muse-room-theme");
      return saved === "portal" || saved === "night" ? saved : "muse";
    } catch {
      return "muse";
    }
  });
  const pickTheme = (t: RoomTheme) => {
    setTheme(t);
    try {
      localStorage.setItem("muse-room-theme", t);
    } catch {
      /* theme just won't persist */
    }
  };

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["room"] });
  const fail = (what: string) => (error: Error) =>
    setNotice(`${what} نشد: ${error.message}`);

  const refresh = useMutation({
    mutationFn: () => api.requestRefresh({}),
    onSuccess: (r) =>
      setNotice(
        r.ok
          ? "از میوز خواستم وضعیت الان رو تازه کنه؛ چند لحظه دیگه اتاق به‌روز می‌شه."
          : `به‌روزرسانی شروع نشد: ${r.error ?? "خطای نامشخص"}`,
      ),
    onError: fail("به‌روزرسانی"),
  });
  const seed = useMutation({
    mutationFn: (v: {
      ownerName: string;
      museName: string;
      museTask: string;
      projectName: string;
      person: string;
      personMuse: string;
    }) =>
      api.seedRoom({
        ownerName: v.ownerName,
        museName: v.museName,
        museStatus: v.museTask ? "working" : "idle",
        museTask: v.museTask,
        agents: [],
        people: v.person.trim()
          ? [{ name: v.person.trim(), museName: v.personMuse.trim(), note: "", status: "connected" as const, look: "hat" as const, color: "#d94f70" }]
          : [],
        projects: v.projectName.trim()
          ? [{ name: v.projectName.trim(), status: "active" as const, note: "", progress: 0 }]
          : [],
      }),
    onSuccess: () => setNotice("اتاقت ساخته شد؛ خوش اومدی!"),
    onError: fail("ساختن اتاق"),
    onSettled: invalidate,
  });
  const updateMuse = useMutation({
    mutationFn: (v: { ownerName: string; museName: string; museStatus: MuseStatus; museTask: string }) =>
      api.updateMuse(v),
    onSuccess: () => setNotice("ذخیره شد."),
    onError: fail("ذخیره"),
    onSettled: invalidate,
  });
  const saveAgent = useMutation({
    mutationFn: (v: EditorValues) =>
      api.saveAgent({
        id: v.id ? Number(v.id) : null,
        name: v.name ?? "",
        project: v.project ?? "",
        task: v.task ?? "",
        status: (v.status as MuseStatus) ?? "working",
        color: v.color ?? PALETTE[0]!,
      }),
    onSuccess: () => { setEditor(null); setNotice("ذخیره شد."); },
    onError: fail("ذخیره ساب‌ایجنت"),
    onSettled: invalidate,
  });
  const deleteAgent = useMutation({
    mutationFn: (id: number) => api.deleteAgent({ id }),
    onSuccess: () => setSelection({ kind: "main" }),
    onError: fail("حذف ساب‌ایجنت"),
    onSettled: invalidate,
  });
  const savePerson = useMutation({
    mutationFn: (v: EditorValues) =>
      api.savePerson({
        id: v.id ? Number(v.id) : null,
        name: v.name ?? "",
        museName: v.museName ?? "",
        note: v.note ?? "",
        status: (v.status as Person["status"]) ?? "connected",
        look: (v.look as PersonLook) ?? "none",
        color: v.color ?? PALETTE[0]!,
      }),
    onSuccess: () => { setEditor(null); setNotice("ذخیره شد."); },
    onError: fail("ذخیره آدم"),
    onSettled: invalidate,
  });
  const deletePerson = useMutation({
    mutationFn: (id: number) => api.deletePerson({ id }),
    onSuccess: () => setSelection({ kind: "main" }),
    onError: fail("حذف آدم"),
    onSettled: invalidate,
  });
  const saveProject = useMutation({
    mutationFn: (v: EditorValues) =>
      api.saveProject({
        id: v.id ? Number(v.id) : null,
        name: v.name ?? "",
        note: v.note ?? "",
        status: (v.status as Project["status"]) ?? "active",
        progress: Math.min(100, Math.max(0, Number(v.progress ?? 0) || 0)),
      }),
    onSuccess: () => { setEditor(null); setNotice("ذخیره شد."); },
    onError: fail("ذخیره پروژه"),
    onSettled: invalidate,
  });
  const deleteProject = useMutation({
    mutationFn: (id: number) => api.deleteProject({ id }),
    onSuccess: () => setSelection({ kind: "main" }),
    onError: fail("حذف پروژه"),
    onSettled: invalidate,
  });
  const importRoom = useMutation({
    mutationFn: (payload: Parameters<typeof api.importRoom>[0]) => api.importRoom(payload),
    onSuccess: () => setNotice("پیکربندی اتاق وارد شد."),
    onError: fail("وارد کردن پیکربندی"),
    onSettled: invalidate,
  });

  const data = room.data;
  const settings = data?.settings ?? null;
  const stale =
    settings !== null && clock.now - new Date(settings.updatedAt).getTime() > 70 * 60000;

  const detail = (() => {
    if (!data) return null;
    if (selection.kind === "agent") {
      const a = data.agents.find((x) => x.id === selection.id);
      if (a)
        return {
          title: a.name,
          pill: MUSE_STATUS[a.status],
          lines: [a.project && `پروژه: ${a.project}`, a.task].filter(Boolean) as string[],
          foot: `آخرین تغییر: ${formatTime(a.updatedAt)}`,
          figure: a.color as string | null,
          personLook: null as PersonLook | null,
          personStatus: null as Person["status"] | null,
          working: a.status === "working",
          progress: null as number | null,
        };
    }
    if (selection.kind === "person") {
      const p = data.people.find((x) => x.id === selection.id);
      if (p)
        return {
          title: p.name,
          pill: PERSON_STATUS[p.status],
          lines: [p.museName && `میوزش: ${p.museName}`, p.note].filter(Boolean) as string[],
          foot: "",
          figure: p.color as string | null,
          personLook: p.look as PersonLook | null,
          personStatus: p.status as Person["status"] | null,
          working: p.status === "connected",
          progress: null as number | null,
        };
    }
    if (selection.kind === "project") {
      const p = data.projects.find((x) => x.id === selection.id);
      if (p)
        return {
          title: p.name,
          pill: PROJECT_STATUS[p.status],
          lines: [p.note].filter(Boolean),
          foot: "",
          figure: null as string | null,
          personLook: null as PersonLook | null,
          personStatus: null as Person["status"] | null,
          working: false,
          progress: p.progress as number | null,
        };
    }
    return {
      title: settings ? `${settings.museName} — میوز اصلی` : "میوز اصلی",
      pill: MUSE_STATUS[settings?.museStatus ?? "idle"],
      lines: [settings?.museTask || "هنوز کاری ثبت نشده"],
      foot: settings
        ? `آخرین به‌روزرسانی: ${relativeTime(settings.updatedAt, clock.now)} (${formatTime(settings.updatedAt)})`
        : "",
      figure: THEMES[theme].accent as string | null,
      personLook: null as PersonLook | null,
      personStatus: null as Person["status"] | null,
      working: settings?.museStatus === "working",
      progress: null as number | null,
    };
  })();

  const editorInitial = (): EditorValues => {
    if (!editor || !data) return {};
    if (editor.kind === "agent") {
      const a = data.agents.find((x) => x.id === editor.id);
      return a
        ? { id: String(a.id), name: a.name, project: a.project, task: a.task, status: a.status, color: a.color }
        : { status: "working", color: PALETTE[data.agents.length % PALETTE.length] ?? "#0082fb" };
    }
    if (editor.kind === "person") {
      const p = data.people.find((x) => x.id === editor.id);
      return p
        ? { id: String(p.id), name: p.name, museName: p.museName, note: p.note, status: p.status, look: p.look, color: p.color }
        : { status: "connected", look: AUTO_LOOKS[data.people.length % AUTO_LOOKS.length] ?? "hat", color: PALETTE[(data.people.length + 2) % PALETTE.length] ?? "#0082fb" };
    }
    const p = data.projects.find((x) => x.id === editor.id);
    return p
      ? { id: String(p.id), name: p.name, note: p.note, status: p.status, progress: String(p.progress) }
      : { status: "active", progress: "0" };
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(SHARE_PROMPT);
      setCopied(true);
    } catch {
      setNotice("کپی نشد؛ متن رو دستی انتخاب و کپی کن.");
    }
  };

  const exportConfig = () => {
    if (!data) return;
    const payload = {
      ownerName: settings?.ownerName ?? "",
      museName: settings?.museName ?? "میوز",
      museStatus: settings?.museStatus ?? "idle",
      museTask: settings?.museTask ?? "",
      agents: data.agents.map(({ name, project, task, status, color }) => ({
        name, project, task, status, color,
      })),
      people: data.people.map(({ name, museName, note, status, look, color }) => ({
        name, museName, note, status, look, color,
      })),
      projects: data.projects.map(({ name, status, note, progress }) => ({
        name, status, note, progress,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "muse-work-room.json";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("فایل پیکربندی اتاق دانلود شد؛ توی هر اسپیس دیگه‌ای می‌تونی واردش کنی.");
  };

  const onImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (typeof parsed !== "object" || parsed === null) throw new Error("bad file");
      importRoom.mutate(parsed as Parameters<typeof api.importRoom>[0]);
    } catch {
      setNotice("این فایل پیکربندی معتبر نیست؛ فایل خروجی همین اتاق رو انتخاب کن.");
    }
  };

  const stats = data
    ? [
        {
          label: "ساب‌ایجنت سر کار",
          value: data.agents.filter((a) => a.status === "working").length,
          color: "#22a06b",
        },
        {
          label: "پروژه فعال",
          value: data.projects.filter((p) => p.status === "active").length,
          color: "#0082fb",
        },
        {
          label: "آدم متصل",
          value: data.people.filter((p) => p.status === "connected").length,
          color: "#d94f70",
        },
        { label: "ساعت تهران", value: null, color: "#e8830c" },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]" dir="rtl">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className={`mx-auto w-full px-4 pb-10 pt-3 ${present ? "max-w-5xl" : "max-w-3xl"}`}>
        {/* top bar */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-2 text-base font-bold">
            <span className="truncate">
              {settings?.ownerName ? `میوزِ ${settings.ownerName}` : "اتاق کار میوز"}
            </span>
            {settings && (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  stale ? "bg-amber-500/15 text-amber-600" : "bg-emerald-500/15 text-emerald-600"
                }`}
                role="status"
                aria-label={`آخرین به‌روزرسانی ${relativeTime(settings.updatedAt, clock.now)}`}
              >
                <StatusDot color={stale ? "#e8830c" : "#22a06b"} working={!stale} />
                {relativeTime(settings.updatedAt, clock.now)}
              </span>
            )}
          </p>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => refresh.mutate()}
              disabled={refresh.isPending}
              aria-label="به‌روزرسانی وضعیت از میوز"
              className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            >
              {refresh.isPending ? "…" : "↻ به‌روزرسانی"}
            </button>
            <button
              type="button"
              onClick={() => setPresent(!present)}
              aria-pressed={present}
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-bold"
            >
              {present ? "خروج از ارائه" : "حالت ارائه"}
            </button>
            {!present && (
              <button
                type="button"
                onClick={() => { setEditMode(!editMode); setEditor(null); }}
                aria-pressed={editMode}
                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-bold"
              >
                {editMode ? "تمام" : "ویرایش"}
              </button>
            )}
          </div>
        </div>

        {/* theme picker */}
        {!present && (
          <div className="mb-3 flex items-center gap-2" role="group" aria-label="تم اتاق">
            <span className="text-sm font-bold text-[var(--dim)]">تم اتاق:</span>
            {(Object.keys(THEMES) as RoomTheme[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => pickTheme(t)}
                aria-pressed={theme === t}
                className={`rounded-full px-3 py-1 text-sm font-bold ${
                  theme === t
                    ? "text-white"
                    : "border border-[var(--border)] bg-[var(--surface)]"
                }`}
                style={theme === t ? { backgroundColor: THEMES[t].accent } : undefined}
              >
                {THEMES[t].label}
              </button>
            ))}
          </div>
        )}

        {notice && (
          <p role="status" className="mb-3 rounded-xl bg-[var(--surface)] px-4 py-2 text-sm font-medium">
            {notice}
          </p>
        )}
        {stale && !present && (
          <p className="mb-3 rounded-xl bg-amber-500/15 px-4 py-2 text-sm font-bold text-amber-700 dark:text-amber-400">
            از آخرین به‌روزرسانی بیشتر از یک ساعت گذشته؛ دکمه «به‌روزرسانی» رو بزن تا میوز وضعیت الان رو بیاره.
          </p>
        )}

        {room.isPending && <p className="py-16 text-center font-bold">در حال باز کردن در اتاق…</p>}
        {room.error && (
          <div className="py-16 text-center">
            <p className="font-bold">اتاق باز نشد.</p>
            <button
              type="button"
              onClick={() => room.refetch()}
              className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-bold text-[var(--on-accent)]"
            >
              دوباره تلاش کن
            </button>
          </div>
        )}

        {data && !settings && !present && (
          <section aria-label="راه‌اندازی اتاق" className="mb-4">
            <SetupWizard saving={seed.isPending} onSave={(v) => seed.mutate(v)} />
          </section>
        )}

        {data && (
          <>
            <Scene room={data} selection={selection} onSelect={setSelection} theme={theme} clock={clock} />

            {/* live stats */}
            <section aria-label="آمار زنده اتاق" className="mt-3 grid grid-cols-4 gap-2">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-2 py-2.5 text-center"
                >
                  <p className="text-xl font-black leading-none" style={{ color: stat.color }}>
                    {stat.value === null ? clock.label : faNum(stat.value)}
                  </p>
                  <p className="mt-1 text-xs font-bold text-[var(--dim)]">{stat.label}</p>
                </div>
              ))}
            </section>

            {/* detail of whatever is tapped */}
            {detail && (
              <section
                aria-label={`جزئیات ${detail.title}`}
                className="mt-3 flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
              >
                {selection.kind === "main" && settings?.ownerName && (
                  <div className="w-8 shrink-0" aria-hidden="true">
                    <OwnerFigure ownerName={settings.ownerName} accent={THEMES[theme].accent} />
                  </div>
                )}
                {detail.figure && (
                  <div className="w-11 shrink-0" aria-hidden="true">
                    {detail.personLook && detail.personStatus ? (
                      <PersonFigure look={detail.personLook} color={detail.figure} status={detail.personStatus} />
                    ) : (
                      <MuseFigure accent={detail.figure} working={detail.working} />
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-black leading-snug">{detail.title}</h2>
                  {detail.lines.map((line, i) => (
                    <p key={i} className="text-sm leading-7 text-[var(--dim)]">{line}</p>
                  ))}
                  {detail.progress !== null && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex-1">
                        <ProgressBar value={detail.progress} color={detail.pill.color} />
                      </div>
                      <span className="text-sm font-black" style={{ color: detail.pill.color }}>
                        {faNum(detail.progress)}٪
                      </span>
                    </div>
                  )}
                  {detail.foot && <p className="mt-1 text-xs text-[var(--dim)]">{detail.foot}</p>}
                </div>
                <Pill label={detail.pill.label} color={detail.pill.color} />
              </section>
            )}

            {!present && (
              <>
                {/* main Muse edit */}
                {settings && editMode && (
                  <section aria-label="تنظیم میوز اصلی" className="mt-4">
                    <MainForm
                      key="edit"
                      initial={{
                        ownerName: settings.ownerName,
                        museName: settings.museName,
                        museStatus: settings.museStatus,
                        museTask: settings.museTask,
                      }}
                      saving={updateMuse.isPending}
                      onSave={(v) => updateMuse.mutate(v)}
                    />
                  </section>
                )}

                {editor && (
                  <section aria-label="ویرایش" className="mt-4">
                    <Editor
                      key={`${editor.kind}-${editor.id ?? "new"}`}
                      kind={editor.kind}
                      initial={editorInitial()}
                      saving={saveAgent.isPending || savePerson.isPending || saveProject.isPending}
                      onCancel={() => setEditor(null)}
                      onSave={(v) => {
                        if (editor.kind === "agent") saveAgent.mutate(v);
                        else if (editor.kind === "person") savePerson.mutate(v);
                        else saveProject.mutate(v);
                      }}
                    />
                  </section>
                )}

                {/* timeline */}
                <section aria-label="تایم‌لاین فعالیت‌ها" className="mt-6">
                  <h2 className="mb-2 text-lg font-black">تایم‌لاین اتاق</h2>
                  {data.activity.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">
                      هنوز فعالیتی ثبت نشده؛ با اولین به‌روزرسانی، اینجا پر می‌شه.
                    </p>
                  ) : (
                    <ol className="relative grid gap-0 border-r-2 border-dashed border-[var(--border)] pr-5">
                      {data.activity.slice(0, 12).map((a) => (
                        <li key={a.id} className="relative py-1.5">
                          <span
                            className="absolute top-3.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg)]"
                            style={{ right: "-1.42rem", backgroundColor: ACTIVITY_COLOR[a.kind] }}
                            aria-hidden="true"
                          />
                          <p className="text-sm font-medium leading-6">{a.text}</p>
                          <p className="text-xs text-[var(--dim)]">
                            {relativeTime(a.createdAt, clock.now)} · {formatTime(a.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                {/* projects */}
                <section aria-label="پروژه‌ها" className="mt-6">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-lg font-black">پروژه‌ها</h2>
                    {editMode && (
                      <button
                        type="button"
                        onClick={() => setEditor({ kind: "project", id: null })}
                        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-sm font-bold"
                      >
                        + پروژه
                      </button>
                    )}
                  </div>
                  {data.projects.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">پروژه‌ای ثبت نشده.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {data.projects.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3"
                        >
                          <button
                            type="button"
                            onClick={() => setSelection({ kind: "project", id: p.id })}
                            aria-label={`پروژه ${p.name}، پیشرفت ${faNum(p.progress)} درصد`}
                            className="block w-full text-right"
                          >
                            <span className="block font-bold leading-snug">{p.name}</span>
                            <span className="mt-1.5 flex items-center justify-between">
                              <Pill label={PROJECT_STATUS[p.status].label} color={PROJECT_STATUS[p.status].color} />
                              <span className="text-sm font-black" style={{ color: PROJECT_STATUS[p.status].color }}>
                                {faNum(p.progress)}٪
                              </span>
                            </span>
                            <span className="mt-2 block">
                              <ProgressBar value={p.progress} color={PROJECT_STATUS[p.status].color} />
                            </span>
                          </button>
                          {editMode && (
                            <div className="mt-2 flex gap-2 text-sm font-bold">
                              <button type="button" onClick={() => setEditor({ kind: "project", id: p.id })} aria-label={`ویرایش پروژه ${p.name}`} className="text-[var(--accent)]">
                                ویرایش
                              </button>
                              <button type="button" onClick={() => deleteProject.mutate(p.id)} aria-label={`حذف پروژه ${p.name}`} className="text-red-500">
                                حذف
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* subagents */}
                <section aria-label="ساب‌ایجنت‌ها" className="mt-6">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-lg font-black">ساب‌ایجنت‌ها</h2>
                    {editMode && (
                      <button
                        type="button"
                        onClick={() => setEditor({ kind: "agent", id: null })}
                        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-sm font-bold"
                      >
                        + ساب‌ایجنت
                      </button>
                    )}
                  </div>
                  {data.agents.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">الان ساب‌ایجنتی سر کار نیست.</p>
                  ) : (
                    <ul className="grid gap-2">
                      {data.agents.map((a) => (
                        <li
                          key={a.id}
                          className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
                        >
                          <span className="w-10 shrink-0" aria-hidden="true">
                            <MuseFigure accent={a.color} working={a.status === "working"} sleeping={a.status === "idle"} />
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelection({ kind: "agent", id: a.id })}
                            aria-label={`ساب‌ایجنت ${a.name}`}
                            className="min-w-0 flex-1 text-right"
                          >
                            <span className="block font-bold leading-snug">
                              {a.name}
                              {a.project && <span className="font-medium text-[var(--dim)]"> · {a.project}</span>}
                            </span>
                            {a.task && <span className="block text-sm leading-snug text-[var(--dim)]">{a.task}</span>}
                          </button>
                          <Pill label={MUSE_STATUS[a.status].label} color={MUSE_STATUS[a.status].color} />
                          {editMode && (
                            <span className="flex shrink-0 gap-2 text-sm font-bold">
                              <button type="button" onClick={() => setEditor({ kind: "agent", id: a.id })} aria-label={`ویرایش ${a.name}`} className="text-[var(--accent)]">
                                ویرایش
                              </button>
                              <button type="button" onClick={() => deleteAgent.mutate(a.id)} aria-label={`حذف ${a.name}`} className="text-red-500">
                                حذف
                              </button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* people */}
                <section aria-label="آدم‌های متصل" className="mt-6">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-lg font-black">آدم‌های متصل</h2>
                    {editMode && (
                      <button
                        type="button"
                        onClick={() => setEditor({ kind: "person", id: null })}
                        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-sm font-bold"
                      >
                        + آدم
                      </button>
                    )}
                  </div>
                  {data.people.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">کسی ثبت نشده.</p>
                  ) : (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {data.people.map((p, i) => (
                        <li
                          key={p.id}
                          className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
                        >
                          <span className="w-11 shrink-0" aria-hidden="true">
                            <PersonFigure
                              look={p.look === "none" ? (AUTO_LOOKS[i % AUTO_LOOKS.length] ?? "hat") : p.look}
                              color={p.color && p.color.toUpperCase() !== "#0082FB" ? p.color : (PALETTE[(i + 2) % PALETTE.length] ?? "#0082fb")}
                              status={p.status}
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelection({ kind: "person", id: p.id })}
                            aria-label={`${p.name}`}
                            className="min-w-0 flex-1 text-right"
                          >
                            <span className="block font-bold leading-snug">{p.name}</span>
                            <span className="block text-sm leading-snug text-[var(--dim)]">
                              {[p.museName && `میوزش: ${p.museName}`, p.note].filter(Boolean).join(" · ")}
                            </span>
                          </button>
                          <Pill label={PERSON_STATUS[p.status].label} color={PERSON_STATUS[p.status].color} />
                          {editMode && (
                            <span className="flex shrink-0 gap-2 text-sm font-bold">
                              <button type="button" onClick={() => setEditor({ kind: "person", id: p.id })} aria-label={`ویرایش ${p.name}`} className="text-[var(--accent)]">
                                ویرایش
                              </button>
                              <button type="button" onClick={() => deletePerson.mutate(p.id)} aria-label={`حذف ${p.name}`} className="text-red-500">
                                حذف
                              </button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* share / GitHub / anyone can launch their own */}
                <details className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  <summary className="cursor-pointer font-black">
                    راه‌اندازی برای بقیه و انتشار روی گیت‌هاب
                  </summary>
                  <div className="mt-3 grid gap-4 text-sm leading-7 text-[var(--dim)]">
                    <div>
                      <h3 className="font-black text-[var(--text)]">هرکسی اتاق خودش رو بسازه</h3>
                      <p>
                        این متن رو به هرکسی بده تا بده به میوز خودش؛ اتاقش با داده‌های خودش ساخته
                        می‌شه و هر ساعت خودکار به‌روز می‌شه:
                      </p>
                      <p className="mt-2 rounded-xl bg-[var(--bg)] px-3 py-2 text-[var(--text)]">{SHARE_PROMPT}</p>
                      <button
                        type="button"
                        onClick={copyPrompt}
                        className="mt-3 rounded-full bg-[var(--accent)] px-4 py-1.5 font-bold text-[var(--on-accent)]"
                      >
                        {copied ? "کپی شد ✓" : "کپی متن راه‌اندازی"}
                      </button>
                    </div>
                    <div>
                      <h3 className="font-black text-[var(--text)]">ریپوی پابلیک روی گیت‌هاب</h3>
                      <p>
                        سورس اتاق روی گیت‌هاب منتشره و هر آپدیت عمومی‌ای خودکار روش اعمال می‌شه؛
                        بقیه فورکش می‌کنن، اسپیس خودشون رو از روش می‌سازن و با فرم راه‌اندازی
                        اتاقشون رو پر می‌کنن. هیچ داده شخصی‌ای توی ریپو نیست.
                      </p>
                      <a
                        href="https://github.com/m4tinbeigi-official/muse-room"
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block rounded-full bg-[var(--accent)] px-4 py-1.5 font-bold text-[var(--on-accent)]"
                      >
                        دیدن ریپو در گیت‌هاب
                      </a>
                    </div>
                    <div>
                      <h3 className="font-black text-[var(--text)]">انتقال اتاق بین اسپیس‌ها</h3>
                      <p>پیکربندی فعلی رو دانلود کن یا فایل پیکربندی یک اتاق دیگه رو اینجا وارد کن:</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={exportConfig}
                          className="rounded-full border border-[var(--border)] px-4 py-1.5 font-bold text-[var(--text)]"
                        >
                          دانلود پیکربندی
                        </button>
                        <label className="cursor-pointer rounded-full border border-[var(--border)] px-4 py-1.5 font-bold text-[var(--text)]">
                          وارد کردن پیکربندی
                          <input
                            type="file"
                            accept="application/json,.json"
                            className="sr-only"
                            aria-label="وارد کردن فایل پیکربندی اتاق"
                            onChange={(e) => void onImportFile(e.target.files?.[0])}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </details>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
