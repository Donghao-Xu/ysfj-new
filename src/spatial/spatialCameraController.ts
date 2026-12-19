import {
  clampPitchDeg,
  normalizeYawDeg,
  type SpatialCameraPose,
  type SpatialMovementInput,
} from "@/spatial/spatialNavigation";

export type CameraControllerCallbacks = {
  onPoseLookChange: (yawDeg: number, pitchDeg: number) => void;
  onPointerLockChange: (locked: boolean) => void;
  onTogglePause: () => void;
  onResetPose: () => void;
  onInspectAnchorAtNdc?: (ndcX: number, ndcY: number) => void;
  /** Optional scene interaction trigger on KeyE; return true if handled to suppress KeyE vertical bob */
  onInteractKey?: () => boolean;
};

const MAX_LOOK_EVENT_DELTA = 180;

function clampLookDelta(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-MAX_LOOK_EVENT_DELTA, Math.min(MAX_LOOK_EVENT_DELTA, v));
}

export function computeHorizontalDragYawDeg(
  currentYawDeg: number,
  dx: number,
  sensitivity: number,
  invertHorizontalDrag: boolean,
): number {
  const delta = dx * sensitivity;
  return normalizeYawDeg(invertHorizontalDrag ? currentYawDeg + delta : currentYawDeg - delta);
}

export function computeVerticalDragPitchDeg(
  currentPitchDeg: number,
  dy: number,
  sensitivity: number,
  invertVerticalDrag: boolean,
  minDeg: number,
  maxDeg: number,
): number {
  const delta = dy * sensitivity;
  return clampPitchDeg(
    invertVerticalDrag ? currentPitchDeg + delta : currentPitchDeg - delta,
    minDeg,
    maxDeg,
  );
}

/**
 * 独立相机输入控制器（SpatialCameraController）：
 * - 桌面端：WASD / 方向键移动、Q/E 升降、Shift 加速、鼠标拖拽或 Pointer Lock 转向、Esc 退出锁定
 * - 移动端：单指在画布内滑动转向（touch-none 防止页面误滚动），配合虚拟方向垫控制移动
 * - 不劫持普通网页滚轮滚动，保证页面可正常上下浏览
 */
export class SpatialCameraController {
  private canvas: HTMLCanvasElement;
  private callbacks: CameraControllerCallbacks;
  private getPose: () => SpatialCameraPose;
  private isPaused: () => boolean;

  private keys = new Set<string>();
  private virtualInput: SpatialMovementInput = {
    forward: 0,
    right: 0,
    up: 0,
    sprint: false,
  };

  private activePointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastDragX = 0;
  private lastDragY = 0;
  private draggedDistance = 0;
  private disposed = false;
  private invertHorizontalDrag: boolean;
  private invertVerticalDrag: boolean;
  private pitchMinDeg: number;
  private pitchMaxDeg: number;
  private dragSensitivity: number;
  private touchSensitivity: number;
  private pointerLockSensitivity: number;

