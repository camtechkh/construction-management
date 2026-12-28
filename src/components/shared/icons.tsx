import { ArrowDownToLine, ArrowUpFromLine, BarChart3, Bell, BookOpenCheck, Boxes, Building2, ClipboardCheck, ClipboardList, CornerDownLeft, Drill, FileClock, HardHat, Handshake, LayoutDashboard, ReceiptText, Scale, Settings, ShoppingCart, Users, Warehouse, Wrench, type LucideProps } from "lucide-react";

const ICONS = {
  dashboard: LayoutDashboard, warehouse: Warehouse, materials: Boxes, equipment: Drill, stockIn: ArrowDownToLine, stockOut: ArrowUpFromLine, returns: CornerDownLeft, reservations: ClipboardList, adjustments: Scale, purchases: ShoppingCart, suppliers: Handshake,
  sales: ReceiptText, projects: Building2, maintenance: Wrench, accounting: BookOpenCheck, reports: BarChart3, approvals: ClipboardCheck, users: Users, audit: FileClock, notifications: Bell, settings: Settings, logo: HardHat,
};
export function Icon({ name, ...props }: { name: string } & LucideProps) {
  const I = ICONS[name as keyof typeof ICONS] ?? Boxes;
  return <I aria-hidden {...props} />;
}
