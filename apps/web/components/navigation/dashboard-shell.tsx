"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardText,
  Users,
  User as UserIcon,
  SignOut,
  List,
  Building,
  GearSix,
  ChartBar,
  Buildings,
  ShieldSlash,
  type Icon,
} from "@phosphor-icons/react";
import { useAuth } from "@/providers/auth-context";
import { CondominiumSelectMenu } from "@/components/navigation/condominium-select-menu";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import {
  type IUser,
  CondominiumRole,
  GlobalRole,
  type EffectiveRole,
} from "@condo-app/shared-types";

interface NavItem {
  href: string;
  label: string;
  icon: Icon;
  roles?: EffectiveRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard/requests",
    label: "Solicitações",
    icon: ClipboardText,
  },
  {
    href: "/dashboard/moradores",
    label: "Moradores",
    icon: Users,
    roles: [CondominiumRole.SYNDIC, GlobalRole.PLATFORM_ADMIN],
  },
  {
    href: "/dashboard/estatisticas",
    label: "Estatísticas",
    icon: ChartBar,
    roles: [CondominiumRole.SYNDIC],
  },
  {
    href: "/dashboard/bloqueios",
    label: "Bloqueios",
    icon: ShieldSlash,
    roles: [CondominiumRole.SYNDIC, GlobalRole.PLATFORM_ADMIN],
  },
  {
    href: "/dashboard/admin",
    label: "Administração",
    icon: GearSix,
    roles: [GlobalRole.PLATFORM_ADMIN],
  },
  {
    href: "/dashboard/profile",
    label: "Meu Perfil",
    icon: UserIcon,
  },
];

export function DashboardShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const items = NAV_ITEMS.filter((item) => {
    if (!item.roles) return true;
    return user?.role ? item.roles.includes(user.role) : false;
  });

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const activeCondominiumName = user?.memberships?.find(
    (membership) => membership.condominiumId === user.condominiumId
  )?.condominiumName;

  const initials = user?.name
    ? user.name
        .split(" ")
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase()
    : "U";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-sidebar text-sidebar-foreground md:flex">
        <SidebarContent
          pathname={pathname}
          items={items}
          initials={initials}
          user={user}
          onLogout={handleLogout}
        />
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur md:px-8">
          <div className="flex items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Abrir menu"
                >
                  <List size={20} />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[80vw] max-w-sm p-0">
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <SidebarContent
                  pathname={pathname}
                  items={items}
                  initials={initials}
                  user={user}
                  onLogout={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                />
              </SheetContent>
            </Sheet>
            <span className="flex items-center gap-2 font-semibold md:hidden">
              <span className="flex size-7 items-center justify-center rounded-lg bg-blue-600 text-white">
                <Building size={16} weight="duotone" />
              </span>
              <span>
                Condo<span className="text-blue-500">Garcia</span>
              </span>
            </span>
          </div>
          {/* Indicador de contexto, não controle: quem troca o condomínio
              usa o menu da sidebar, então aqui só fica a resposta "onde estou".
              No mobile o header é só menu + marca. */}
          {activeCondominiumName ? (
            <div className="hidden min-w-0 items-center gap-2 text-sm text-muted-foreground md:flex">
              <Buildings size={16} weight="duotone" aria-hidden />
              <span className="truncate" title={activeCondominiumName}>
                {activeCondominiumName}
              </span>
            </div>
          ) : null}
        </header>
        <main className="min-h-[calc(100vh-3.5rem)]">
          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

function SidebarContent({
  pathname,
  items,
  initials,
  user,
  onLogout,
}: {
  pathname: string;
  items: NavItem[];
  initials: string;
  user: IUser | null;
  onLogout: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2 border-b border-border px-4">
        <span className="flex size-8 items-center justify-center rounded-lg bg-blue-600 text-white">
          <Building size={18} weight="duotone" />
        </span>
        <span className="text-base font-bold tracking-tight">
          Condo<span className="text-blue-500">Garcia</span>
        </span>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {items.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-blue-600/15 text-blue-600 dark:text-blue-400"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <Icon size={18} weight={isActive ? "fill" : "regular"} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        <CondominiumSelectMenu className="mb-3" />
        <div className="mb-3 flex items-center gap-3 rounded-lg px-2 py-1.5">
          <Avatar size="lg">
            {user?.avatarUrl ? (
              <AvatarImage src={user.avatarUrl} alt={user?.name ?? ""} />
            ) : null}
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
          </div>
        </div>
        <Separator className="mb-3" />
        <Button
          variant="ghost"
          onClick={onLogout}
          className="w-full justify-start text-zinc-400 hover:text-red-400 hover:bg-red-500/10"
        >
          <SignOut size={18} />
          Sair
        </Button>
      </div>
    </div>
  );
}