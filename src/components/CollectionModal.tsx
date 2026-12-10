"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { CollectionRow } from "@/db/schema";
import { COLLECTION_TYPES, type CollectionType } from "@/lib/validation";
import { Button } from "@/components/ui/button";

interface CollectionModalProps {
  collection?: CollectionRow | null;
  onClose: () => void;
  onCreated: () => void;
}

export function CollectionModal({ collection, onClose, onCreated }: CollectionModalProps) {
  const isEditing = Boolean(collection);
  const [name, setName] = useState(collection?.name ?? "");
  const [type, setType] = useState<CollectionType>(collection?.type ?? "binder");
  const [description, setDescription] = useState(collection?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        isEditing ? `/api/collections/${collection!.id}` : "/api/collections",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            type,
            description: description.trim(),
          }),
        }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          data.error || (isEditing ? "Failed to update collection" : "Failed to create collection")
        );
      }
      onCreated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEditing
            ? "Failed to update collection"
            : "Failed to create collection"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "Edit Collection" : "New Collection"}
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">
            {isEditing ? "Edit Binder / Box" : "New Binder / Box"}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Modern Binder, Deck Box, PSA Vault"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as CollectionType)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            >
              {COLLECTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional storage location or notes"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={saving}>
              {saving
                ? isEditing
                  ? "Saving..."
                  : "Creating..."
                : isEditing
                  ? "Save Changes"
                  : "Create"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
