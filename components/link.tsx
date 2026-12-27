"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * Link for page content. A long list would fetch every row's page ahead of time,
 * so this one starts loading only when the pointer or finger reaches it.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  const [near, setNear] = useState(false);
  return <NextLink {...props} prefetch={near} onMouseEnter={() => setNear(true)} onTouchStart={() => setNear(true)} onFocus={() => setNear(true)} />;
}
