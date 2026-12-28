"use client";

import { Toaster as Sonner } from "sonner";

export const Toaster = () => <Sonner position="top-center" richColors closeButton duration={6000} toastOptions={{ style: { fontFamily: "inherit", fontSize: "inherit" } }} />;
