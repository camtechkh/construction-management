-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "DocStatus" AS ENUM ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'REVERSED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'PARTIALLY_ISSUED', 'FULFILLED', 'EXPIRED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "DocType" AS ENUM ('PURCHASE_REQUEST', 'PURCHASE_ORDER', 'GOODS_RECEIPT', 'SUPPLIER_PAYMENT', 'PURCHASE_RETURN', 'STOCK_ISSUE', 'EQUIPMENT_RETURN', 'STOCK_RESERVATION', 'STOCK_ADJUSTMENT', 'STOCK_COUNT', 'STOCK_TRANSFER', 'OPENING_STOCK', 'MAINTENANCE', 'EXPENSE', 'JOURNAL_ENTRY', 'CUSTOMER_INVOICE', 'CUSTOMER_PAYMENT', 'ASSET_DISPOSAL', 'DEPRECIATION', 'EDIT_REQUEST');

-- CreateEnum
CREATE TYPE "ItemType" AS ENUM ('MATERIAL', 'EQUIPMENT');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('USD', 'KHR');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'IN_USE', 'UNDER_REPAIR', 'DAMAGED', 'LOST', 'RETIRED');

-- CreateEnum
CREATE TYPE "EquipmentCondition" AS ENUM ('NEW', 'GOOD', 'FAIR', 'DAMAGED', 'LOST');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'RETURNED', 'LOST', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('OPENING', 'RECEIPT', 'ISSUE', 'SALE', 'ADJUSTMENT', 'COUNT', 'PURCHASE_RETURN', 'REVERSAL');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "JournalStatus" AS ENUM ('DRAFT', 'PENDING', 'POSTED', 'REJECTED', 'CANCELLED', 'REVERSED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'CHEQUE', 'KHQR');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('REPAIR', 'PREVENTIVE', 'INSPECTION');

-- CreateEnum
CREATE TYPE "RepairResult" AS ENUM ('REPAIRED', 'NOT_REPAIRABLE');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('ACTIVE', 'FULLY_DEPRECIATED', 'DISPOSED');

-- CreateEnum
CREATE TYPE "ApprovalAction" AS ENUM ('SUBMITTED', 'APPROVED', 'OVERRIDE_APPROVED', 'REJECTED', 'CANCELLED', 'COMMENTED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('VALIDATED', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "password_hash" TEXT NOT NULL,
    "phone" TEXT,
    "role_id" UUID NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "failed_logins" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "permission_key" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "entity_label" TEXT,
    "old_data" JSONB,
    "new_data" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "edit_requests" (
    "id" UUID NOT NULL,
    "request_no" TEXT NOT NULL,
    "request_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "entity_label" TEXT NOT NULL,
    "request_kind" TEXT NOT NULL,
    "old_data" JSONB,
    "proposed_data" JSONB,
    "reason" TEXT NOT NULL,

    CONSTRAINT "edit_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouses" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name_kh" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouse_locations" (
    "id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "bin_code" TEXT NOT NULL,
    "zone" TEXT NOT NULL,
    "rack" TEXT,
    "shelf" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouse_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "name_kh" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "category_type" "ItemType" NOT NULL,
    "parent_id" UUID,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "units" (
    "id" UUID NOT NULL,
    "name_kh" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materials" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name_kh" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "category_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "location_id" UUID,
    "brand" TEXT,
    "description" TEXT,
    "min_stock" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "reorder_level" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "sale_price" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_balances" (
    "id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "quantity_on_hand" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "reserved_quantity" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "average_cost" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "total_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "material_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "movement_no" TEXT NOT NULL,
    "movement_date" DATE NOT NULL,
    "movement_type" "MovementType" NOT NULL,
    "reference_type" "DocType" NOT NULL,
    "reference_id" UUID NOT NULL,
    "reference_no" TEXT NOT NULL,
    "material_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "project_id" UUID,
    "quantity_in" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "quantity_out" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "unit_cost" DECIMAL(18,6) NOT NULL,
    "total_cost" DECIMAL(18,2) NOT NULL,
    "balance_after" DECIMAL(18,3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment" (
    "id" UUID NOT NULL,
    "equipment_code" TEXT NOT NULL,
    "name_kh" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "category_id" UUID NOT NULL,
    "brand" TEXT,
    "model" TEXT,
    "serial_number" TEXT,
    "purchase_date" DATE,
    "purchase_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "supplier_id" UUID,
    "warranty_expiry" DATE,
    "location_id" UUID,
    "current_project_id" UUID,
    "current_holder" TEXT,
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'GOOD',
    "status" "EquipmentStatus" NOT NULL DEFAULT 'AVAILABLE',
    "description" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_assignments" (
    "id" UUID NOT NULL,
    "assignment_no" TEXT NOT NULL,
    "equipment_id" UUID NOT NULL,
    "issue_id" UUID,
    "project_id" UUID,
    "issued_to" TEXT NOT NULL,
    "issue_date" DATE NOT NULL,
    "expected_return_date" DATE,
    "actual_return_date" DATE,
    "issued_by_id" UUID,
    "purpose" TEXT,
    "accessories_note" TEXT,
    "condition_at_issue" "EquipmentCondition" NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipment_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_returns" (
    "id" UUID NOT NULL,
    "return_no" TEXT NOT NULL,
    "return_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "returned_by" TEXT,
    "received_by" TEXT,

    CONSTRAINT "equipment_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_return_items" (
    "id" UUID NOT NULL,
    "return_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "condition_before" "EquipmentCondition" NOT NULL,
    "condition_after" "EquipmentCondition" NOT NULL,
    "missing_accessories" TEXT,
    "damage_description" TEXT,
    "repair_required" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "equipment_return_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_maintenance" (
    "id" UUID NOT NULL,
    "maintenance_no" TEXT NOT NULL,
    "date_reported" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "equipment_id" UUID NOT NULL,
    "maintenance_type" "MaintenanceType" NOT NULL,
    "problem" TEXT NOT NULL,
    "project_id" UUID,
    "repair_start" DATE,
    "repair_end" DATE,
    "provider" TEXT,
    "warranty" TEXT,
    "labor_cost" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "parts_cost" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "repair_cost" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "next_service_date" DATE,
    "result" "RepairResult",
    "cash_account_id" UUID,
    "supplier_id" UUID,

    CONSTRAINT "equipment_maintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_accessories" (
    "id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "accessory_name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'GOOD',
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipment_accessories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_accessory_movements" (
    "id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "accessory_id" UUID NOT NULL,
    "quantity_issued" INTEGER NOT NULL,
    "quantity_returned" INTEGER NOT NULL DEFAULT 0,
    "missing_quantity" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equipment_accessory_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" UUID NOT NULL,
    "supplier_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contact_person" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "tax_number" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_requests" (
    "id" UUID NOT NULL,
    "request_no" TEXT NOT NULL,
    "request_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "project_id" UUID,
    "required_date" DATE,

    CONSTRAINT "purchase_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_request_items" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_name_kh" TEXT,
    "equipment_name_en" TEXT,
    "category_id" UUID,
    "brand" TEXT,
    "model" TEXT,
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'NEW',
    "quantity" DECIMAL(18,3) NOT NULL,
    "estimated_cost" DECIMAL(18,4) NOT NULL DEFAULT 0,

    CONSTRAINT "purchase_request_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" UUID NOT NULL,
    "po_number" TEXT NOT NULL,
    "order_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "supplier_id" UUID NOT NULL,
    "purchase_request_id" UUID,
    "expected_date" DATE,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "exchange_rate" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "subtotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_items" (
    "id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_name_kh" TEXT,
    "equipment_name_en" TEXT,
    "category_id" UUID,
    "brand" TEXT,
    "model" TEXT,
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'NEW',
    "quantity" DECIMAL(18,3) NOT NULL,
    "received_qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "unit_cost" DECIMAL(18,4) NOT NULL,
    "discount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_receipts" (
    "id" UUID NOT NULL,
    "receipt_no" TEXT NOT NULL,
    "receipt_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "supplier_id" UUID NOT NULL,
    "purchase_order_id" UUID,
    "warehouse_id" UUID,
    "supplier_invoice_no" TEXT,
    "due_date" DATE,
    "received_by" TEXT,
    "reference_no" TEXT,
    "cash_account_id" UUID,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "exchange_rate" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "subtotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "goods_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_receipt_items" (
    "id" UUID NOT NULL,
    "receipt_id" UUID NOT NULL,
    "purchase_order_item_id" UUID,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_name_kh" TEXT,
    "equipment_name_en" TEXT,
    "category_id" UUID,
    "brand" TEXT,
    "model" TEXT,
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'NEW',
    "serial_numbers" TEXT,
    "returned_qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "quantity" DECIMAL(18,3) NOT NULL,
    "unit_cost" DECIMAL(18,4) NOT NULL,
    "discount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "goods_receipt_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_receipt_units" (
    "id" UUID NOT NULL,
    "receipt_item_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,

    CONSTRAINT "goods_receipt_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_invoices" (
    "id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "purchase_order_id" UUID,
    "receipt_id" UUID,
    "source_type" "DocType" NOT NULL,
    "source_id" UUID NOT NULL,
    "source_no" TEXT NOT NULL,
    "invoice_no" TEXT NOT NULL,
    "invoice_date" DATE NOT NULL,
    "due_date" DATE,
    "total" DECIMAL(18,2) NOT NULL,
    "paid_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(18,2) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_payments" (
    "id" UUID NOT NULL,
    "payment_no" TEXT NOT NULL,
    "payment_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "supplier_invoice_id" UUID NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "exchange_rate" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "amount" DECIMAL(18,2) NOT NULL,
    "base_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "cash_account_id" UUID NOT NULL,
    "reference_no" TEXT,

    CONSTRAINT "supplier_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_returns" (
    "id" UUID NOT NULL,
    "return_no" TEXT NOT NULL,
    "return_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "receipt_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "refund_account_id" UUID,
    "total" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "purchase_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_return_items" (
    "id" UUID NOT NULL,
    "purchase_return_id" UUID NOT NULL,
    "receipt_item_id" UUID,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_id" UUID,
    "quantity" DECIMAL(18,3) NOT NULL,
    "unit_cost" DECIMAL(18,6) NOT NULL DEFAULT 0,

    CONSTRAINT "purchase_return_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_issues" (
    "id" UUID NOT NULL,
    "issue_no" TEXT NOT NULL,
    "issue_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "project_id" UUID,
    "reservation_id" UUID,
    "requested_by" TEXT,
    "receiver_name" TEXT NOT NULL,
    "site" TEXT,
    "purpose" TEXT,
    "expected_return_date" DATE,

    CONSTRAINT "stock_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_issue_items" (
    "id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_id" UUID,
    "quantity" DECIMAL(18,3) NOT NULL,
    "unit_cost" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "accessories_note" TEXT,

    CONSTRAINT "stock_issue_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_reservations" (
    "id" UUID NOT NULL,
    "reservation_no" TEXT NOT NULL,
    "reservation_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "project_id" UUID NOT NULL,
    "requested_by" TEXT,
    "required_date" DATE,
    "expiry_date" DATE,

    CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_reservation_items" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_id" UUID,
    "requested_qty" DECIMAL(18,3) NOT NULL,
    "approved_qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "issued_qty" DECIMAL(18,3) NOT NULL DEFAULT 0,

    CONSTRAINT "stock_reservation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_adjustments" (
    "id" UUID NOT NULL,
    "adjustment_no" TEXT NOT NULL,
    "adjustment_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "stock_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_adjustment_items" (
    "id" UUID NOT NULL,
    "adjustment_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "system_qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "physical_qty" DECIMAL(18,3) NOT NULL,
    "difference" DECIMAL(18,3) NOT NULL DEFAULT 0,

    CONSTRAINT "stock_adjustment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_counts" (
    "id" UUID NOT NULL,
    "count_no" TEXT NOT NULL,
    "count_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "counted_by" TEXT,

    CONSTRAINT "stock_counts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_count_items" (
    "id" UUID NOT NULL,
    "count_id" UUID NOT NULL,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_id" UUID,
    "system_qty" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "counted_qty" DECIMAL(18,3) NOT NULL,

    CONSTRAINT "stock_count_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_requests" (
    "id" UUID NOT NULL,
    "transfer_no" TEXT NOT NULL,
    "transfer_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "to_location_id" UUID NOT NULL,
    "reason" TEXT,

    CONSTRAINT "stock_transfer_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_items" (
    "id" UUID NOT NULL,
    "transfer_id" UUID NOT NULL,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_id" UUID,
    "from_location_id" UUID,

    CONSTRAINT "stock_transfer_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opening_stocks" (
    "id" UUID NOT NULL,
    "opening_no" TEXT NOT NULL,
    "opening_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "opening_stocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opening_stock_items" (
    "id" UUID NOT NULL,
    "opening_id" UUID NOT NULL,
    "item_type" "ItemType" NOT NULL DEFAULT 'MATERIAL',
    "material_id" UUID,
    "equipment_name_kh" TEXT,
    "equipment_name_en" TEXT,
    "category_id" UUID,
    "brand" TEXT,
    "model" TEXT,
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'NEW',
    "equipment_code" TEXT,
    "serial_numbers" TEXT,
    "equipment_status" "EquipmentStatus" NOT NULL DEFAULT 'AVAILABLE',
    "holder" TEXT,
    "project_id" UUID,
    "quantity" DECIMAL(18,3) NOT NULL,
    "unit_cost" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "opening_stock_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opening_stock_units" (
    "id" UUID NOT NULL,
    "opening_item_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,

    CONSTRAINT "opening_stock_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "project_code" TEXT NOT NULL,
    "name_kh" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "customer_name" TEXT,
    "location" TEXT,
    "manager_name" TEXT,
    "site_engineer" TEXT,
    "start_date" DATE,
    "end_date" DATE,
    "contract_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "project_status" "ProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    "description" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_members" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_name" TEXT NOT NULL,
    "position" TEXT,
    "phone" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_budgets" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "budget_category" TEXT NOT NULL,
    "budget_amount" DECIMAL(18,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_expenses" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "expense_type" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "expense_date" DATE NOT NULL,
    "source_type" "DocType" NOT NULL,
    "source_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_material_usage" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "issue_item_id" UUID NOT NULL,
    "usage_date" DATE NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL,
    "unit_cost" DECIMAL(18,6) NOT NULL,
    "total_cost" DECIMAL(18,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_material_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "account_code" TEXT NOT NULL,
    "account_name_kh" TEXT NOT NULL,
    "account_name_en" TEXT NOT NULL,
    "account_type" "AccountType" NOT NULL,
    "parent_id" UUID,
    "is_header" BOOLEAN NOT NULL DEFAULT false,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiscal_years" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "PeriodStatus" NOT NULL DEFAULT 'OPEN',

    CONSTRAINT "fiscal_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounting_periods" (
    "id" UUID NOT NULL,
    "fiscal_year_id" UUID NOT NULL,
    "period_name" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "PeriodStatus" NOT NULL DEFAULT 'OPEN',
    "closed_by_id" UUID,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "accounting_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" UUID NOT NULL,
    "journal_no" TEXT NOT NULL,
    "entry_date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "reference_type" "DocType" NOT NULL,
    "reference_id" UUID NOT NULL,
    "reference_no" TEXT,
    "fiscal_period_id" UUID NOT NULL,
    "status" "JournalStatus" NOT NULL DEFAULT 'DRAFT',
    "reversal_of_id" UUID,
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_lines" (
    "id" UUID NOT NULL,
    "journal_entry_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "project_id" UUID,
    "description" TEXT,
    "debit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "exchange_rate" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "base_debit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "base_credit" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "journal_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_bank_accounts" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "bank_name" TEXT,
    "account_number" TEXT,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cash_bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_categories" (
    "id" UUID NOT NULL,
    "name_kh" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "account_id" UUID NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "expense_no" TEXT NOT NULL,
    "expense_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "category_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "project_id" UUID,
    "cash_account_id" UUID,
    "supplier_id" UUID,
    "due_date" DATE,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "exchange_rate" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "amount" DECIMAL(18,2) NOT NULL,
    "base_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL,
    "customer_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contact_person" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "tax_number" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_receivables" (
    "id" UUID NOT NULL,
    "invoice_no" TEXT NOT NULL,
    "invoice_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "customer_id" UUID NOT NULL,
    "customer_name" TEXT NOT NULL,
    "customer_phone" TEXT,
    "customer_address" TEXT,
    "project_id" UUID,
    "due_date" DATE,
    "subtotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "paid" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',

    CONSTRAINT "customer_receivables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_receivable_items" (
    "id" UUID NOT NULL,
    "receivable_id" UUID NOT NULL,
    "material_id" UUID,
    "description" TEXT,
    "quantity" DECIMAL(18,3) NOT NULL,
    "unit_price" DECIMAL(18,4) NOT NULL,
    "unit_cost" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "customer_receivable_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_payments" (
    "id" UUID NOT NULL,
    "receipt_no" TEXT NOT NULL,
    "payment_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "receivable_id" UUID NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "exchange_rate" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "amount" DECIMAL(18,2) NOT NULL,
    "base_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "cash_account_id" UUID NOT NULL,
    "reference_no" TEXT,

    CONSTRAINT "customer_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixed_assets" (
    "id" UUID NOT NULL,
    "asset_code" TEXT NOT NULL,
    "equipment_id" UUID,
    "asset_name" TEXT NOT NULL,
    "acquisition_cost" DECIMAL(18,2) NOT NULL,
    "acquisition_date" DATE NOT NULL,
    "useful_life_months" INTEGER NOT NULL,
    "residual_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "depreciation_method" TEXT NOT NULL DEFAULT 'STRAIGHT_LINE',
    "accumulated_depreciation" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "asset_status" "AssetStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fixed_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_disposals" (
    "id" UUID NOT NULL,
    "disposal_no" TEXT NOT NULL,
    "disposal_date" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "equipment_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "proceeds" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "cash_account_id" UUID,

    CONSTRAINT "asset_disposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "depreciation_records" (
    "id" UUID NOT NULL,
    "fixed_asset_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "depreciation_amount" DECIMAL(18,2) NOT NULL,
    "accumulated_depreciation" DECIMAL(18,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "depreciation_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_transactions" (
    "id" UUID NOT NULL,
    "cash_account_id" UUID NOT NULL,
    "journal_entry_id" UUID NOT NULL,
    "transaction_date" DATE NOT NULL,
    "transaction_type" TEXT NOT NULL,
    "amount_in" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "amount_out" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "reference_no" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bank_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_requests" (
    "id" UUID NOT NULL,
    "reference_type" "DocType" NOT NULL,
    "reference_id" UUID NOT NULL,
    "reference_no" TEXT NOT NULL,
    "summary" TEXT,
    "amount" DECIMAL(18,2),
    "submitted_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "status" "DocStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_at" TIMESTAMP(3),

    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_history" (
    "id" UUID NOT NULL,
    "approval_id" UUID NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "action_by_id" UUID NOT NULL,
    "comment" TEXT,
    "action_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT,
    "notification_type" TEXT NOT NULL,
    "params" JSONB,
    "link" TEXT,
    "reference_type" TEXT,
    "reference_id" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_settings" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "notification_type" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "notification_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "file_url" TEXT,
    "mime_type" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "entity_type" TEXT,
    "entity_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qr_codes" (
    "id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "qr_token" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qr_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" UUID NOT NULL,
    "setting_key" TEXT NOT NULL,
    "setting_value" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "number_sequences" (
    "id" UUID NOT NULL,
    "document_type" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "current_number" INTEGER NOT NULL DEFAULT 0,
    "reset_period" TEXT NOT NULL,

    CONSTRAINT "number_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_rates" (
    "id" UUID NOT NULL,
    "base_currency" "Currency" NOT NULL DEFAULT 'USD',
    "target_currency" "Currency" NOT NULL DEFAULT 'KHR',
    "rate" DECIMAL(18,4) NOT NULL,
    "effective_date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backups" (
    "id" UUID NOT NULL,
    "backup_type" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "storage_key" TEXT,
    "storage_location" TEXT,
    "checksum" TEXT,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "file_size" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID,
    "status" "JobStatus" NOT NULL DEFAULT 'RUNNING',
    "message" TEXT,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "backups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_jobs" (
    "id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "import_type" TEXT NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "success_rows" INTEGER NOT NULL DEFAULT 0,
    "failed_rows" INTEGER NOT NULL DEFAULT 0,
    "status" "JobStatus" NOT NULL DEFAULT 'VALIDATED',
    "rows" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "export_jobs" (
    "id" UUID NOT NULL,
    "export_type" TEXT NOT NULL,
    "file_format" TEXT NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "status" "JobStatus" NOT NULL DEFAULT 'COMPLETED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "export_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "users_role_id_idx" ON "users"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_permission_key_key" ON "permissions"("permission_key");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_sessions_session_token_key" ON "user_sessions"("session_token");

-- CreateIndex
CREATE INDEX "user_sessions_user_id_idx" ON "user_sessions"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "edit_requests_request_no_key" ON "edit_requests"("request_no");

-- CreateIndex
CREATE INDEX "edit_requests_created_by_id_idx" ON "edit_requests"("created_by_id");

-- CreateIndex
CREATE INDEX "edit_requests_approved_by_id_idx" ON "edit_requests"("approved_by_id");

-- CreateIndex
CREATE INDEX "edit_requests_status_idx" ON "edit_requests"("status");

-- CreateIndex
CREATE INDEX "edit_requests_request_date_idx" ON "edit_requests"("request_date");

-- CreateIndex
CREATE INDEX "edit_requests_entity_type_entity_id_idx" ON "edit_requests"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_code_key" ON "warehouses"("code");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_locations_bin_code_key" ON "warehouse_locations"("bin_code");

-- CreateIndex
CREATE INDEX "warehouse_locations_warehouse_id_idx" ON "warehouse_locations"("warehouse_id");

-- CreateIndex
CREATE INDEX "categories_parent_id_idx" ON "categories"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_category_type_name_en_key" ON "categories"("category_type", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "units_symbol_key" ON "units"("symbol");

-- CreateIndex
CREATE UNIQUE INDEX "materials_code_key" ON "materials"("code");

-- CreateIndex
CREATE INDEX "materials_category_id_idx" ON "materials"("category_id");

-- CreateIndex
CREATE INDEX "materials_unit_id_idx" ON "materials"("unit_id");

-- CreateIndex
CREATE INDEX "materials_location_id_idx" ON "materials"("location_id");

-- CreateIndex
CREATE INDEX "materials_created_by_id_idx" ON "materials"("created_by_id");

-- CreateIndex
CREATE INDEX "materials_name_kh_idx" ON "materials"("name_kh");

-- CreateIndex
CREATE INDEX "materials_name_en_idx" ON "materials"("name_en");

-- CreateIndex
CREATE INDEX "material_balances_material_id_idx" ON "material_balances"("material_id");

-- CreateIndex
CREATE UNIQUE INDEX "material_balances_warehouse_id_material_id_key" ON "material_balances"("warehouse_id", "material_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_movements_movement_no_key" ON "stock_movements"("movement_no");

-- CreateIndex
CREATE INDEX "stock_movements_material_id_idx" ON "stock_movements"("material_id");

-- CreateIndex
CREATE INDEX "stock_movements_warehouse_id_idx" ON "stock_movements"("warehouse_id");

-- CreateIndex
CREATE INDEX "stock_movements_project_id_idx" ON "stock_movements"("project_id");

-- CreateIndex
CREATE INDEX "stock_movements_reference_type_reference_id_idx" ON "stock_movements"("reference_type", "reference_id");

-- CreateIndex
CREATE INDEX "stock_movements_movement_date_idx" ON "stock_movements"("movement_date");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_equipment_code_key" ON "equipment"("equipment_code");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_serial_number_key" ON "equipment"("serial_number");

-- CreateIndex
CREATE INDEX "equipment_category_id_idx" ON "equipment"("category_id");

-- CreateIndex
CREATE INDEX "equipment_supplier_id_idx" ON "equipment"("supplier_id");

-- CreateIndex
CREATE INDEX "equipment_location_id_idx" ON "equipment"("location_id");

-- CreateIndex
CREATE INDEX "equipment_current_project_id_idx" ON "equipment"("current_project_id");

-- CreateIndex
CREATE INDEX "equipment_created_by_id_idx" ON "equipment"("created_by_id");

-- CreateIndex
CREATE INDEX "equipment_status_idx" ON "equipment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_assignments_assignment_no_key" ON "equipment_assignments"("assignment_no");

-- CreateIndex
CREATE INDEX "equipment_assignments_equipment_id_idx" ON "equipment_assignments"("equipment_id");

-- CreateIndex
CREATE INDEX "equipment_assignments_issue_id_idx" ON "equipment_assignments"("issue_id");

-- CreateIndex
CREATE INDEX "equipment_assignments_project_id_idx" ON "equipment_assignments"("project_id");

-- CreateIndex
CREATE INDEX "equipment_assignments_issued_by_id_idx" ON "equipment_assignments"("issued_by_id");

-- CreateIndex
CREATE INDEX "equipment_assignments_status_expected_return_date_idx" ON "equipment_assignments"("status", "expected_return_date");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_returns_return_no_key" ON "equipment_returns"("return_no");

-- CreateIndex
CREATE INDEX "equipment_returns_created_by_id_idx" ON "equipment_returns"("created_by_id");

-- CreateIndex
CREATE INDEX "equipment_returns_approved_by_id_idx" ON "equipment_returns"("approved_by_id");

-- CreateIndex
CREATE INDEX "equipment_returns_status_idx" ON "equipment_returns"("status");

-- CreateIndex
CREATE INDEX "equipment_returns_return_date_idx" ON "equipment_returns"("return_date");

-- CreateIndex
CREATE INDEX "equipment_return_items_return_id_idx" ON "equipment_return_items"("return_id");

-- CreateIndex
CREATE INDEX "equipment_return_items_assignment_id_idx" ON "equipment_return_items"("assignment_id");

-- CreateIndex
CREATE INDEX "equipment_return_items_equipment_id_idx" ON "equipment_return_items"("equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_maintenance_maintenance_no_key" ON "equipment_maintenance"("maintenance_no");

-- CreateIndex
CREATE INDEX "equipment_maintenance_created_by_id_idx" ON "equipment_maintenance"("created_by_id");

-- CreateIndex
CREATE INDEX "equipment_maintenance_approved_by_id_idx" ON "equipment_maintenance"("approved_by_id");

-- CreateIndex
CREATE INDEX "equipment_maintenance_status_idx" ON "equipment_maintenance"("status");

-- CreateIndex
CREATE INDEX "equipment_maintenance_date_reported_idx" ON "equipment_maintenance"("date_reported");

-- CreateIndex
CREATE INDEX "equipment_maintenance_equipment_id_idx" ON "equipment_maintenance"("equipment_id");

-- CreateIndex
CREATE INDEX "equipment_maintenance_project_id_idx" ON "equipment_maintenance"("project_id");

-- CreateIndex
CREATE INDEX "equipment_maintenance_cash_account_id_idx" ON "equipment_maintenance"("cash_account_id");

-- CreateIndex
CREATE INDEX "equipment_maintenance_supplier_id_idx" ON "equipment_maintenance"("supplier_id");

-- CreateIndex
CREATE INDEX "equipment_accessories_equipment_id_idx" ON "equipment_accessories"("equipment_id");

-- CreateIndex
CREATE INDEX "equipment_accessory_movements_assignment_id_idx" ON "equipment_accessory_movements"("assignment_id");

-- CreateIndex
CREATE INDEX "equipment_accessory_movements_accessory_id_idx" ON "equipment_accessory_movements"("accessory_id");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_supplier_code_key" ON "suppliers"("supplier_code");

-- CreateIndex
CREATE INDEX "suppliers_created_by_id_idx" ON "suppliers"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requests_request_no_key" ON "purchase_requests"("request_no");

-- CreateIndex
CREATE INDEX "purchase_requests_created_by_id_idx" ON "purchase_requests"("created_by_id");

-- CreateIndex
CREATE INDEX "purchase_requests_approved_by_id_idx" ON "purchase_requests"("approved_by_id");

-- CreateIndex
CREATE INDEX "purchase_requests_status_idx" ON "purchase_requests"("status");

-- CreateIndex
CREATE INDEX "purchase_requests_request_date_idx" ON "purchase_requests"("request_date");

-- CreateIndex
CREATE INDEX "purchase_requests_project_id_idx" ON "purchase_requests"("project_id");

-- CreateIndex
CREATE INDEX "purchase_request_items_request_id_idx" ON "purchase_request_items"("request_id");

-- CreateIndex
CREATE INDEX "purchase_request_items_material_id_idx" ON "purchase_request_items"("material_id");

-- CreateIndex
CREATE INDEX "purchase_request_items_category_id_idx" ON "purchase_request_items"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_po_number_key" ON "purchase_orders"("po_number");

-- CreateIndex
CREATE INDEX "purchase_orders_created_by_id_idx" ON "purchase_orders"("created_by_id");

-- CreateIndex
CREATE INDEX "purchase_orders_approved_by_id_idx" ON "purchase_orders"("approved_by_id");

-- CreateIndex
CREATE INDEX "purchase_orders_status_idx" ON "purchase_orders"("status");

-- CreateIndex
CREATE INDEX "purchase_orders_order_date_idx" ON "purchase_orders"("order_date");

-- CreateIndex
CREATE INDEX "purchase_orders_supplier_id_idx" ON "purchase_orders"("supplier_id");

-- CreateIndex
CREATE INDEX "purchase_orders_purchase_request_id_idx" ON "purchase_orders"("purchase_request_id");

-- CreateIndex
CREATE INDEX "purchase_order_items_purchase_order_id_idx" ON "purchase_order_items"("purchase_order_id");

-- CreateIndex
CREATE INDEX "purchase_order_items_material_id_idx" ON "purchase_order_items"("material_id");

-- CreateIndex
CREATE INDEX "purchase_order_items_category_id_idx" ON "purchase_order_items"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "goods_receipts_receipt_no_key" ON "goods_receipts"("receipt_no");

-- CreateIndex
CREATE INDEX "goods_receipts_created_by_id_idx" ON "goods_receipts"("created_by_id");

-- CreateIndex
CREATE INDEX "goods_receipts_approved_by_id_idx" ON "goods_receipts"("approved_by_id");

-- CreateIndex
CREATE INDEX "goods_receipts_status_idx" ON "goods_receipts"("status");

-- CreateIndex
CREATE INDEX "goods_receipts_receipt_date_idx" ON "goods_receipts"("receipt_date");

-- CreateIndex
CREATE INDEX "goods_receipts_supplier_id_idx" ON "goods_receipts"("supplier_id");

-- CreateIndex
CREATE INDEX "goods_receipts_purchase_order_id_idx" ON "goods_receipts"("purchase_order_id");

-- CreateIndex
CREATE INDEX "goods_receipts_warehouse_id_idx" ON "goods_receipts"("warehouse_id");

-- CreateIndex
CREATE INDEX "goods_receipts_cash_account_id_idx" ON "goods_receipts"("cash_account_id");

-- CreateIndex
CREATE INDEX "goods_receipt_items_receipt_id_idx" ON "goods_receipt_items"("receipt_id");

-- CreateIndex
CREATE INDEX "goods_receipt_items_purchase_order_item_id_idx" ON "goods_receipt_items"("purchase_order_item_id");

-- CreateIndex
CREATE INDEX "goods_receipt_items_material_id_idx" ON "goods_receipt_items"("material_id");

-- CreateIndex
CREATE INDEX "goods_receipt_items_category_id_idx" ON "goods_receipt_items"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "goods_receipt_units_equipment_id_key" ON "goods_receipt_units"("equipment_id");

-- CreateIndex
CREATE INDEX "goods_receipt_units_receipt_item_id_idx" ON "goods_receipt_units"("receipt_item_id");

-- CreateIndex
CREATE INDEX "supplier_invoices_supplier_id_idx" ON "supplier_invoices"("supplier_id");

-- CreateIndex
CREATE INDEX "supplier_invoices_purchase_order_id_idx" ON "supplier_invoices"("purchase_order_id");

-- CreateIndex
CREATE INDEX "supplier_invoices_receipt_id_idx" ON "supplier_invoices"("receipt_id");

-- CreateIndex
CREATE INDEX "supplier_invoices_status_due_date_idx" ON "supplier_invoices"("status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_invoices_source_type_source_id_key" ON "supplier_invoices"("source_type", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_payments_payment_no_key" ON "supplier_payments"("payment_no");

-- CreateIndex
CREATE INDEX "supplier_payments_created_by_id_idx" ON "supplier_payments"("created_by_id");

-- CreateIndex
CREATE INDEX "supplier_payments_approved_by_id_idx" ON "supplier_payments"("approved_by_id");

-- CreateIndex
CREATE INDEX "supplier_payments_status_idx" ON "supplier_payments"("status");

-- CreateIndex
CREATE INDEX "supplier_payments_payment_date_idx" ON "supplier_payments"("payment_date");

-- CreateIndex
CREATE INDEX "supplier_payments_supplier_invoice_id_idx" ON "supplier_payments"("supplier_invoice_id");

-- CreateIndex
CREATE INDEX "supplier_payments_cash_account_id_idx" ON "supplier_payments"("cash_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_returns_return_no_key" ON "purchase_returns"("return_no");

-- CreateIndex
CREATE INDEX "purchase_returns_created_by_id_idx" ON "purchase_returns"("created_by_id");

-- CreateIndex
CREATE INDEX "purchase_returns_approved_by_id_idx" ON "purchase_returns"("approved_by_id");

-- CreateIndex
CREATE INDEX "purchase_returns_status_idx" ON "purchase_returns"("status");

-- CreateIndex
CREATE INDEX "purchase_returns_return_date_idx" ON "purchase_returns"("return_date");

-- CreateIndex
CREATE INDEX "purchase_returns_receipt_id_idx" ON "purchase_returns"("receipt_id");

-- CreateIndex
CREATE INDEX "purchase_returns_refund_account_id_idx" ON "purchase_returns"("refund_account_id");

-- CreateIndex
CREATE INDEX "purchase_return_items_purchase_return_id_idx" ON "purchase_return_items"("purchase_return_id");

-- CreateIndex
CREATE INDEX "purchase_return_items_receipt_item_id_idx" ON "purchase_return_items"("receipt_item_id");

-- CreateIndex
CREATE INDEX "purchase_return_items_material_id_idx" ON "purchase_return_items"("material_id");

-- CreateIndex
CREATE INDEX "purchase_return_items_equipment_id_idx" ON "purchase_return_items"("equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_issues_issue_no_key" ON "stock_issues"("issue_no");

-- CreateIndex
CREATE INDEX "stock_issues_created_by_id_idx" ON "stock_issues"("created_by_id");

-- CreateIndex
CREATE INDEX "stock_issues_approved_by_id_idx" ON "stock_issues"("approved_by_id");

-- CreateIndex
CREATE INDEX "stock_issues_status_idx" ON "stock_issues"("status");

-- CreateIndex
CREATE INDEX "stock_issues_issue_date_idx" ON "stock_issues"("issue_date");

-- CreateIndex
CREATE INDEX "stock_issues_project_id_idx" ON "stock_issues"("project_id");

-- CreateIndex
CREATE INDEX "stock_issues_reservation_id_idx" ON "stock_issues"("reservation_id");

-- CreateIndex
CREATE INDEX "stock_issue_items_issue_id_idx" ON "stock_issue_items"("issue_id");

-- CreateIndex
CREATE INDEX "stock_issue_items_material_id_idx" ON "stock_issue_items"("material_id");

-- CreateIndex
CREATE INDEX "stock_issue_items_equipment_id_idx" ON "stock_issue_items"("equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_reservations_reservation_no_key" ON "stock_reservations"("reservation_no");

-- CreateIndex
CREATE INDEX "stock_reservations_created_by_id_idx" ON "stock_reservations"("created_by_id");

-- CreateIndex
CREATE INDEX "stock_reservations_approved_by_id_idx" ON "stock_reservations"("approved_by_id");

-- CreateIndex
CREATE INDEX "stock_reservations_status_idx" ON "stock_reservations"("status");

-- CreateIndex
CREATE INDEX "stock_reservations_reservation_date_idx" ON "stock_reservations"("reservation_date");

-- CreateIndex
CREATE INDEX "stock_reservations_project_id_idx" ON "stock_reservations"("project_id");

-- CreateIndex
CREATE INDEX "stock_reservation_items_reservation_id_idx" ON "stock_reservation_items"("reservation_id");

-- CreateIndex
CREATE INDEX "stock_reservation_items_material_id_idx" ON "stock_reservation_items"("material_id");

-- CreateIndex
CREATE INDEX "stock_reservation_items_equipment_id_idx" ON "stock_reservation_items"("equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_adjustments_adjustment_no_key" ON "stock_adjustments"("adjustment_no");

-- CreateIndex
CREATE INDEX "stock_adjustments_created_by_id_idx" ON "stock_adjustments"("created_by_id");

-- CreateIndex
CREATE INDEX "stock_adjustments_approved_by_id_idx" ON "stock_adjustments"("approved_by_id");

-- CreateIndex
CREATE INDEX "stock_adjustments_status_idx" ON "stock_adjustments"("status");

-- CreateIndex
CREATE INDEX "stock_adjustments_adjustment_date_idx" ON "stock_adjustments"("adjustment_date");

-- CreateIndex
CREATE INDEX "stock_adjustment_items_adjustment_id_idx" ON "stock_adjustment_items"("adjustment_id");

-- CreateIndex
CREATE INDEX "stock_adjustment_items_material_id_idx" ON "stock_adjustment_items"("material_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_counts_count_no_key" ON "stock_counts"("count_no");

-- CreateIndex
CREATE INDEX "stock_counts_created_by_id_idx" ON "stock_counts"("created_by_id");

-- CreateIndex
CREATE INDEX "stock_counts_approved_by_id_idx" ON "stock_counts"("approved_by_id");

-- CreateIndex
CREATE INDEX "stock_counts_status_idx" ON "stock_counts"("status");

-- CreateIndex
CREATE INDEX "stock_counts_count_date_idx" ON "stock_counts"("count_date");

-- CreateIndex
CREATE INDEX "stock_count_items_count_id_idx" ON "stock_count_items"("count_id");

-- CreateIndex
CREATE INDEX "stock_count_items_material_id_idx" ON "stock_count_items"("material_id");

-- CreateIndex
CREATE INDEX "stock_count_items_equipment_id_idx" ON "stock_count_items"("equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_requests_transfer_no_key" ON "stock_transfer_requests"("transfer_no");

-- CreateIndex
CREATE INDEX "stock_transfer_requests_created_by_id_idx" ON "stock_transfer_requests"("created_by_id");

-- CreateIndex
CREATE INDEX "stock_transfer_requests_approved_by_id_idx" ON "stock_transfer_requests"("approved_by_id");

-- CreateIndex
CREATE INDEX "stock_transfer_requests_status_idx" ON "stock_transfer_requests"("status");

-- CreateIndex
CREATE INDEX "stock_transfer_requests_transfer_date_idx" ON "stock_transfer_requests"("transfer_date");

-- CreateIndex
CREATE INDEX "stock_transfer_requests_to_location_id_idx" ON "stock_transfer_requests"("to_location_id");

-- CreateIndex
CREATE INDEX "stock_transfer_items_transfer_id_idx" ON "stock_transfer_items"("transfer_id");

-- CreateIndex
CREATE INDEX "stock_transfer_items_material_id_idx" ON "stock_transfer_items"("material_id");

-- CreateIndex
CREATE INDEX "stock_transfer_items_equipment_id_idx" ON "stock_transfer_items"("equipment_id");

-- CreateIndex
CREATE INDEX "stock_transfer_items_from_location_id_idx" ON "stock_transfer_items"("from_location_id");

-- CreateIndex
CREATE UNIQUE INDEX "opening_stocks_opening_no_key" ON "opening_stocks"("opening_no");

-- CreateIndex
CREATE INDEX "opening_stocks_created_by_id_idx" ON "opening_stocks"("created_by_id");

-- CreateIndex
CREATE INDEX "opening_stocks_approved_by_id_idx" ON "opening_stocks"("approved_by_id");

-- CreateIndex
CREATE INDEX "opening_stocks_status_idx" ON "opening_stocks"("status");

-- CreateIndex
CREATE INDEX "opening_stocks_opening_date_idx" ON "opening_stocks"("opening_date");

-- CreateIndex
CREATE INDEX "opening_stock_items_opening_id_idx" ON "opening_stock_items"("opening_id");

-- CreateIndex
CREATE INDEX "opening_stock_items_material_id_idx" ON "opening_stock_items"("material_id");

-- CreateIndex
CREATE INDEX "opening_stock_items_category_id_idx" ON "opening_stock_items"("category_id");

-- CreateIndex
CREATE INDEX "opening_stock_items_project_id_idx" ON "opening_stock_items"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "opening_stock_units_equipment_id_key" ON "opening_stock_units"("equipment_id");

-- CreateIndex
CREATE INDEX "opening_stock_units_opening_item_id_idx" ON "opening_stock_units"("opening_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_project_code_key" ON "projects"("project_code");

-- CreateIndex
CREATE INDEX "projects_created_by_id_idx" ON "projects"("created_by_id");

-- CreateIndex
CREATE INDEX "project_members_project_id_idx" ON "project_members"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_budgets_project_id_budget_category_key" ON "project_budgets"("project_id", "budget_category");

-- CreateIndex
CREATE INDEX "project_expenses_project_id_idx" ON "project_expenses"("project_id");

-- CreateIndex
CREATE INDEX "project_expenses_source_type_source_id_idx" ON "project_expenses"("source_type", "source_id");

-- CreateIndex
CREATE INDEX "project_material_usage_project_id_idx" ON "project_material_usage"("project_id");

-- CreateIndex
CREATE INDEX "project_material_usage_material_id_idx" ON "project_material_usage"("material_id");

-- CreateIndex
CREATE INDEX "project_material_usage_issue_item_id_idx" ON "project_material_usage"("issue_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_account_code_key" ON "accounts"("account_code");

-- CreateIndex
CREATE INDEX "accounts_parent_id_idx" ON "accounts"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "fiscal_years_name_key" ON "fiscal_years"("name");

-- CreateIndex
CREATE UNIQUE INDEX "accounting_periods_period_name_key" ON "accounting_periods"("period_name");

-- CreateIndex
CREATE INDEX "accounting_periods_fiscal_year_id_idx" ON "accounting_periods"("fiscal_year_id");

-- CreateIndex
CREATE INDEX "accounting_periods_closed_by_id_idx" ON "accounting_periods"("closed_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_journal_no_key" ON "journal_entries"("journal_no");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_reversal_of_id_key" ON "journal_entries"("reversal_of_id");

-- CreateIndex
CREATE INDEX "journal_entries_fiscal_period_id_idx" ON "journal_entries"("fiscal_period_id");

-- CreateIndex
CREATE INDEX "journal_entries_created_by_id_idx" ON "journal_entries"("created_by_id");

-- CreateIndex
CREATE INDEX "journal_entries_approved_by_id_idx" ON "journal_entries"("approved_by_id");

-- CreateIndex
CREATE INDEX "journal_entries_reference_type_reference_id_idx" ON "journal_entries"("reference_type", "reference_id");

-- CreateIndex
CREATE INDEX "journal_entries_entry_date_idx" ON "journal_entries"("entry_date");

-- CreateIndex
CREATE INDEX "journal_lines_journal_entry_id_idx" ON "journal_lines"("journal_entry_id");

-- CreateIndex
CREATE INDEX "journal_lines_account_id_idx" ON "journal_lines"("account_id");

-- CreateIndex
CREATE INDEX "journal_lines_project_id_idx" ON "journal_lines"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_bank_accounts_account_id_key" ON "cash_bank_accounts"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "expense_categories_name_en_key" ON "expense_categories"("name_en");

-- CreateIndex
CREATE INDEX "expense_categories_account_id_idx" ON "expense_categories"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_expense_no_key" ON "expenses"("expense_no");

-- CreateIndex
CREATE INDEX "expenses_created_by_id_idx" ON "expenses"("created_by_id");

-- CreateIndex
CREATE INDEX "expenses_approved_by_id_idx" ON "expenses"("approved_by_id");

-- CreateIndex
CREATE INDEX "expenses_status_idx" ON "expenses"("status");

-- CreateIndex
CREATE INDEX "expenses_expense_date_idx" ON "expenses"("expense_date");

-- CreateIndex
CREATE INDEX "expenses_category_id_idx" ON "expenses"("category_id");

-- CreateIndex
CREATE INDEX "expenses_project_id_idx" ON "expenses"("project_id");

-- CreateIndex
CREATE INDEX "expenses_cash_account_id_idx" ON "expenses"("cash_account_id");

-- CreateIndex
CREATE INDEX "expenses_supplier_id_idx" ON "expenses"("supplier_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_customer_code_key" ON "customers"("customer_code");

-- CreateIndex
CREATE INDEX "customers_created_by_id_idx" ON "customers"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_receivables_invoice_no_key" ON "customer_receivables"("invoice_no");

-- CreateIndex
CREATE INDEX "customer_receivables_created_by_id_idx" ON "customer_receivables"("created_by_id");

-- CreateIndex
CREATE INDEX "customer_receivables_approved_by_id_idx" ON "customer_receivables"("approved_by_id");

-- CreateIndex
CREATE INDEX "customer_receivables_status_idx" ON "customer_receivables"("status");

-- CreateIndex
CREATE INDEX "customer_receivables_invoice_date_idx" ON "customer_receivables"("invoice_date");

-- CreateIndex
CREATE INDEX "customer_receivables_customer_id_idx" ON "customer_receivables"("customer_id");

-- CreateIndex
CREATE INDEX "customer_receivables_project_id_idx" ON "customer_receivables"("project_id");

-- CreateIndex
CREATE INDEX "customer_receivable_items_receivable_id_idx" ON "customer_receivable_items"("receivable_id");

-- CreateIndex
CREATE INDEX "customer_receivable_items_material_id_idx" ON "customer_receivable_items"("material_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_payments_receipt_no_key" ON "customer_payments"("receipt_no");

-- CreateIndex
CREATE INDEX "customer_payments_created_by_id_idx" ON "customer_payments"("created_by_id");

-- CreateIndex
CREATE INDEX "customer_payments_approved_by_id_idx" ON "customer_payments"("approved_by_id");

-- CreateIndex
CREATE INDEX "customer_payments_status_idx" ON "customer_payments"("status");

-- CreateIndex
CREATE INDEX "customer_payments_payment_date_idx" ON "customer_payments"("payment_date");

-- CreateIndex
CREATE INDEX "customer_payments_receivable_id_idx" ON "customer_payments"("receivable_id");

-- CreateIndex
CREATE INDEX "customer_payments_cash_account_id_idx" ON "customer_payments"("cash_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_assets_asset_code_key" ON "fixed_assets"("asset_code");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_assets_equipment_id_key" ON "fixed_assets"("equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "asset_disposals_disposal_no_key" ON "asset_disposals"("disposal_no");

-- CreateIndex
CREATE INDEX "asset_disposals_created_by_id_idx" ON "asset_disposals"("created_by_id");

-- CreateIndex
CREATE INDEX "asset_disposals_approved_by_id_idx" ON "asset_disposals"("approved_by_id");

-- CreateIndex
CREATE INDEX "asset_disposals_status_idx" ON "asset_disposals"("status");

-- CreateIndex
CREATE INDEX "asset_disposals_disposal_date_idx" ON "asset_disposals"("disposal_date");

-- CreateIndex
CREATE INDEX "asset_disposals_equipment_id_idx" ON "asset_disposals"("equipment_id");

-- CreateIndex
CREATE INDEX "asset_disposals_cash_account_id_idx" ON "asset_disposals"("cash_account_id");

-- CreateIndex
CREATE INDEX "depreciation_records_period_id_idx" ON "depreciation_records"("period_id");

-- CreateIndex
CREATE UNIQUE INDEX "depreciation_records_fixed_asset_id_period_id_key" ON "depreciation_records"("fixed_asset_id", "period_id");

-- CreateIndex
CREATE INDEX "bank_transactions_cash_account_id_idx" ON "bank_transactions"("cash_account_id");

-- CreateIndex
CREATE INDEX "bank_transactions_journal_entry_id_idx" ON "bank_transactions"("journal_entry_id");

-- CreateIndex
CREATE INDEX "bank_transactions_transaction_date_idx" ON "bank_transactions"("transaction_date");

-- CreateIndex
CREATE INDEX "approval_requests_submitted_by_id_idx" ON "approval_requests"("submitted_by_id");

-- CreateIndex
CREATE INDEX "approval_requests_approved_by_id_idx" ON "approval_requests"("approved_by_id");

-- CreateIndex
CREATE INDEX "approval_requests_status_submitted_at_idx" ON "approval_requests"("status", "submitted_at");

-- CreateIndex
CREATE INDEX "approval_requests_reference_type_reference_id_idx" ON "approval_requests"("reference_type", "reference_id");

-- CreateIndex
CREATE INDEX "approval_history_approval_id_idx" ON "approval_history"("approval_id");

-- CreateIndex
CREATE INDEX "approval_history_action_by_id_idx" ON "approval_history"("action_by_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_idx" ON "notifications"("user_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE UNIQUE INDEX "notification_settings_user_id_notification_type_key" ON "notification_settings"("user_id", "notification_type");

-- CreateIndex
CREATE UNIQUE INDEX "attachments_storage_key_key" ON "attachments"("storage_key");

-- CreateIndex
CREATE INDEX "attachments_uploaded_by_id_idx" ON "attachments"("uploaded_by_id");

-- CreateIndex
CREATE INDEX "attachments_entity_type_entity_id_idx" ON "attachments"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "qr_codes_qr_token_key" ON "qr_codes"("qr_token");

-- CreateIndex
CREATE UNIQUE INDEX "qr_codes_entity_type_entity_id_key" ON "qr_codes"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "system_settings_setting_key_key" ON "system_settings"("setting_key");

-- CreateIndex
CREATE UNIQUE INDEX "number_sequences_document_type_reset_period_key" ON "number_sequences"("document_type", "reset_period");

-- CreateIndex
CREATE UNIQUE INDEX "exchange_rates_base_currency_target_currency_effective_date_key" ON "exchange_rates"("base_currency", "target_currency", "effective_date");

-- CreateIndex
CREATE INDEX "backups_created_by_id_idx" ON "backups"("created_by_id");

-- CreateIndex
CREATE INDEX "import_jobs_uploaded_by_id_idx" ON "import_jobs"("uploaded_by_id");

-- CreateIndex
CREATE INDEX "export_jobs_requested_by_id_idx" ON "export_jobs"("requested_by_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edit_requests" ADD CONSTRAINT "edit_requests_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edit_requests" ADD CONSTRAINT "edit_requests_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_locations" ADD CONSTRAINT "warehouse_locations_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "warehouse_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_balances" ADD CONSTRAINT "material_balances_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_balances" ADD CONSTRAINT "material_balances_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "warehouse_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_current_project_id_fkey" FOREIGN KEY ("current_project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_assignments" ADD CONSTRAINT "equipment_assignments_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_assignments" ADD CONSTRAINT "equipment_assignments_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "stock_issues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_assignments" ADD CONSTRAINT "equipment_assignments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_assignments" ADD CONSTRAINT "equipment_assignments_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_returns" ADD CONSTRAINT "equipment_returns_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_returns" ADD CONSTRAINT "equipment_returns_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_return_items" ADD CONSTRAINT "equipment_return_items_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "equipment_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_return_items" ADD CONSTRAINT "equipment_return_items_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "equipment_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_return_items" ADD CONSTRAINT "equipment_return_items_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_maintenance" ADD CONSTRAINT "equipment_maintenance_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_maintenance" ADD CONSTRAINT "equipment_maintenance_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_maintenance" ADD CONSTRAINT "equipment_maintenance_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_maintenance" ADD CONSTRAINT "equipment_maintenance_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_maintenance" ADD CONSTRAINT "equipment_maintenance_cash_account_id_fkey" FOREIGN KEY ("cash_account_id") REFERENCES "cash_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_maintenance" ADD CONSTRAINT "equipment_maintenance_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_accessories" ADD CONSTRAINT "equipment_accessories_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_accessory_movements" ADD CONSTRAINT "equipment_accessory_movements_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "equipment_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_accessory_movements" ADD CONSTRAINT "equipment_accessory_movements_accessory_id_fkey" FOREIGN KEY ("accessory_id") REFERENCES "equipment_accessories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_request_items" ADD CONSTRAINT "purchase_request_items_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "purchase_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_request_items" ADD CONSTRAINT "purchase_request_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_request_items" ADD CONSTRAINT "purchase_request_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_purchase_request_id_fkey" FOREIGN KEY ("purchase_request_id") REFERENCES "purchase_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_cash_account_id_fkey" FOREIGN KEY ("cash_account_id") REFERENCES "cash_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_items" ADD CONSTRAINT "goods_receipt_items_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "goods_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_items" ADD CONSTRAINT "goods_receipt_items_purchase_order_item_id_fkey" FOREIGN KEY ("purchase_order_item_id") REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_items" ADD CONSTRAINT "goods_receipt_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_items" ADD CONSTRAINT "goods_receipt_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_units" ADD CONSTRAINT "goods_receipt_units_receipt_item_id_fkey" FOREIGN KEY ("receipt_item_id") REFERENCES "goods_receipt_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_units" ADD CONSTRAINT "goods_receipt_units_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "goods_receipts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_supplier_invoice_id_fkey" FOREIGN KEY ("supplier_invoice_id") REFERENCES "supplier_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_cash_account_id_fkey" FOREIGN KEY ("cash_account_id") REFERENCES "cash_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "goods_receipts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_refund_account_id_fkey" FOREIGN KEY ("refund_account_id") REFERENCES "cash_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_purchase_return_id_fkey" FOREIGN KEY ("purchase_return_id") REFERENCES "purchase_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_receipt_item_id_fkey" FOREIGN KEY ("receipt_item_id") REFERENCES "goods_receipt_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issues" ADD CONSTRAINT "stock_issues_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issues" ADD CONSTRAINT "stock_issues_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issues" ADD CONSTRAINT "stock_issues_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issues" ADD CONSTRAINT "stock_issues_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "stock_reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issue_items" ADD CONSTRAINT "stock_issue_items_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "stock_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issue_items" ADD CONSTRAINT "stock_issue_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_issue_items" ADD CONSTRAINT "stock_issue_items_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservation_items" ADD CONSTRAINT "stock_reservation_items_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "stock_reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservation_items" ADD CONSTRAINT "stock_reservation_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservation_items" ADD CONSTRAINT "stock_reservation_items_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_adjustments" ADD CONSTRAINT "stock_adjustments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_adjustments" ADD CONSTRAINT "stock_adjustments_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_adjustment_items" ADD CONSTRAINT "stock_adjustment_items_adjustment_id_fkey" FOREIGN KEY ("adjustment_id") REFERENCES "stock_adjustments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_adjustment_items" ADD CONSTRAINT "stock_adjustment_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_counts" ADD CONSTRAINT "stock_counts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_counts" ADD CONSTRAINT "stock_counts_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_count_items" ADD CONSTRAINT "stock_count_items_count_id_fkey" FOREIGN KEY ("count_id") REFERENCES "stock_counts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_count_items" ADD CONSTRAINT "stock_count_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_count_items" ADD CONSTRAINT "stock_count_items_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_requests" ADD CONSTRAINT "stock_transfer_requests_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_requests" ADD CONSTRAINT "stock_transfer_requests_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_requests" ADD CONSTRAINT "stock_transfer_requests_to_location_id_fkey" FOREIGN KEY ("to_location_id") REFERENCES "warehouse_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "stock_transfer_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_from_location_id_fkey" FOREIGN KEY ("from_location_id") REFERENCES "warehouse_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_stocks" ADD CONSTRAINT "opening_stocks_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_stocks" ADD CONSTRAINT "opening_stocks_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_stock_items" ADD CONSTRAINT "opening_stock_items_opening_id_fkey" FOREIGN KEY ("opening_id") REFERENCES "opening_stocks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_stock_items" ADD CONSTRAINT "opening_stock_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_stock_items" ADD CONSTRAINT "opening_stock_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_stock_items" ADD CONSTRAINT "opening_stock_items_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_stock_units" ADD CONSTRAINT "opening_stock_units_opening_item_id_fkey" FOREIGN KEY ("opening_item_id") REFERENCES "opening_stock_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_stock_units" ADD CONSTRAINT "opening_stock_units_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_budgets" ADD CONSTRAINT "project_budgets_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_expenses" ADD CONSTRAINT "project_expenses_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_material_usage" ADD CONSTRAINT "project_material_usage_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_material_usage" ADD CONSTRAINT "project_material_usage_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_material_usage" ADD CONSTRAINT "project_material_usage_issue_item_id_fkey" FOREIGN KEY ("issue_item_id") REFERENCES "stock_issue_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounting_periods" ADD CONSTRAINT "accounting_periods_fiscal_year_id_fkey" FOREIGN KEY ("fiscal_year_id") REFERENCES "fiscal_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounting_periods" ADD CONSTRAINT "accounting_periods_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_fiscal_period_id_fkey" FOREIGN KEY ("fiscal_period_id") REFERENCES "accounting_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_bank_accounts" ADD CONSTRAINT "cash_bank_accounts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_categories" ADD CONSTRAINT "expense_categories_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_cash_account_id_fkey" FOREIGN KEY ("cash_account_id") REFERENCES "cash_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_receivables" ADD CONSTRAINT "customer_receivables_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_receivables" ADD CONSTRAINT "customer_receivables_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_receivables" ADD CONSTRAINT "customer_receivables_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_receivables" ADD CONSTRAINT "customer_receivables_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_receivable_items" ADD CONSTRAINT "customer_receivable_items_receivable_id_fkey" FOREIGN KEY ("receivable_id") REFERENCES "customer_receivables"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_receivable_items" ADD CONSTRAINT "customer_receivable_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_receivable_id_fkey" FOREIGN KEY ("receivable_id") REFERENCES "customer_receivables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_cash_account_id_fkey" FOREIGN KEY ("cash_account_id") REFERENCES "cash_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_assets" ADD CONSTRAINT "fixed_assets_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposals" ADD CONSTRAINT "asset_disposals_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposals" ADD CONSTRAINT "asset_disposals_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposals" ADD CONSTRAINT "asset_disposals_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposals" ADD CONSTRAINT "asset_disposals_cash_account_id_fkey" FOREIGN KEY ("cash_account_id") REFERENCES "cash_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "depreciation_records" ADD CONSTRAINT "depreciation_records_fixed_asset_id_fkey" FOREIGN KEY ("fixed_asset_id") REFERENCES "fixed_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "depreciation_records" ADD CONSTRAINT "depreciation_records_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "accounting_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_transactions" ADD CONSTRAINT "bank_transactions_cash_account_id_fkey" FOREIGN KEY ("cash_account_id") REFERENCES "cash_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_transactions" ADD CONSTRAINT "bank_transactions_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_history" ADD CONSTRAINT "approval_history_approval_id_fkey" FOREIGN KEY ("approval_id") REFERENCES "approval_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_history" ADD CONSTRAINT "approval_history_action_by_id_fkey" FOREIGN KEY ("action_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backups" ADD CONSTRAINT "backups_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===== Rules Prisma cannot express =====

-- Quantities and costs are never negative, and reserved stock never exceeds stock on hand.
ALTER TABLE "material_balances" ADD CONSTRAINT "material_balances_valid"
  CHECK ("quantity_on_hand" >= 0 AND "reserved_quantity" >= 0 AND "reserved_quantity" <= "quantity_on_hand" AND "average_cost" >= 0 AND "total_value" >= 0);
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_valid"
  CHECK ("quantity_in" >= 0 AND "quantity_out" >= 0 AND ("quantity_in" = 0 OR "quantity_out" = 0) AND "unit_cost" >= 0 AND "balance_after" >= 0);
ALTER TABLE "materials" ADD CONSTRAINT "materials_valid" CHECK ("min_stock" >= 0 AND "reorder_level" >= 0 AND "sale_price" >= 0);
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_valid" CHECK ("quantity" > 0 AND "unit_cost" >= 0 AND "received_qty" >= 0 AND "received_qty" <= "quantity");
ALTER TABLE "goods_receipt_items" ADD CONSTRAINT "goods_receipt_items_valid" CHECK ("quantity" > 0 AND "unit_cost" >= 0 AND "returned_qty" >= 0 AND "returned_qty" <= "quantity");
ALTER TABLE "stock_issue_items" ADD CONSTRAINT "stock_issue_items_valid" CHECK ("quantity" > 0 AND "unit_cost" >= 0);
ALTER TABLE "stock_reservation_items" ADD CONSTRAINT "stock_reservation_items_valid" CHECK ("requested_qty" > 0 AND "issued_qty" >= 0 AND "issued_qty" <= "approved_qty" AND "approved_qty" <= "requested_qty");
ALTER TABLE "stock_adjustment_items" ADD CONSTRAINT "stock_adjustment_items_valid" CHECK ("physical_qty" >= 0);
ALTER TABLE "stock_count_items" ADD CONSTRAINT "stock_count_items_valid" CHECK ("counted_qty" >= 0);
ALTER TABLE "opening_stock_items" ADD CONSTRAINT "opening_stock_items_valid" CHECK ("quantity" > 0 AND "unit_cost" >= 0);
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_valid" CHECK ("total" >= 0 AND "paid_amount" >= 0 AND "balance" >= 0);
ALTER TABLE "customer_receivables" ADD CONSTRAINT "customer_receivables_valid" CHECK ("total" >= 0 AND "paid" >= 0 AND "balance" >= 0);
ALTER TABLE "equipment_accessory_movements" ADD CONSTRAINT "equipment_accessory_movements_valid" CHECK ("quantity_returned" >= 0 AND "missing_quantity" >= 0 AND "quantity_returned" + "missing_quantity" <= "quantity_issued");
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_valid"
  CHECK ("debit" >= 0 AND "credit" >= 0 AND "base_debit" >= 0 AND "base_credit" >= 0 AND ("debit" = 0 OR "credit" = 0) AND "exchange_rate" > 0);

-- One equipment unit has at most one active assignment.
CREATE UNIQUE INDEX "equipment_assignments_one_active" ON "equipment_assignments" ("equipment_id") WHERE "status" = 'ACTIVE';
-- A document waits for approval at most once at a time.
CREATE UNIQUE INDEX "approval_requests_one_pending" ON "approval_requests" ("reference_type", "reference_id") WHERE "status" = 'PENDING';
-- A source document is posted to the ledger once. Its reversal is a separate entry.
CREATE UNIQUE INDEX "journal_entries_one_per_source" ON "journal_entries" ("reference_type", "reference_id") WHERE "reversal_of_id" IS NULL;

-- A posted journal is final: only its status may move on to REVERSED.
CREATE FUNCTION "guard_posted_journal"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" IN ('POSTED', 'REVERSED') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'JOURNAL_POSTED';
    END IF;
    IF NEW."status" NOT IN ('POSTED', 'REVERSED')
      OR (OLD."status" = 'REVERSED' AND NEW."status" <> 'REVERSED')
      OR (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
      RAISE EXCEPTION 'JOURNAL_POSTED';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER "journal_entries_guard" BEFORE UPDATE OR DELETE ON "journal_entries"
  FOR EACH ROW EXECUTE FUNCTION "guard_posted_journal"();

CREATE FUNCTION "guard_posted_journal_line"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "journal_entries" e WHERE e."id" = OLD."journal_entry_id" AND e."status" IN ('POSTED', 'REVERSED')) THEN
    RAISE EXCEPTION 'JOURNAL_POSTED';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER "journal_lines_guard" BEFORE UPDATE OR DELETE ON "journal_lines"
  FOR EACH ROW EXECUTE FUNCTION "guard_posted_journal_line"();

-- Checked when the transaction commits, whoever wrote the rows: debits equal credits.
CREATE FUNCTION "check_journal_balance"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  entry uuid := CASE WHEN TG_TABLE_NAME = 'journal_lines' THEN (to_jsonb(NEW) ->> 'journal_entry_id')::uuid ELSE (to_jsonb(NEW) ->> 'id')::uuid END;
BEGIN
  IF EXISTS (SELECT 1 FROM "journal_entries" WHERE "id" = entry AND "status" IN ('POSTED', 'REVERSED'))
    AND (SELECT COALESCE(SUM("base_debit") - SUM("base_credit"), 1) FROM "journal_lines" WHERE "journal_entry_id" = entry) <> 0 THEN
    RAISE EXCEPTION 'JOURNAL_UNBALANCED';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "journal_entries_balanced" AFTER INSERT OR UPDATE ON "journal_entries"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_journal_balance"();
CREATE CONSTRAINT TRIGGER "journal_lines_balanced" AFTER INSERT ON "journal_lines"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_journal_balance"();
