import "server-only";
import { cache } from "react";
import { query } from "./db";

export type Business = {
  name: string;
  warehouse: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxId: string | null;
  logo: string | null;
};

export const getBusiness = cache(async (): Promise<Business> => {
  const [s] = await query(
    "SELECT business_name, warehouse_name, address, phone, email, tax_id, logo IS NOT NULL AS has_logo, logo_version FROM settings",
  );
  return {
    name: s.business_name,
    warehouse: s.warehouse_name,
    address: s.address,
    phone: s.phone,
    email: s.email,
    taxId: s.tax_id,
    logo: s.has_logo ? `/logo?v=${s.logo_version}` : null,
  };
});