  constructor({
    canvas,
    getPose,
    isPaused,
    callbacks,
    invertHorizontalDrag = false,
    invertVerticalDrag = false,
    pitchBounds = [-72, 72],
    dragSensitivity = 0.18,
    touchSensitivity = 0.24,
    pointerLockSensitivity = 0.14,
  }: {
    canvas: HTMLCanvasElement;
    getPose: () => SpatialCameraPose;
    isPaused: () => boolean;
    callbacks: CameraControllerCallbacks;
    invertHorizontalDrag?: boolean;
    invertVerticalDrag?: boolean;
    pitchBounds?: [number, number];
    dragSensitivity?: number;
    touchSensitivity?: number;
    pointerLockSensitivity?: number;
  }) {
    this.canvas = canvas;
    this.getPose = getPose;
    this.isPaused = isPaused;
    this.callbacks = callbacks;
    this.invertHorizontalDrag = invertHorizontalDrag;
    this.invertVerticalDrag = invertVerticalDrag;
    this.pitchMinDeg = pitchBounds[0];
    this.pitchMaxDeg = pitchBounds[1];
    this.dragSensitivity = dragSensitivity;
    this.touchSensitivity = touchSensitivity;
    this.pointerLockSensitivity = pointerLockSensitivity;

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onWindowBlur);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);

    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    this.canvas.addEventListener("mousemove", this.onPointerLockedMouseMove);
  }

  public setInvertHorizontalDrag(invert: boolean) {
    this.invertHorizontalDrag = invert;
  }

  public setInvertVerticalDrag(invert: boolean) {
    this.invertVerticalDrag = invert;
  }

  public setLookOptions({
    pitchBounds,
    dragSensitivity,
    touchSensitivity,
    pointerLockSensitivity,
  }: {
    pitchBounds?: [number, number];
    dragSensitivity?: number;
    touchSensitivity?: number;
    pointerLockSensitivity?: number;
  }) {
    if (pitchBounds) {
      this.pitchMinDeg = pitchBounds[0];
      this.pitchMaxDeg = pitchBounds[1];
    }
    if (typeof dragSensitivity === "number") {
      this.dragSensitivity = dragSensitivity;
    }
    if (typeof touchSensitivity === "number") {
      this.touchSensitivity = touchSensitivity;
    }
    if (typeof pointerLockSensitivity === "number") {
      this.pointerLockSensitivity = pointerLockSensitivity;
    }
  }

  public setVirtualMovement(next: Partial<SpatialMovementInput>) {
    this.virtualInput = { ...this.virtualInput, ...next };
  }

  public requestPointerLock() {
    if (this.disposed) return;
    if (document.pointerLockElement !== this.canvas) {
      try {
        void this.canvas.requestPointerLock?.();
      } catch {
        // Ignore if environment forbids pointer lock (e.g. restricted iframe)
      }
    }
  }

  public exitPointerLock() {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  public getMovementInput(): SpatialMovementInput {
    if (this.isPaused()) {
      return { forward: 0, right: 0, up: 0, sprint: false };
    }

    let forward = this.virtualInput.forward;
    let right = this.virtualInput.right;
    let up = this.virtualInput.up;

    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) forward += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) forward -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) right += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) right -= 1;
    if (this.keys.has("KeyE")) up += 1;
    if (this.keys.has("KeyQ")) up -= 1;

    const sprint =
      this.virtualInput.sprint ||
      this.keys.has("ShiftLeft") ||
      this.keys.has("ShiftRight");

    return {
      forward: Math.max(-1, Math.min(1, forward)),
      right: Math.max(-1, Math.min(1, right)),
      up: Math.max(-1, Math.min(1, up)),
      sprint,
    };
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const activeEl = document.activeElement as HTMLElement | null;
    if (
      activeEl &&
      (activeEl.tagName === "INPUT" ||
        activeEl.tagName === "TEXTAREA" ||
        activeEl.tagName === "SELECT" ||
        activeEl.isContentEditable)
    ) {
      return;
    }

    if (
      e.code === "ArrowUp" ||
      e.code === "ArrowDown" ||
      e.code === "ArrowLeft" ||
      e.code === "ArrowRight" ||
      e.code === "Space"
    ) {
      e.preventDefault();
    }

    if (e.code === "Space" && !e.repeat) {
      this.callbacks.onTogglePause();
      return;
    }
    if (e.code === "KeyR" && !e.repeat) {
      this.callbacks.onResetPose();
      return;
    }
    if (e.code === "KeyE" && !e.repeat && !this.isPaused()) {
      if (this.callbacks.onInteractKey?.()) {
        return;
      }
    }
    if (e.code === "Escape") {
      this.exitPointerLock();
      this.keys.clear();
      return;
    }

    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.activePointerId = null;
    this.virtualInput = { forward: 0, right: 0, up: 0, sprint: false };
  };

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.canvas;
    this.callbacks.onPointerLockChange(locked);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (document.pointerLockElement === this.canvas) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (this.activePointerId !== null) return;
    this.activePointerId = e.pointerId;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
    this.draggedDistance = 0;
    try {
      this.canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore if pointer capture is disallowed
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (
      this.activePointerId === null ||
      e.pointerId !== this.activePointerId ||
      document.pointerLockElement === this.canvas
    ) {
      return;
    }
    if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
      this.activePointerId = null;
      return;
    }
    const dx = clampLookDelta(e.clientX - this.lastDragX);
    const dy = clampLookDelta(e.clientY - this.lastDragY);
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
    this.draggedDistance += Math.hypot(dx, dy);

    if (this.isPaused()) return;
    const sensitivity =
      e.pointerType === "touch" ? this.touchSensitivity : this.dragSensitivity;
    const pose = this.getPose();
    const nextYaw = computeHorizontalDragYawDeg(
      pose.yawDeg,
      dx,
      sensitivity,
      this.invertHorizontalDrag,
    );
    const nextPitch = computeVerticalDragPitchDeg(
      pose.pitchDeg,
      dy,
      sensitivity,
      this.invertVerticalDrag,
      this.pitchMinDeg,
      this.pitchMaxDeg,
    );
    this.callbacks.onPoseLookChange(nextYaw, nextPitch);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.activePointerId !== e.pointerId) return;
    const wasClick = this.draggedDistance < 6;
    const clientX = this.dragStartX;
    const clientY = this.dragStartY;
    this.activePointerId = null;
    try {
      if (this.canvas.hasPointerCapture?.(e.pointerId)) {
        this.canvas.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (wasClick && this.callbacks.onInspectAnchorAtNdc) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
        this.callbacks.onInspectAnchorAtNdc(ndcX, ndcY);
      }
    }
  };

  private onPointerLockedMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement !== this.canvas || this.isPaused()) return;
    const moveX = clampLookDelta(e.movementX);
    const moveY = clampLookDelta(e.movementY);
    const pose = this.getPose();
    const nextYaw = computeHorizontalDragYawDeg(
      pose.yawDeg,
      moveX,
      this.pointerLockSensitivity,
      this.invertHorizontalDrag,
    );
    const nextPitch = computeVerticalDragPitchDeg(
      pose.pitchDeg,
      moveY,
      this.pointerLockSensitivity,
      this.invertVerticalDrag,
      this.pitchMinDeg,
      this.pitchMaxDeg,
    );
    this.callbacks.onPoseLookChange(nextYaw, nextPitch);
  };

  public dispose() {
    this.disposed = true;
    this.exitPointerLock();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onWindowBlur);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);

    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("mousemove", this.onPointerLockedMouseMove);
  }
}
