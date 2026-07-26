"use client";

import { ChangeEvent, useRef, useState } from "react";
import Image from "next/image";
import { CameraIcon, XMarkIcon } from "@heroicons/react/24/outline";

import { supabase } from "@/lib/supabase/client";

export default function AvatarUpload({
  currentAvatarUrl,
  onAvatarUpdate,
  userName,
}: {
  currentAvatarUrl?: string | null;
  onAvatarUpdate: (url: string | null) => void;
  userName: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setError("Choose an image under 5 MB.");
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in to update your photo.");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const path = `avatars/${user.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("uploads")
        .upload(path, file);
      if (uploadError) throw uploadError;
      onAvatarUpdate(
        supabase.storage.from("uploads").getPublicUrl(path).data.publicUrl,
      );
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "The photo could not be uploaded.",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="profile-avatar-editor">
      <div className="profile-avatar">
        {currentAvatarUrl ? (
          <Image
            src={currentAvatarUrl}
            alt=""
            width={96}
            height={96}
            className="object-cover"
          />
        ) : (
          userName.slice(0, 1).toUpperCase()
        )}
      </div>
      <div>
        <strong>Profile picture</strong>
        <span>PNG, JPG, GIF or WebP · up to 5 MB</span>
        <div className="profile-avatar-actions">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            <CameraIcon />
            {uploading ? "Uploading…" : currentAvatarUrl ? "Change" : "Add photo"}
          </button>
          {currentAvatarUrl ? (
            <button type="button" onClick={() => onAvatarUpdate(null)}>
              <XMarkIcon />
              Remove
            </button>
          ) : null}
        </div>
        {error ? <p role="alert">{error}</p> : null}
      </div>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/*"
        onChange={upload}
      />
    </div>
  );
}
