import { Shell } from "@/components/Shell";
import { AppProvider } from "@/lib/client/store";

export default function Home() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
