"use client";

import Link from "next/link";
import { CircleUserRound, LogOut, UserCog } from "lucide-react";
import { useT } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { logoutAction } from "@/modules/actions";

export function UserMenu({ name, role }: { name: string; role: string }) {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="px-2" aria-label={name}><CircleUserRound className="size-5" /><span className="hidden max-w-40 truncate md:inline">{name}</span></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuLabel>{name}<span className="block text-xs font-normal text-muted-foreground">{t(`role.${role}`)}</span></DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/settings/account"><UserCog /> {t("tab.account")}</Link></DropdownMenuItem>
        <DropdownMenuItem onSelect={() => logoutAction()}><LogOut /> {t("signOut")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
