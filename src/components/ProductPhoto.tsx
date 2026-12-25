"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";
import { usePortal } from "@/context/PortalContext";
import { PHOTO_BUCKET, readDemoPhoto } from "@/lib/product-images";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { ProductImage } from "@/lib/types";

export function ProductPhoto({
  image,
  name,
  color,
  label,
  className = "",
  demoSrc,
}: {
  image?: ProductImage;
  name: string;
  color: string;
  label?: string;
  className?: string;
  demoSrc?: string;
}) {
  const { mode, account } = usePortal();
  const [source, setSource] = useState<{
    path: string;
    viewer: string;
    url: string;
  } | null>(null);
  const viewer = `${mode}:${account?.id ?? "public"}`;
  const path = image?.path;
  const [failedDemo, setFailedDemo] = useState<string | null>(null);

  useEffect(() => {
    if (!path) return;
    let active = true;
    let objectUrl: string | undefined;
    let timer: ReturnType<typeof setTimeout>;
    async function resolve() {
      try {
        let url: string | undefined;
        if (mode === "demo") {
          const blob = await readDemoPhoto(path!);
          if (blob) url = objectUrl = URL.createObjectURL(blob);
        } else {
          const { data, error } = await getBrowserSupabase()
            .storage.from(PHOTO_BUCKET)
            .createSignedUrl(path!, 300);
          if (error) throw error;
          url = data.signedUrl;
        }
        if (active && url) {
          setSource({ path: path!, viewer, url });
          if (mode === "supabase")
            timer = setTimeout(() => void resolve(), 240_000);
        } else if (objectUrl) URL.revokeObjectURL(objectUrl);
      } catch {
        if (active) setSource(null);
      }
    }
    void resolve();
    return () => {
      active = false;
      clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, mode, viewer]);

  const url =
    source?.path === path && source?.viewer === viewer ? source.url : undefined;
  const illustration =
    mode === "demo" && demoSrc !== failedDemo ? demoSrc : undefined;
  const displayed = url ?? illustration;
  return (
    <div
      className={`product-photo ${className}`}
      style={{ "--swatch": color } as CSSProperties}
    >
      {displayed ? (
        <Image
          src={displayed}
          alt={url ? image?.alt || name : `Illustrative demo image for ${name}`}
          fill
          unoptimized
          sizes="(max-width: 700px) 100vw, 50vw"
          onError={() =>
            url ? setSource(null) : setFailedDemo(demoSrc ?? null)
          }
        />
      ) : (
        <span className="product-swatch__label">
          {label ?? "Photo unavailable"}
        </span>
      )}
    </div>
  );
}
