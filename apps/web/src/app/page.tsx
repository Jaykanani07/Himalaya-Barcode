import { getSharedCheckMessage, t } from "@himalaya/shared";
import { FirebaseEmulatorCheck } from "@/components/FirebaseEmulatorCheck";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 p-8 text-zinc-900">
      <div className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("webWelcomeTitle")}
        </h1>
        <p className="mt-3 text-sm text-zinc-600">{t("step2Ready")}</p>
        <p className="mt-2 rounded bg-zinc-100 px-3 py-2 font-mono text-xs text-zinc-800">
          {getSharedCheckMessage("web")}
        </p>
        <FirebaseEmulatorCheck />
      </div>
    </main>
  );
}
