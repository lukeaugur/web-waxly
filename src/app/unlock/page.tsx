import { VaultAuthGate } from "@/components/VaultAuthGate";

export default function UnlockPage() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4">
      <VaultAuthGate forceVisible />
    </main>
  );
}
