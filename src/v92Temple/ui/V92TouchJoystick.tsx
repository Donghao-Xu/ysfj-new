import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Footprints } from "lucide-react";

export interface TouchMoveVector {
  x: number;
  y: number;
  sprint: boolean;
}

interface V92TouchJoystickProps {
  onChange: (vec: TouchMoveVector) => void;
  className?: string;
}

const MAX_TRAVEL_PX = 36;
const DEADZONE = 0.12;

export function V92TouchJoystick({ onChange, className = "" }: V92TouchJoystickProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const sprintRef = useRef(false);
  const [active, setActive] = useState(false);
  const [sprint, setSprint] = useState(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const setKnobTransform = (dx: number, dy: number) => {
    if (!knobRef.current) return;
    knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
  };

  const resetStick = () => {
    activePointerIdRef.current = null;
    setActive(false);
    setKnobTransform(0, 0);
    onChangeRef.current({ x: 0, y: 0, sprint: sprintRef.current });
  };

  const updateFromClientPos = (clientX: number, clientY: number) => {
    let dx = clientX - centerRef.current.x;
    let dy = clientY - centerRef.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_TRAVEL_PX) {
      const scale = MAX_TRAVEL_PX / dist;
      dx *= scale;
      dy *= scale;
    }
    setKnobTransform(dx, dy);

    const rawMag = Math.min(1, dist / MAX_TRAVEL_PX);
    if (rawMag < DEADZONE) {
      onChangeRef.current({ x: 0, y: 0, sprint: sprintRef.current });
      return;
    }
    const normMag = (rawMag - DEADZONE) / (1 - DEADZONE);
    const dirX = dist > 1e-4 ? dx / Math.max(dist, 1e-4) : 0;
    const dirY = dist > 1e-4 ? dy / Math.max(dist, 1e-4) : 0;
    onChangeRef.current({
      x: dirX * normMag,
      y: -dirY * normMag,
      sprint: sprintRef.current,
    });
  };

  useEffect(() => {
    const handleBlur = () => resetStick();
    const handleVis = () => {
      if (document.hidden) resetStick();
    };
    window.addEventListener("blur", handleBlur);
    document.addEventListener("visibilitychange", handleVis);
    return () => {
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("visibilitychange", handleVis);
      onChangeRef.current({ x: 0, y: 0, sprint: false });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (activePointerIdRef.current !== null) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    activePointerIdRef.current = e.pointerId;
    setActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    resetStick();
  };

  const toggleSprint = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const next = !sprintRef.current;
    sprintRef.current = next;
    setSprint(next);
    if (activePointerIdRef.current === null) {
      onChangeRef.current({ x: 0, y: 0, sprint: next });
    }
  };

  return (
    <div
      className={`pointer-events-auto flex items-end gap-2.5 select-none touch-none ${className}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        ref={padRef}
        role="application"
        aria-label="移动虚拟摇杆"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        className={`relative flex h-[112px] w-[112px] items-center justify-center rounded-full border transition-colors touch-none ${
          active
            ? "border-[#e6be6a]/75 bg-[#171f1a]/82 shadow-[0_0_20px_rgba(224,178,92,0.22)]"
            : "border-[#e0b25c]/40 bg-[#171f1a]/62 shadow-[0_6px_18px_rgba(0,0,0,0.38)]"
        }`}
      >
        <div className="pointer-events-none absolute inset-2.5 rounded-full border border-[#e0b25c]/18" />
        <ChevronUp className="pointer-events-none absolute top-1.5 h-3.5 w-3.5 text-[#e6be6a]/65" />
        <ChevronDown className="pointer-events-none absolute bottom-1.5 h-3.5 w-3.5 text-[#e6be6a]/65" />
        <ChevronLeft className="pointer-events-none absolute left-1.5 h-3.5 w-3.5 text-[#e6be6a]/65" />
        <ChevronRight className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-[#e6be6a]/65" />

        <div
          ref={knobRef}
          className={`pointer-events-none flex h-11 w-11 items-center justify-center rounded-full border shadow-md transition-colors ${
            active
              ? "border-[#f6d992] bg-[#c9953c]/92"
              : "border-[#e6be6a]/70 bg-[#2c3830]/90"
          }`}
        >
          <div
            className={`h-2.5 w-2.5 rounded-full ${
              active ? "bg-[#171f1a]/80" : "bg-[#e6be6a]/75"
            }`}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={toggleSprint}
        aria-pressed={sprint}
        className={`flex h-10 cursor-pointer items-center gap-1 rounded-full border px-3 text-[11px] font-medium shadow-md transition touch-none ${
          sprint
            ? "border-[#f2cf7e] bg-[#c9953c] text-[#171f1a]"
            : "border-[#e0b25c]/35 bg-[#171f1a]/75 text-[#e8dcc2]"
        }`}
      >
        <Footprints className="h-3.5 w-3.5" />
        <span>快步</span>
      </button>
    </div>
  );
}
