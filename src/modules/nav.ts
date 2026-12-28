import type { Permission } from "@/lib/permissions";

export type Tab = { href: string; label: string; permission: Permission };
export type Section = { href: string; label: string; icon: string; permission: Permission; tabs?: Tab[] };

const tab = (href: string, label: string, permission: Permission): Tab => ({ href, label, permission });

/** The menu, in the order of the blueprint, with Sales after Purchases. */
export const NAV: Section[] = [
  { href: "/dashboard", label: "nav.dashboard", icon: "dashboard", permission: "dashboard.view" },
  {
    href: "/warehouse", label: "nav.warehouse", icon: "warehouse", permission: "inventory.view",
    tabs: [tab("/warehouse", "tab.overview", "inventory.view"), tab("/warehouse/movements", "tab.movements", "inventory.view"), tab("/warehouse/opening", "tab.opening", "opening.create"), tab("/warehouse/transfers", "tab.transfers", "inventory.view"), tab("/warehouse/locations", "tab.locations", "inventory.view"), tab("/warehouse/categories", "tab.categories", "inventory.view"), tab("/warehouse/units", "tab.units", "inventory.view")],
  },
  { href: "/materials", label: "nav.materials", icon: "materials", permission: "inventory.view" },
  { href: "/equipment", label: "nav.equipment", icon: "equipment", permission: "inventory.view", tabs: [tab("/equipment", "tab.equipment", "inventory.view"), tab("/equipment/assignments", "tab.assignments", "inventory.view")] },
  { href: "/stock-in", label: "nav.stockIn", icon: "stockIn", permission: "inventory.view" },
  { href: "/stock-out", label: "nav.stockOut", icon: "stockOut", permission: "inventory.view" },
  { href: "/returns", label: "nav.returns", icon: "returns", permission: "inventory.view" },
  { href: "/reservations", label: "nav.reservations", icon: "reservations", permission: "inventory.view" },
  { href: "/adjustments", label: "nav.adjustments", icon: "adjustments", permission: "inventory.view", tabs: [tab("/adjustments", "tab.adjustments", "inventory.view"), tab("/adjustments/counts", "tab.counts", "inventory.view")] },
  {
    href: "/purchases", label: "nav.purchases", icon: "purchases", permission: "purchase.view",
    tabs: [tab("/purchases", "tab.history", "purchase.view"), tab("/purchases/requests", "tab.requests", "purchase.view"), tab("/purchases/orders", "tab.orders", "purchase.view"), tab("/purchases/invoices", "tab.supplierInvoices", "purchase.view"), tab("/purchases/payments", "tab.payments", "purchase.view"), tab("/purchases/returns", "tab.purchaseReturns", "purchase.view")],
  },
  { href: "/suppliers", label: "nav.suppliers", icon: "suppliers", permission: "purchase.view" },
  { href: "/sales", label: "nav.sales", icon: "sales", permission: "sale.create", tabs: [tab("/sales/invoices", "tab.invoices", "sale.create"), tab("/sales/receipts", "tab.receipts", "sale.create"), tab("/sales/customers", "tab.customers", "sale.create")] },
  { href: "/projects", label: "nav.projects", icon: "projects", permission: "project.view" },
  { href: "/maintenance", label: "nav.maintenance", icon: "maintenance", permission: "inventory.view" },
  {
    href: "/accounting", label: "nav.accounting", icon: "accounting", permission: "expense.create",
    tabs: [
      tab("/accounting", "tab.overview", "accounting.view"), tab("/accounting/expenses", "tab.expenses", "expense.create"), tab("/accounting/journals", "tab.journals", "accounting.view"), tab("/accounting/accounts", "tab.accounts", "accounting.view"),
      tab("/accounting/cash-bank", "tab.cashBank", "accounting.view"), tab("/accounting/transactions", "tab.transactions", "accounting.view"), tab("/accounting/fixed-assets", "tab.fixedAssets", "accounting.view"), tab("/accounting/disposals", "tab.disposals", "accounting.view"),
      tab("/accounting/expense-categories", "tab.expenseCategories", "accounting.view"), tab("/accounting/periods", "tab.periods", "accounting.view"),
    ],
  },
  { href: "/reports", label: "nav.reports", icon: "reports", permission: "reports.view" },
  { href: "/approvals", label: "nav.approvals", icon: "approvals", permission: "edit_request.create", tabs: [tab("/approvals", "tab.approvals", "edit_request.create"), tab("/approvals/edit-requests", "tab.editRequests", "edit_request.create")] },
  { href: "/users", label: "nav.users", icon: "users", permission: "user.manage" },
  { href: "/audit-logs", label: "nav.audit", icon: "audit", permission: "audit.view" },
  { href: "/notifications", label: "nav.notifications", icon: "notifications", permission: "dashboard.view" },
  {
    href: "/settings", label: "nav.settings", icon: "settings", permission: "dashboard.view",
    tabs: [tab("/settings", "tab.company", "settings.manage"), tab("/settings/exchange-rates", "tab.rates", "settings.manage"), tab("/settings/import", "tab.import", "import.use"), tab("/settings/backup", "tab.backup", "backup.manage"), tab("/settings/account", "tab.account", "dashboard.view")],
  },
];
