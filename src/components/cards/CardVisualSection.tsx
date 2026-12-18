"use client";

import type { RefObject } from "react";
import { Camera, ImageOff, Search, Trash2 } from "lucide-react";
import type { ImageCandidate } from "@/lib/images/resolver";
import { CardImagePickerPanel } from "./CardImagePickerPanel";

interface CardVisualSectionProps {
  cardName: string;
  imageUrl: string | null;
  imageReviewNeeded: boolean;
  imageBestConfidence: number | null;
  loadingImages: boolean;
  savingExternalImage: boolean;
  uploadingPhoto: boolean;
  showImagePicker: boolean;
  imageCandidates: ImageCandidate[];
  tier2Configured: boolean;
  imagePickerError: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFindImages: (includeTier2: boolean) => void;
  onPhotoSelected: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemovePhoto: () => void;
  onSelectExternalImage: (url: string) => void;
  onCloseImagePicker: () => void;
}

export function CardVisualSection({
  cardName,
  imageUrl,
  imageReviewNeeded,
  imageBestConfidence,
  loadingImages,
  savingExternalImage,
  uploadingPhoto,
  showImagePicker,
  imageCandidates,
  tier2Configured,
  imagePickerError,
  fileInputRef,
  onFindImages,
  onPhotoSelected,
  onRemovePhoto,
  onSelectExternalImage,
  onCloseImagePicker,
}: CardVisualSectionProps) {
  return (
    <>
      <div className="mb-5 flex flex-col items-center gap-4 rounded-2xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex aspect-[5/7] w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-background shadow-sm outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10 sm:w-44">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={cardName}
              width={352}
              height={493}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
              <ImageOff className="h-8 w-8" />
              <span className="text-xs">No Artwork</span>
            </div>
          )}
        </div>

        <div className="flex w-full flex-1 flex-col gap-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Card Visual
          </p>
          <p className="text-xs text-muted-foreground">
            Find external card art across catalogs or upload an opt-in local photo.
          </p>
          {!imageUrl && imageReviewNeeded && (
            <p
              role="status"
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300"
            >
              No automatic match reached 85% confidence
              {imageBestConfidence !== null && imageBestConfidence > 0
                ? ` (best: ${imageBestConfidence}%)`
                : ""}
              . Please use <strong>Find Image</strong> or <strong>Upload Photo</strong> to select
              the correct artwork.
            </p>
          )}
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loadingImages || savingExternalImage}
              onClick={() => onFindImages(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
            >
              <Search className="h-3.5 w-3.5" />
              Find Image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onPhotoSelected}
              className="hidden"
              aria-label="Upload card photo"
            />
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-amber-400/50 hover:text-amber-700 disabled:opacity-50 dark:text-amber-300"
            >
              <Camera className="h-3.5 w-3.5" />
              {uploadingPhoto ? "Uploading..." : imageUrl ? "Replace Photo" : "Upload Photo"}
            </button>
            {imageUrl && (
              <button
                type="button"
                disabled={uploadingPhoto || savingExternalImage}
                onClick={onRemovePhoto}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-rose-400 transition hover:border-rose-500/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>
        </div>
      </div>

      {showImagePicker && (
        <CardImagePickerPanel
          loading={loadingImages}
          saving={savingExternalImage}
          candidates={imageCandidates}
          tier2Configured={tier2Configured}
          error={imagePickerError}
          onSelect={onSelectExternalImage}
          onRetryWithTier2={() => onFindImages(true)}
          onClose={onCloseImagePicker}
        />
      )}
    </>
  );
}
