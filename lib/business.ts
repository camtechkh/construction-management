import "server-only";
import { cache } from "react";
import { query } from "./db";

export type Business = { name: string; address: string | null; phone: string | null; logo: string | null };

export const getBusiness = cache(async (): Promise<Business> => {
  const [s] = await query("SELECT business_name, address, phone, logo IS NOT NULL AS has_logo, logo_version FROM settings");
  return {
    name: s.business_name,
    address: s.address,
    phone: s.phone,
    logo: s.has_logo ? `/logo?v=${s.logo_version}` : null,
  };
});
