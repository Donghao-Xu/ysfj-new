import {
  Award,
  Check,
  CheckCircle2,
  Crown,
  Edit3,
  Eye,
  KeyRound,
  LogOut,
  Mail,
  Mountain,
  RefreshCw,
  Shield,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAppState } from "@/context/AppContext";
import { ADMIN_EMAIL } from "@/lib/firebase";
import { loadLocalMeritProfile } from "../merit/v92MeritStore";
import { LADDER_TIERS } from "../merit/v92MeritTypes";
import { resolveCurrentActor } from "../rbac/v92RbacStore";
import { ROLE_PRESETS } from "../rbac/v92RbacTypes";

interface V92AuthEntryModalProps {
  open: boolean;
  initialMode?: "login" | "register" | "reset";
  onClose: () => void;
  onContinueAsGuest: () => void;
  onAuthenticated: () => void;
  onSignedOut?: () => void;
  onOpenAdmin?: () => void;
  onOpenMerit?: () => void;
  onNotify?: (msg: string) => void;
}

type ModalMode = "login" | "register" | "reset";

function formatAuthErr(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes("auth/operation-not-allowed")) {
    return "邮箱密码登录暂未开启，请直接使用「Google 一键登录」。";
  }
  if (msg.includes("auth/email-already-in-use")) {
    return "该邮箱已注册，请直接切换到登录。";
  }
  if (msg.includes("auth/invalid-credential") || msg.includes("auth/wrong-password") || msg.includes("auth/user-not-found")) {
    return "邮箱或密码不正确，请核对后重试。";
  }
  if (msg.includes("auth/weak-password")) {
    return "密码至少需要 6 位字符。";
  }
  if (msg.includes("auth/popup-closed-by-user")) {
    return "已取消 Google 登录窗口。";
  }
  if (msg.includes("auth/unauthorized-domain")) {
    return "当前域名暂未授权 Google 弹窗，请使用邮箱登录。";
  }
  return "认证服务暂不可用，请检查网络后重试。";
}

