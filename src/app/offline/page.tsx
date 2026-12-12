import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-xs">
        <p className="text-5xl">📶</p>
        <h1 className="mt-4 font-heading text-2xl font-extrabold">Pas de connexion</h1>
        <p className="mt-2 text-muted">Fina a besoin d&apos;Internet pour lire et enregistrer tes opérations. Reconnecte-toi puis réessaie.</p>
        <Link href="/" className="btn btn-primary mt-6">
          Réessayer
        </Link>
      </div>
    </main>
  );
}
