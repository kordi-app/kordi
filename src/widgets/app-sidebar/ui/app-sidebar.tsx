"use client";

import { useMediaQuery } from "@/shared/lib/react/use-media-query";
import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import type { ComponentProps } from "react";
import { CircleUser, Lock, LogIn, Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import type { LucideIcon } from "lucide-react";
import { KordiLogo } from "@/shared/ui/illustrations/kordi-logo";
import { Link, usePathname } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { isPublicPath } from "@/shared/config/auth";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/shared/ui/sidebar";
import { NAV_GROUPS } from "../model/nav-config";

/** Immersive screens keep navigation in a sheet in both phone orientations. */
export function AppSidebarProvider(props: ComponentProps<typeof SidebarProvider>) {
  const pathname = usePathname();
  const world = pathname === ROUTES.HOME;
  const touch = useMediaQuery("(pointer: coarse)");
  const piano = touch && pathname === ROUTES.PIANO;
  return (
    <SidebarProvider {...props} data-world-route={world || undefined} data-piano-route={piano || undefined} mobileOnTouch={world || piano}>
      {props.children}
      {(world || piano) && <MobileMenuButton />}
    </SidebarProvider>
  );
}

function MobileMenuButton() {
  const t = useTranslations("common");
  const { isMobile, openMobile, setOpenMobile } = useSidebar();
  if (!isMobile) return null;
  return (
    <button type="button" aria-label={t("menu")} aria-haspopup="dialog" aria-expanded={openMobile}
      {...secondaryTouchButton}
      onClick={() => setOpenMobile(true)}
      className="fixed right-[calc(.75rem+env(safe-area-inset-right))] top-[calc(.75rem+env(safe-area-inset-top))] z-20 grid size-11 touch-manipulation place-items-center rounded-full border border-border bg-card/95 text-foreground shadow-sm focus-visible:outline-2">
      <Menu aria-hidden size={22} />
    </button>
  );
}

/**
 * Cream-on-cream navigation: the sidebar sits one step darker than the page
 * (`--sidebar`), and the active item lifts back up to the card surface — so the
 * selection reads as "this sheet is on top" rather than as a grey highlight.
 * Guests see a lock on members-only pages and a Log in button in place of the profile.
 */
export function AppSidebar({ isSignedIn = true }: { isSignedIn?: boolean }) {
  const t = useTranslations();
  const pathname = usePathname();

  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <Sidebar collapsible="icon" className="[&>[data-sidebar=sidebar]]:bg-card">
      {/* logo and the collapse toggle; collapsed to the icon rail, only the toggle remains */}
      <SidebarHeader className="h-14 shrink-0 flex-row items-center justify-between gap-2 pr-2 pl-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <Link
          href={ROUTES.HOME}
          onClick={() => isMobile && setOpenMobile(false)}
          className="flex items-center gap-2.5 text-foreground group-data-[collapsible=icon]:hidden"
        >
          <KordiLogo size={24} />
          <span className="text-t6 font-semibold -tracking-[0.02em]">Kordi</span>
        </Link>
        <SidebarTrigger className="size-8 text-foreground/60 hover:text-foreground" />
      </SidebarHeader>

      <SidebarContent className="gap-0 pt-2">
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.labelKey} className="py-1.5">
            <SidebarGroupLabel className="h-7 px-3 text-xs font-medium text-muted-foreground">
              {t(group.labelKey)}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {group.items.map((item) => (
                  <NavLink
                    key={item.href}
                    {...item}
                    label={t(item.labelKey)}
                    active={pathname === item.href}
                    lockedLabel={!isSignedIn && !isPublicPath(item.href) ? t("a11y.loginRequired") : undefined}
                  />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <SidebarMenu>
          {isSignedIn ? (
            <NavLink
              href={ROUTES.ME}
              icon={CircleUser}
              label={t("sidebar.nav.profile")}
              active={pathname === ROUTES.ME}
            />
          ) : (
            <NavLink
              href={ROUTES.LOGIN}
              icon={LogIn}
              label={t("sidebar.nav.login")}
              active={pathname === ROUTES.LOGIN}
            />
          )}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

function NavLink({
  href,
  icon: Icon,
  label,
  active,
  lockedLabel,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
  /** set for guests on a members-only page: a small lock, announced with this text */
  lockedLabel?: string;
}) {
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={active}
        tooltip={label}
        render={<Link href={href} />}
        // The mobile sheet stays open after client-side navigation otherwise
        onClick={() => isMobile && setOpenMobile(false)}
        className="h-9 gap-3 rounded-md px-3 text-sm text-foreground/70 transition-colors hover:bg-muted hover:text-foreground data-[active=true]:bg-accent data-[active=true]:font-medium data-[active=true]:text-foreground"
      >
        <Icon className="size-[18px] shrink-0" />
        <span className="truncate">{label}</span>
        {lockedLabel ? (
          <Lock
            role="img"
            aria-label={lockedLabel}
            className="ml-auto size-3 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden"
          />
        ) : null}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
