import { useICRAuth } from "@/contexts/ICRAuthContext";
import { useLocation } from "wouter";
import { LayoutDashboard, Users, LogOut, Church } from "lucide-react";
import { Button } from "./ui/button";
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarFooter, SidebarTrigger, SidebarInset } from "./ui/sidebar";
import { Avatar, AvatarFallback } from "./ui/avatar";

const menuItems = [
  { icon: LayoutDashboard, label: "Início", path: "/" },
  { icon: Church, label: "Igrejas", path: "/churches" },
  { icon: Users, label: "Membros", path: "/members" },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, isAuthenticated } = useICRAuth();
  const [location, setLocation] = useLocation();

  if (!isAuthenticated) {
    window.location.href = "/login";
    return null;
  }

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader className="h-16 justify-center px-4">
          <div className="flex items-center gap-3">
            <div className="bg-primary px-2 py-1 rounded-md text-sm font-bold text-primary-foreground">ICR</div>
            <span className="font-semibold text-brand group-data-[collapsible=icon]:hidden">Secretaria</span>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu className="px-2">
            {menuItems.map((item) => (
              <SidebarMenuItem key={item.path}>
                <SidebarMenuButton 
                  isActive={location === item.path}
                  onClick={() => setLocation(item.path)}
                  tooltip={item.label}
                >
                  <item.icon aria-hidden className={location === item.path ? "text-brand" : "text-muted-foreground"} />
                  <span>{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="p-3">
          <div className="flex items-center gap-3 p-2 rounded-lg hover:bg-accent transition-colors">
            <Avatar className="h-8 w-8">
              <AvatarFallback>{user?.memberName?.charAt(0)}</AvatarFallback>
            </Avatar>
            <div className="flex-1 overflow-hidden group-data-[collapsible=icon]:hidden">
              <p className="text-sm font-medium truncate">{user?.memberName}</p>
            </div>
            <button type="button" onClick={logout} aria-label="Sair do sistema" title="Sair" className="grid size-9 place-items-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md group-data-[collapsible=icon]:hidden">
              <LogOut aria-hidden size={16} />
            </button>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-14 items-center gap-4 border-b px-4 lg:h-[60px]">
          <SidebarTrigger aria-label="Alternar menu lateral" />
        </header>
        <main className="flex-1 p-4 overflow-auto">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}