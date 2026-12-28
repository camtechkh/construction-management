import "server-only";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { cache } from "react";
import { makeT, type Lang } from "./translate";

export const getLang = cache(async (): Promise<Lang> => ((await cookies()).get("lang")?.value === "en" ? "en" : "km"));

export const getT = cache(async () => makeT(await getLang()));

export const pageTitle = (text: string) => async (): Promise<Metadata> => ({ title: (await getT())(text) });
