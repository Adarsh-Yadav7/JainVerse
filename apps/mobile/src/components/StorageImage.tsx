import { Image, type ImageContentFit, type ImageStyle } from "expo-image";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type StyleProp } from "react-native";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { type StorageBucket } from "@/src/services/api";

type Props = {
  bucket?: StorageBucket;
  path: string | null | undefined;
  style: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  fallback?: ReactNode;
  onLoadFailed?: (reason?: string) => void;
};

export function StorageImage({
  bucket = "yatra-media",
  path,
  style,
  contentFit = "cover",
  fallback = null,
  onLoadFailed,
}: Props) {
  const [uri, setUri] = useState<string | null>(() =>
    bucket === "yatra-media" ? mediaUrl(path) : null,
  );
  const [triedSigned, setTriedSigned] = useState(false);
  const [failed, setFailed] = useState(false);
  const onLoadFailedRef = useRef(onLoadFailed);
  onLoadFailedRef.current = onLoadFailed;

  useEffect(() => {
    let active = true;
    setTriedSigned(false);
    setFailed(false);

    if (!path) {
      setUri(null);
      return;
    }

    if (bucket === "yatra-media") {
      setUri(mediaUrl(path));
      return;
    }

    setUri(null);
    void supabase.storage
      .from(bucket)
      .createSignedUrl(path, 3600)
      .then(({ data, error }) => {
        if (!active) return;
        if (data?.signedUrl) {
          setUri(data.signedUrl);
        } else {
          setFailed(true);
          onLoadFailedRef.current?.(error?.message ?? "Could not create signed image URL");
        }
      });

    return () => {
      active = false;
    };
  }, [bucket, path]);

  function cleanFailureReason(raw?: string): string {
    if (!raw) return "Could not load image";
    if (/RuntimeException|GlideException|setDataSource|IOException|root causes/i.test(raw)) {
      return "Stored image is invalid or unreadable";
    }
    return raw;
  }

  async function handleError(nativeError?: string) {
    if (!path) return;

    if (!triedSigned) {
      setTriedSigned(true);
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
      if (data?.signedUrl && data.signedUrl !== uri) {
        setUri(data.signedUrl);
        return;
      }
      setFailed(true);
      onLoadFailedRef.current?.(cleanFailureReason(nativeError || error?.message));
      return;
    }

    setFailed(true);
    onLoadFailedRef.current?.(cleanFailureReason(nativeError));
  }

  if (!path || failed || !uri) {
    return fallback ? <>{fallback}</> : null;
  }

  return (
    <Image
      source={{ uri }}
      style={style}
      contentFit={contentFit}
      cachePolicy="memory-disk"
      onError={(event) => void handleError(event?.error)}
    />
  );
}