export function V92AuthEntryModal({
  open,
  initialMode = "login",
  onClose,
  onContinueAsGuest,
  onAuthenticated,
  onSignedOut,
  onOpenAdmin,
  onOpenMerit,
  onNotify,
}: V92AuthEntryModalProps) {
  const {
    authUser,
    profile,
    isEmailVerified,
    isAdmin,
    totalChantingMinutes,
    chantingSessionsCount,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    sendPasswordReset,
    updateDisplayName,
    signOut,
  } = useAppState();

  const [mode, setMode] = useState<ModalMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");

  const currentDisplayName =
    profile?.displayName ||
    authUser?.displayName ||
    authUser?.email?.split("@")[0] ||
    "云上行者";

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErr("");
      setInfo("");
      setEditingName(false);
      setNameInput(currentDisplayName);
    }
  }, [open, initialMode, authUser?.uid, currentDisplayName]);

  if (!open) return null;

  const isSignedInVerified = Boolean(authUser && isEmailVerified);
  const needsVerify = Boolean(authUser && !isEmailVerified);
  const isAdminEmailUnverified = Boolean(
    needsVerify && authUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

  const actor = resolveCurrentActor(authUser);
  const isPermanentAdmin = Boolean(isAdmin || actor.isSuperAdmin);
  const canOpenAdminConsole =
    isPermanentAdmin || (!actor.disabled && actor.role !== "guest" && actor.permissions.size > 0);
  const roleLabel = isPermanentAdmin
    ? "永久系统管理员（最高权限）"
    : actor.role !== "guest"
      ? ROLE_PRESETS.find((r) => r.id === actor.role)?.label || "授权分管理员"
      : "已验证行者";

  const meritProfile =
    isSignedInVerified && authUser
      ? loadLocalMeritProfile(authUser.uid, currentDisplayName)
      : null;
  const tierSpec = meritProfile
    ? LADDER_TIERS[Math.min(20, Math.max(0, meritProfile.tierLevel - 1))]
    : LADDER_TIERS[0];

  const handleSaveName = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = nameInput.trim().slice(0, 24);
    if (!cleaned) {
      setErr("名字不能为空。");
      return;
    }
    setBusy(true);
    setErr("");
    setInfo("");
    try {
      await updateDisplayName(cleaned);
      setEditingName(false);
      setInfo(`名字已更新为「${cleaned}」，并同步至个人资料、功德档案与门牌。`);
      onNotify?.(`已将名字更新为「${cleaned}」`);
    } catch {
      setErr("保存名字失败，请稍后再试。");
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutOnly = async () => {
    setBusy(true);
    setErr("");
    setInfo("");
    try {
      await signOut();
      setEditingName(false);
      if (onSignedOut) {
        onSignedOut();
      } else {
        onClose();
      }
      onNotify?.("已退出登录，当前为游客浏览模式。");
    } catch {
      setErr("退出登录失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchAccount = async () => {
    setBusy(true);
    setErr("");
    setInfo("");
    try {
      await signOut();
      setEditingName(false);
      setMode("login");
      setEmail("");
      setPassword("");
      setInfo("已退出当前账号，请登录其他用户。");
    } catch {
      setErr("切换账号失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    setInfo("");
    if (!email.includes("@")) {
      setErr("请输入有效的电子邮箱地址。");
      return;
    }
    setBusy(true);
    try {
      if (mode === "reset") {
        await sendPasswordReset(email);
        setInfo("已发送密码重置邮件，请查收邮箱。");
      } else if (mode === "register") {
        if (password.length < 6) {
          setErr("密码至少需要 6 位字符。");
          return;
        }
        await signUpWithEmail(email, password);
        setInfo("注册成功！请查收邮箱点击验证链接，完成后点击下方「我已完成验证」。");
      } else {
        const verified = await signInWithEmail(email, password);
        if (verified) {
          onAuthenticated();
        } else {
          setInfo("已登录账号，请先前往邮箱点击验证链接后再点击「我已完成验证」。");
        }
      }
    } catch (error) {
      setErr(formatAuthErr(error));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setErr("");
    setInfo("");
    setBusy(true);
    try {
      await signInWithGoogle();
      onAuthenticated();
    } catch (error) {
      setErr(formatAuthErr(error));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setBusy(true);
    setErr("");
    try {
      const ok = await refreshAuthUser();
      if (ok) {
        onAuthenticated();
      } else {
        setErr("尚未检测到验证完成，请先点击邮件中的验证链接。");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b100d]/78 p-4">
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#dfb45c]/50 bg-[#161e19] p-6 text-[#f5e9ce] shadow-2xl">
        <button
          type="button"
          aria-label="关闭账号窗口"
          onClick={onClose}
          className="absolute right-4 top-4 cursor-pointer rounded-md p-1 text-[#c5b595] hover:bg-[#26322a] hover:text-[#f8ebd0]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-[#e6be6a]">
          <Mountain className="h-5 w-5" />
          <span className="text-xs font-medium tracking-[0.2em]">
            {isSignedInVerified ? "云上梵境 · 个人中心" : "云上梵境 · 入山登记"}
          </span>
        </div>

        <h2 className="mt-2 font-serif text-2xl font-semibold tracking-[0.06em] text-[#f8ecd1]">
          {isSignedInVerified
            ? "我的账号信息"
            : needsVerify
              ? "验证您的邮箱"
              : mode === "register"
                ? "注册修行账号"
                : mode === "reset"
                  ? "重置账号密码"
                  : "登录云上梵境"}
        </h2>

        {isSignedInVerified && authUser ? (
          <div className="mt-4 space-y-3">
            {/* Profile identity card */}
            <div className="rounded-xl border border-[#dfb45c]/35 bg-[#1d2720] p-4">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-lg font-bold ${
                    isPermanentAdmin
                      ? "border-[#e6be6a] bg-[#7f2b22] text-[#f8e7c1]"
                      : "border-[#8ec198]/50 bg-[#253a2b] text-[#dff5e4]"
                  }`}
                >
                  {isPermanentAdmin ? (
                    <Crown className="h-5 w-5 text-[#f5d27a]" />
                  ) : (
                    currentDisplayName.slice(0, 1)
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-base font-semibold text-[#f8ecd1]">
                      {currentDisplayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNameInput(currentDisplayName);
                        setEditingName((v) => !v);
                        setErr("");
                        setInfo("");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#d9ae5a]/40 bg-[#28352c] px-2 py-0.5 text-[10px] text-[#f0d8a2] hover:bg-[#334438]"
                    >
                      <Edit3 className="h-3 w-3" />
                      {editingName ? "取消" : "修改名字"}
                    </button>
                  </div>
                  <div className="mt-1 truncate text-xs text-[#cfc2a7]">{authUser.email}</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                        isPermanentAdmin
                          ? "bg-[#922e25] text-[#ffe9b5]"
                          : canOpenAdminConsole
                            ? "bg-[#6d4f1d] text-[#fbe3aa]"
                            : "bg-[#24402d] text-[#c7f0d2]"
                      }`}
                    >
                      <Shield className="h-3 w-3" />
                      {roleLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Inline display name editor */}
              <form onSubmit={handleSaveName} className="mt-3 border-t border-[#d9ae5a]/20 pt-3">
                <label className="mb-1 block text-[11px] text-[#c9bc9f]">
                  设置我的名字（用于右上角、门牌与功德林展示，最多 24 字）
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={24}
                    value={nameInput}
                    onFocus={() => setEditingName(true)}
                    onChange={(e) => {
                      setEditingName(true);
                      setNameInput(e.target.value);
                    }}
                    placeholder="输入您的名字"
                    className="min-w-0 flex-1 rounded-lg border border-[#d9ae5a]/35 bg-[#101713] px-3 py-2 text-xs text-[#f6ebd4] outline-none focus:border-[#e6be6a]"
                  />
                  <button
                    type="submit"
                    disabled={busy || !nameInput.trim()}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#c9953c] px-3.5 py-2 text-xs font-semibold text-[#151d17] hover:bg-[#d8a64d] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    保存
                  </button>
                </div>
              </form>
            </div>

            {err && <div className="rounded-lg bg-[#4d201c] px-3 py-2 text-xs text-[#ffd7cf]">{err}</div>}
            {info && <div className="rounded-lg bg-[#223d2d] px-3 py-2 text-xs text-[#d6f5de]">{info}</div>}

            {/* Summary metrics */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-[#d9ae5a]/20 bg-[#121915] p-2.5">
                <div className="text-[10px] text-[#a79b83]">累计功德</div>
                <div className="mt-0.5 text-sm font-bold text-[#f3cf7a]">
                  {meritProfile?.totalMerit ?? 0} 点
                </div>
              </div>
              <div className="rounded-xl border border-[#d9ae5a]/20 bg-[#121915] p-2.5">
                <div className="text-[10px] text-[#a79b83]">当前阶梯</div>
                <div className="mt-0.5 truncate text-xs font-bold text-[#e6efd8]">
                  第 {meritProfile?.tierLevel ?? 1} 阶 · {tierSpec.name}
                </div>
              </div>
              <div className="rounded-xl border border-[#d9ae5a]/20 bg-[#121915] p-2.5">
                <div className="text-[10px] text-[#a79b83]">静修共修</div>
                <div className="mt-0.5 text-sm font-bold text-[#d8e8dc]">
                  {totalChantingMinutes} 分钟
                </div>
              </div>
            </div>
            <div className="text-center text-[10px] text-[#9b8f78]">
              账号 ID：{authUser.uid.slice(0, 12)}… · 累计记录 {chantingSessionsCount} 次共修
            </div>

            {/* Quick actions */}
            <div className="space-y-2 pt-1">
              {canOpenAdminConsole && onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#922e25] py-2.5 text-xs font-semibold text-[#ffeec7] hover:bg-[#a9382e]"
                >
                  <Crown className="h-4 w-4 text-[#f5d27a]" />
                  {isPermanentAdmin ? "进入统一管理后台（永久最高权限）" : "进入管理后台"}
                </button>
              )}

              {onOpenMerit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMerit();
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#e0b25c]/45 bg-[#2a2417] py-2 text-xs font-medium text-[#f7e2b2] hover:bg-[#38301e]"
                >
                  <Award className="h-4 w-4 text-[#e6be6a]" />
                  打开功德与静修中心
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSwitchAccount()}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d9ae5a]/35 bg-[#222d26] py-2.5 text-xs font-medium text-[#f0e1c0] hover:bg-[#2d3b32] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  切换用户
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignOutOnly()}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d9776c]/40 bg-[#361e1c] py-2.5 text-xs font-medium text-[#ffd6cf] hover:bg-[#492724] disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  退出登录
                </button>
              </div>
            </div>
          </div>
        ) : needsVerify ? (
          <>
            <p className="mt-1 text-xs leading-5 text-[#bfb297]">
              注册并验证邮箱后可累积功德点、静修天数与阶梯称号；您也可以随时退出或切换其他账号。
            </p>
            <div className="mt-4 space-y-3 rounded-xl border border-[#dfb45c]/30 bg-[#1d2720] p-4">
              <div className="flex items-start gap-2.5 text-xs text-[#e9dcc0]">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#e6be6a]" />
                <div>
                  已登录账号 <span className="font-semibold">{authUser?.email}</span>，但尚未完成邮箱验证。验证后即可开启功德记录与静修统计。
                </div>
              </div>
              {isAdminEmailUnverified && (
                <div className="rounded-lg border border-[#e6be6a]/45 bg-[#3c2717] px-3 py-2 text-xs leading-5 text-[#fde4ae]">
                  检测到永久系统管理员邮箱 <strong>{ADMIN_EMAIL}</strong>：完成邮箱验证或直接使用下方「Google 一键登录」，即可立即启用最高权限。
                </div>
              )}
              {err && <div className="rounded-lg bg-[#4d201c] px-3 py-2 text-xs text-[#ffd7cf]">{err}</div>}
              {info && <div className="rounded-lg bg-[#223d2d] px-3 py-2 text-xs text-[#d6f5de]">{info}</div>}
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckVerified}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#c9953c] py-2.5 text-xs font-semibold text-[#151c17] hover:bg-[#d8a54c] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  我已完成验证，进入寺院
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await resendVerificationEmail();
                      setInfo("已重新发送验证邮件，请查收垃圾箱或收件箱。");
                    } catch {
                      setErr("发送过于频繁，请稍后再试。");
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full cursor-pointer rounded-lg border border-[#d9ae5a]/35 bg-[#232f27] py-2 text-xs text-[#eadfc6] hover:bg-[#2d3c32]"
                >
                  重新发送验证邮件
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#8ec198]/40 bg-[#1f2f25] py-2 text-xs font-medium text-[#dff5e4] hover:bg-[#2a3f32]"
                >
                  <ShieldCheck className="h-4 w-4 text-[#8ec198]" />
                  使用 Google 一键验证登录
                </button>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSwitchAccount()}
                    className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#d9ae5a]/30 bg-[#18201b] py-2 text-xs text-[#e8dcc2] hover:bg-[#243028]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    切换账号
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSignOutOnly()}
                    className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#d9776c]/35 bg-[#321c1a] py-2 text-xs text-[#ffd6cf] hover:bg-[#442522]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    退出登录
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d6cfc0]/20 bg-[#121815] py-2 text-xs text-[#bfb39a] hover:bg-[#1e2722] hover:text-[#efe4cc]"
            >
              <Eye className="h-3.5 w-3.5" />
              先以游客身份浏览寺院
            </button>
          </>
        ) : (
          <>
            <p className="mt-1 text-xs leading-5 text-[#bfb297]">
              注册并验证邮箱后可累积功德点、静修天数与阶梯称号；非注册游客也可自由漫步游览，但不累计功德与静修时间。
            </p>
            <div className="mt-4 flex rounded-lg border border-[#d9ae5a]/25 bg-[#101613] p-1 text-xs">
              <button
                type="button"
                onClick={() => { setMode("login"); setErr(""); setInfo(""); }}
                className={`flex-1 cursor-pointer rounded-md py-1.5 font-medium transition ${
                  mode === "login" ? "bg-[#c9953c] text-[#161e19]" : "text-[#c8bba0] hover:text-[#f5e9ce]"
                }`}
              >
                账号登录
              </button>
              <button
                type="button"
                onClick={() => { setMode("register"); setErr(""); setInfo(""); }}
                className={`flex-1 cursor-pointer rounded-md py-1.5 font-medium transition ${
                  mode === "register" ? "bg-[#c9953c] text-[#161e19]" : "text-[#c8bba0] hover:text-[#f5e9ce]"
                }`}
              >
                新用户注册
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {mode === "register" && (
                <div className="rounded-lg border border-[#d9ae5a]/25 bg-[#1b241e] px-3 py-2 text-[11px] leading-4 text-[#cabda2]">
                  山门昵称与修行称号将在您入山修行后自动获得，注册时无需填写；登录后可随时在个人中心修改显示名字。
                </div>
              )}
              <div>
                <label className="mb-1 block text-[11px] text-[#c9bc9f]">电子邮箱</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-lg border border-[#d9ae5a]/30 bg-[#101713] px-3 py-2 text-xs text-[#f6ebd4] outline-none focus:border-[#e6be6a]"
                />
              </div>
              {mode !== "reset" && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] text-[#c9bc9f]">密码</label>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={() => { setMode("reset"); setErr(""); setInfo(""); }}
                        className="cursor-pointer text-[11px] text-[#e6be6a] hover:underline"
                      >
                        忘记密码？
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="至少 6 位字符"
                    className="w-full rounded-lg border border-[#d9ae5a]/30 bg-[#101713] px-3 py-2 text-xs text-[#f6ebd4] outline-none focus:border-[#e6be6a]"
                  />
                </div>
              )}

              {err && <div className="rounded-lg bg-[#4d201c] px-3 py-2 text-xs text-[#ffd7cf]">{err}</div>}
              {info && <div className="rounded-lg bg-[#223d2d] px-3 py-2 text-xs text-[#d6f5de]">{info}</div>}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#c9953c] py-2.5 text-xs font-semibold text-[#151d17] hover:bg-[#d8a64d] disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {busy
                  ? "处理中…"
                  : mode === "register"
                    ? "创建账号并发送验证邮件"
                    : mode === "reset"
                      ? "发送密码重置邮件"
                      : "登录并开启功德记录"}
              </button>
            </form>

            <div className="my-3 flex items-center gap-2 text-[10px] text-[#8f836c]">
              <span className="h-px flex-1 bg-[#d9ae5a]/20" />
              <span>或</span>
              <span className="h-px flex-1 bg-[#d9ae5a]/20" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#d9ae5a]/40 bg-[#222d26] py-2.5 text-xs font-medium text-[#f5e8cc] hover:bg-[#2d3b32] disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-[#8ec198]" />
              使用 Google 账号一键登录
            </button>

            <button
              type="button"
              onClick={onContinueAsGuest}
              className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d6cfc0]/20 bg-[#121815] py-2 text-xs text-[#bfb39a] hover:bg-[#1e2722] hover:text-[#efe4cc]"
            >
              <Eye className="h-3.5 w-3.5" />
              以游客身份进入寺院（不计功德与静修时间）
            </button>

            <p className="mt-3 text-center text-[10px] leading-4 text-[#8f846f]">
              功德不能购买，只能修行累积；所有称号为平台荣誉称号，不承诺任何现实功效。
            </p>
          </>
        )}
      </div>
    </div>
  );
}
