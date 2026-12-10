import Login from "@/components/Login";
import Picker from "@/components/Picker";
import { config } from "@/lib/config";
import { getPublicState } from "@/lib/serials";
import { currentUserEmail } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const email = await currentUserEmail();
  const state = email ? await getPublicState(email) : null;

  return (
    <main className="shell">
      {email && state ? (
        <Picker email={email} initial={state} />
      ) : (
        <Login supportEmail={config.supportEmail} waitMinutes={config.codeWaitMinutes} maxSerial={config.maxSerial} />
      )}
    </main>
  );
}
