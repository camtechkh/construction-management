import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { translator, type Locale } from "./translate";

export const getLocale = cache(async (): Promise<Locale> => ((await cookies()).get("lang")?.value === "en" ? "en" : "km"));
/** Khmer or English text for pages, exports and printed documents. */
export const getT = cache(async () => translator(await getLocale()));
