"use client";

import { useState, useRef } from "react";
import { uploadAvatar } from "@/services/attachments";
import { Button } from "@/components/ui/button";
import { Camera, WarningCircle } from "@phosphor-icons/react";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export function AvatarUpload({
  currentAvatarUrl,
  onAvatarUpdated,
}: {
  currentAvatarUrl?: string | null;
  onAvatarUpdated?: (url: string) => void;
}) {
  const [avatarUrl, setAvatarUrl] = useState(currentAvatarUrl);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      setError(`Arquivo excede o limite de ${MAX_FILE_SIZE / 1024 / 1024} MB.`);
      return;
    }

    setIsUploading(true);
    setError(null);
    try {
      const result = await uploadAvatar(file);
      setAvatarUrl(result.avatarUrl);
      onAvatarUpdated?.(result.avatarUrl);
    } catch {
      setError("Erro ao enviar avatar. Tente novamente.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="relative size-20 rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden cursor-pointer group"
        onClick={() => fileInputRef.current?.click()}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt="Avatar"
            className="size-full object-cover"
          />
        ) : (
          <Camera size={28} className="text-zinc-600" />
        )}

        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          {isUploading ? (
            <svg
              className="animate-spin h-5 w-5 text-white"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          ) : (
            <Camera size={20} className="text-white" />
          )}
        </div>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={() => fileInputRef.current?.click()}
        isLoading={isUploading}
      >
        <Camera size={14} />
        Alterar avatar
      </Button>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUpload}
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-2 text-xs text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
