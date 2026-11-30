import { navItems, type NavItem } from "@/utils/constants";
import { userHasAllowedType } from "@/auth";
import { useAuthStore } from "@/stores/authStore";
import { useLocation, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import SignOutModal from "@/components/shared/SignOutModal";
import { cn } from "@/lib/utils";
import { Search, Sparkles, X } from "lucide-react";
import { useSubscriptionStatus } from "@/hooks/useSubscription";
import { PRIVATE_PATHS } from "@/utils/routePaths";
import { devSkipSubscriptionGate } from "@/utils/devSubscriptionBypass";
import {
  getPrimarySubscription,
  isFullyActiveSubscription,
  needsSubscribeAgain,
} from "@/utils/subscriptionStatus";

interface SideNavProps {
  mobileNavOpen: boolean;
  onMobileNavClose: () => void;
  /** Soft-lock during sneak peek: visible but blurred and not interactive. */
  locked?: boolean;
}

const LEARN_PATHS = new Set<string>([
  PRIVATE_PATHS.DASHBOARD,
  PRIVATE_PATHS.LEARNING_PATH,
  PRIVATE_PATHS.COURSES,
  PRIVATE_PATHS.TESTS,
  PRIVATE_PATHS.CURRICULUM_PREVIEW,
]);

function initialsFrom(user: { firstName?: string; lastName?: string; email?: string } | null) {
  const letters = [user?.firstName, user?.lastName]
    .map((part) => part?.trim().charAt(0) ?? "")
    .join("")
    .toUpperCase();
  if (letters) return letters.slice(0, 2);
  return (user?.email?.trim().charAt(0) || "R").toUpperCase();
}

const SideNav = ({
  mobileNavOpen,
  onMobileNavClose,
  locked = false,
}: SideNavProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const subscriptionStatus = useSubscriptionStatus();

  const visibleNavItems = useMemo(
    () =>
      navItems.filter((item) =>
        !item.allowedUserTypes?.length
          ? true
          : userHasAllowedType(user, item.allowedUserTypes),
      ),
    [user],
  );
  const learnItems = visibleNavItems.filter((item) => LEARN_PATHS.has(item.path));
  const accountItems = visibleNavItems.filter((item) => !LEARN_PATHS.has(item.path));
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() || "Your account";
  const initials = initialsFrom(user);

  const statusData = subscriptionStatus.data?.data;
  const subscribed = statusData?.subscribed === true;
  const primarySubscription = getPrimarySubscription(statusData);
  const primaryPlanKey = primarySubscription?.planKey ?? null;

  const promo = useMemo(() => {
    if (devSkipSubscriptionGate) return { show: false };

    if (!subscriptionStatus.isSuccess) return { show: false };

    if (!subscribed) {
      return {
        show: true,
        title: "Premium Subscription",
        description:
          "Subscribe to unlock full access to new courses and AI features.",
        cta: "Subscribe now",
      };
    }

    if (needsSubscribeAgain(primarySubscription)) {
      return { show: false };
    }

    if (
      primaryPlanKey === "monthly" &&
      isFullyActiveSubscription(primarySubscription)
    ) {
      return {
        show: true,
        title: "Upgrade your plan",
        description:
          "You're on Monthly. Upgrade to Annual to save more and keep learning.",
        cta: "Upgrade to Annual",
      };
    }

    return { show: false };
  }, [
    primarySubscription,
    primaryPlanKey,
    subscribed,
    subscriptionStatus.isSuccess,
  ]);

  useEffect(() => {
    onMobileNavClose();
  }, [location.pathname, onMobileNavClose]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onMobileNavClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen, onMobileNavClose]);

  const go = (path: string) => {
    if (locked) return;
    navigate(path);
    onMobileNavClose();
  };

  const isActive = (path: string) => location.pathname.includes(path);

  return (
    <>
      {mobileNavOpen && !locked && (
        <div
          role="presentation"
          aria-hidden
          className="fixed inset-0 z-65 bg-[#132050]/35 backdrop-blur-[2px] transition-opacity lg:hidden"
          onClick={onMobileNavClose}
        />
      )}

      <aside
        aria-hidden={locked || undefined}
        inert={locked ? true : undefined}
        className={cn(
          "fixed z-70 flex w-[min(240px,calc(100vw-1rem))] max-w-[240px] flex-col gap-4 border-r border-[#E5E3E9] bg-white p-3.5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[4px_0_24px_rgba(19,32,80,0.04)] transition-[transform,filter,opacity] duration-300 ease-out will-change-transform lg:z-50",
          "left-0 top-0 bottom-0 min-h-0 h-dvh",
          "rounded-r-lg lg:rounded-none",
          "lg:left-0 lg:w-60 lg:max-w-none lg:translate-x-0 lg:px-3 lg:py-4 lg:pointer-events-auto lg:shadow-none",
          mobileNavOpen && !locked
            ? "translate-x-0 pointer-events-auto"
            : "-translate-x-[calc(100%+8px)] pointer-events-none lg:translate-x-0 lg:pointer-events-auto",
          locked &&
            "pointer-events-none select-none opacity-55 blur-[2.5px] grayscale-[0.35] lg:pointer-events-none",
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => go(PRIVATE_PATHS.DASHBOARD)}
            className="min-w-0 text-left"
            aria-label="Go to dashboard"
          >
            <img
              src="/images/logo.svg"
              alt="RYD Learning"
              className="h-7 w-auto max-w-[9rem] object-contain object-left sm:h-8"
            />
          </button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 shrink-0 rounded-xl hover:bg-[#F8F1F8] lg:hidden"
            onClick={onMobileNavClose}
            aria-label="Close menu"
          >
            <X className="size-5" strokeWidth={2} />
          </Button>
        </div>

        <div className="mx-1 h-px shrink-0 bg-gradient-to-r from-transparent via-[#E7D5E6] to-transparent" aria-hidden />

        <div className="relative w-full shrink-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#8A7A90]"
            aria-hidden
          />
          <Input
            placeholder="Search"
            className="h-10 w-full rounded-xl border border-[#EFE6F1] bg-white pl-9 pr-3 font-inter text-sm shadow-[0_1px_2px_rgba(58,18,56,0.04)] outline-none transition-colors placeholder:text-[#A394AB] focus-visible:border-primary/30 focus-visible:ring-2 focus-visible:ring-primary/15"
          />
        </div>

        <nav className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto scrollbar-hide">
          <div className="space-y-4">
            <NavGroup label="Learn" items={learnItems} isActive={isActive} onGo={go} />
            <NavGroup label="Account" items={accountItems} isActive={isActive} onGo={go} />
          </div>

          <div className="mt-auto space-y-3">
          {promo.show ? (
            <div className="rounded-2xl bg-[linear-gradient(135deg,#f3c4e4,#e4d4ff)] p-px">
              <div className="relative overflow-hidden rounded-[15px] bg-white p-3.5">
                <span
                  className="pointer-events-none absolute -right-8 -top-10 size-28 rounded-full bg-[radial-gradient(circle,rgba(170,70,142,0.16),transparent_70%)]"
                  aria-hidden
                />
                <div className="relative flex items-start gap-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[linear-gradient(140deg,#f8e4f6,#efe6ff)] text-primary">
                    <Sparkles className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-solway text-[15px] font-bold leading-tight text-[#24182A]">
                      {"title" in promo ? promo.title : "Premium Subscription"}
                    </h3>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#6B6174]">
                      {"description" in promo
                        ? promo.description
                        : "Buy premium and get access to new courses."}
                    </p>
                  </div>
                </div>
                <Button
                  className="relative mt-3 h-9 w-full rounded-full bg-[linear-gradient(100deg,#8c16a6,#651183)] font-inter text-sm font-bold hover:brightness-110"
                  onClick={() => go(`${PRIVATE_PATHS.SETTINGS}?tab=subscription`)}
                >
                  {"cta" in promo ? promo.cta : "Upgrade to Pro"}
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex items-center gap-2.5 rounded-2xl border border-[#F0E6F1] bg-white px-2.5 py-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(145deg,#f8e4f6,#efe6ff)] font-solway text-[13px] font-bold text-[#8A2F86]">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-[#24182A]">{displayName}</p>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(true);
                  onMobileNavClose();
                }}
                className="mt-0.5 text-[12px] font-semibold text-[#8A7A90] transition hover:text-red-600"
              >
                Log out
              </button>
            </div>
          </div>
          </div>
        </nav>

        <SignOutModal isOpen={isModalOpen} setIsOpen={setIsModalOpen} />
      </aside>
    </>
  );
};

function NavGroup({
  label,
  items,
  isActive,
  onGo,
}: {
  label: string;
  items: NavItem[];
  isActive: (path: string) => boolean;
  onGo: (path: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div>
      <p className="px-2 pb-1.5 font-inter text-[10px] font-bold uppercase tracking-[0.16em] text-[#A394AB]">
        {label}
      </p>
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = isActive(item.path);
          return (
            <li key={item.path}>
              <button
                type="button"
                onClick={() => onGo(item.path)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left transition-colors",
                  active
                    ? "bg-[#FBF6FA] shadow-[inset_0_0_0_1px_#F0DCEC]"
                    : "hover:bg-[#FBF8FC]",
                )}
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-lg transition-colors",
                    active
                      ? "bg-[linear-gradient(145deg,#b24aa0,#7d2a86)] shadow-[0_6px_14px_rgba(170,70,142,0.28)]"
                      : "bg-[#F4F1F6] group-hover:bg-[#F3ECFE]",
                  )}
                >
                  <img
                    src={item.icon}
                    alt=""
                    className={cn(
                      "size-4",
                      active ? "brightness-0 invert" : "opacity-75 group-hover:opacity-100",
                    )}
                  />
                </span>
                <span
                  className={cn(
                    "truncate font-inter text-[13.5px]",
                    active ? "font-semibold text-[#3A1238]" : "font-medium text-[#3D3A48]",
                  )}
                >
                  {item.name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default SideNav;
